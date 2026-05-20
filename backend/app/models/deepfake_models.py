from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from loguru import logger

from app.core.config import get_settings


def _import_torch():
    import torch
    import torch.nn as nn

    return torch, nn


def build_classification_head(in_features: int):
    _, nn = _import_torch()
    return nn.Sequential(
        nn.Dropout(0.3),
        nn.Linear(in_features, 256),
        nn.ReLU(inplace=True),
        nn.Dropout(0.15),
        nn.Linear(256, 1),
    )


def _build_classifier_class():
    _, nn = _import_torch()

    class DeepfakeClassifier(nn.Module):
        """Architecture alignée sur les checkpoints entraînés (backbone + head)."""

        def __init__(self, backbone, head) -> None:
            super().__init__()
            self.backbone = backbone
            self.head = head

        def forward(self, x):
            features = self.backbone(x)
            if isinstance(features, (list, tuple)):
                features = features[0]
            return self.head(features)

    return DeepfakeClassifier


DeepfakeClassifier = None  # défini au premier appel


def _get_classifier_class():
    global DeepfakeClassifier
    if DeepfakeClassifier is None:
        DeepfakeClassifier = _build_classifier_class()
    return DeepfakeClassifier

def _wrap_classifier(backbone):
    cls = _get_classifier_class()
    head = build_classification_head(backbone.num_features)
    return cls(backbone, head)


def build_efficientnet_b3():
    import timm

    backbone = timm.create_model("efficientnet_b3", pretrained=False, num_classes=0)
    return _wrap_classifier(backbone)


def build_efficientnet_b4() -> DeepfakeClassifier:
    import timm

    backbone = timm.create_model("efficientnet_b4", pretrained=False, num_classes=0)
    return _wrap_classifier(backbone)


def build_mobilenet_v3() -> DeepfakeClassifier:
    import timm

    backbone = timm.create_model("mobilenetv3_large_100", pretrained=False, num_classes=0)
    return _wrap_classifier(backbone)


def build_swin_transformer() -> DeepfakeClassifier:
    import timm

    backbone = timm.create_model(
        "swin_base_patch4_window7_224", pretrained=False, num_classes=0
    )
    return _wrap_classifier(backbone)


def _extract_state_dict(checkpoint: Any) -> Dict[str, Any]:
    torch, _ = _import_torch()

    if isinstance(checkpoint, dict):
        for key in ("state_dict", "model_state_dict", "model"):
            if key in checkpoint and isinstance(checkpoint[key], dict):
                return checkpoint[key]
        if all(isinstance(k, str) for k in checkpoint.keys()):
            tensor_keys = [k for k, v in checkpoint.items() if isinstance(v, torch.Tensor)]
            if tensor_keys:
                return checkpoint
    raise ValueError("Format de checkpoint non reconnu")


def _clean_checkpoint_keys(state_dict: Dict[str, Any]) -> Dict[str, Any]:
    cleaned: Dict[str, Any] = {}
    for key, value in state_dict.items():
        cleaned_key = key[7:] if key.startswith("module.") else key
        cleaned[cleaned_key] = value
    return cleaned


def _align_state_dict(
    state_dict: Dict[str, Any], model_state: Dict[str, Any]
) -> Dict[str, Any]:
    model_keys = set(model_state.keys())
    direct_overlap = len(model_keys & set(state_dict.keys()))

    if direct_overlap >= len(model_keys) * 0.5:
        return state_dict

    ckpt_has_backbone = any(k.startswith("backbone.") for k in state_dict)
    model_has_backbone = any(k.startswith("backbone.") for k in model_keys)

    if ckpt_has_backbone and model_has_backbone:
        return state_dict

    if ckpt_has_backbone and not model_has_backbone:
        aligned: Dict[str, Any] = {}
        for key, value in state_dict.items():
            if key.startswith("backbone."):
                aligned[key[len("backbone.") :]] = value
            elif key.startswith("head."):
                aligned["classifier." + key[len("head.") :]] = value
            else:
                aligned[key] = value
        return aligned

    if not ckpt_has_backbone and model_has_backbone:
        aligned = {}
        for key, value in state_dict.items():
            if key.startswith("classifier."):
                aligned["head." + key[len("classifier.") :]] = value
            else:
                aligned["backbone." + key] = value
        return aligned

    remapped: Dict[str, Any] = {}
    for key, value in state_dict.items():
        if key.startswith("classifier."):
            remapped["head." + key[len("classifier.") :]] = value
        else:
            remapped[key] = value
    return remapped


def load_checkpoint(model, ckpt_path: str, device) -> Tuple[int, int]:
    torch, _ = _import_torch()
    path = Path(ckpt_path)
    if not path.is_file():
        logger.warning("Checkpoint introuvable : {} — modèle non chargé", ckpt_path)
        return 0, 0

    try:
        checkpoint = torch.load(path, map_location=device, weights_only=False)
    except TypeError:
        checkpoint = torch.load(path, map_location=device)

    raw = _extract_state_dict(checkpoint)
    cleaned = _clean_checkpoint_keys(raw)
    model_state = model.state_dict()
    aligned = _align_state_dict(cleaned, model_state)

    result = model.load_state_dict(aligned, strict=False)
    matched = len(model_state) - len(result.missing_keys)

    if result.missing_keys:
        logger.warning(
            "Clés manquantes pour {} : {} … ({} au total)",
            path.name,
            result.missing_keys[:5],
            len(result.missing_keys),
        )
    if result.unexpected_keys:
        logger.warning(
            "Clés inattendues pour {} : {} … ({} au total)",
            path.name,
            result.unexpected_keys[:5],
            len(result.unexpected_keys),
        )

    logger.info(
        "Checkpoint {} : {}/{} poids chargés",
        path.name,
        matched,
        len(model_state),
    )

    if matched < len(model_state) * 0.5:
        logger.error(
            "Moins de 50 % des poids chargés pour {} — vérifiez l'architecture du modèle",
            path.name,
        )

    return matched, len(model_state)


class ModelRegistry:
    efficientnet_b3: Optional[Any] = None
    swin_transformer: Optional[Any] = None
    device: Optional[Any] = None
    _swin_load_attempted: bool = False

    @classmethod
    def _setup_device(cls) -> None:
        torch, _ = _import_torch()
        settings = get_settings()

        if cls.device is not None:
            return

        if settings.device == "cuda" and torch.cuda.is_available():
            cls.device = torch.device("cuda")
        else:
            cls.device = torch.device("cpu")
            if settings.device == "cuda":
                logger.warning("CUDA indisponible — utilisation du CPU")

        logger.info("ModelRegistry — device : {}", cls.device)

    @classmethod
    def _load_efficientnet_b3(cls) -> None:
        if cls.efficientnet_b3 is not None:
            return

        settings = get_settings()
        try:
            b3_path = Path(settings.model_efficientnet_b3)
            if not b3_path.is_file():
                logger.warning(
                    "Fichier EfficientNet-B3 absent : {} — placez le .pth dans ml_models/",
                    b3_path,
                )
                return

            cls.efficientnet_b3 = build_efficientnet_b3()
            matched, total = load_checkpoint(cls.efficientnet_b3, str(b3_path), cls.device)
            if matched < total * 0.5:
                cls.efficientnet_b3 = None
                return

            cls.efficientnet_b3 = cls.efficientnet_b3.to(cls.device).eval()
            logger.info("EfficientNet-B3 prêt")
        except Exception as exc:
            cls.efficientnet_b3 = None
            logger.error("Échec chargement EfficientNet-B3 : {}", exc)

    @classmethod
    def _load_swin(cls) -> bool:
        if cls.swin_transformer is not None:
            return True
        if cls._swin_load_attempted:
            return False

        cls._swin_load_attempted = True
        settings = get_settings()

        try:
            swin_path = Path(settings.model_swin_transformer)
            if not swin_path.is_file():
                logger.warning(
                    "Fichier Swin Transformer absent : {} — placez le .pth dans ml_models/",
                    swin_path,
                )
                return False

            logger.info("Chargement Swin Transformer (vidéo complexe)…")
            cls.swin_transformer = build_swin_transformer()
            matched, total = load_checkpoint(cls.swin_transformer, str(swin_path), cls.device)
            if matched < total * 0.5:
                cls.swin_transformer = None
                return False

            cls.swin_transformer = cls.swin_transformer.to(cls.device).eval()
            logger.info("Swin Transformer prêt")
            return True
        except Exception as exc:
            cls.swin_transformer = None
            logger.error("Échec chargement Swin Transformer : {}", exc)
            return False

    @classmethod
    def initialize(cls, load_swin: bool | None = None) -> None:
        settings = get_settings()
        cls._setup_device()
        cls._load_efficientnet_b3()

        should_load_swin = (
            settings.load_swin_on_startup if load_swin is None else load_swin
        )
        if should_load_swin:
            cls._load_swin()

    @classmethod
    def ensure_swin(cls) -> bool:
        cls._setup_device()
        return cls._load_swin()
