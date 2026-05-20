from __future__ import annotations

import hashlib
import time
from typing import Any, Dict, List, Optional, Tuple

from loguru import logger

from app.core.config import get_settings
from app.services.hybrid_router import FramePrediction, HybridRouter
from app.services.progress_events import ProgressCallback, emit_progress

_detector_instance: Optional["DeepfakeDetector"] = None


class DeepfakeDetector:
    """
    Pipeline de détection deepfake :

    MTCNN (visage 224×224) → EfficientNet-B3 → [si confiance B3 < 0.85] Swin
    → verdict par visage → verdict vidéo (>50 % visages FAKE).
    """

    def __init__(self) -> None:
        import cv2
        import numpy as np
        import torch
        from facenet_pytorch import MTCNN
        from PIL import Image
        from torchvision import transforms

        from app.models.deepfake_models import ModelRegistry

        self._cv2 = cv2
        self._np = np
        self._torch = torch
        self._Image = Image
        self._transforms = transforms
        self._rng = np.random.default_rng()

        settings = get_settings()
        ModelRegistry.initialize(load_swin=settings.load_swin_on_startup)

        self.device = ModelRegistry.device
        self.router = HybridRouter(settings.confidence_threshold)
        self.max_frames = settings.max_frames_per_video
        self.min_frames = settings.min_frames_per_video
        self.frame_sample_rate = settings.frame_sample_rate

        self.mtcnn = MTCNN(
            image_size=224,
            margin=56,
            thresholds=[0.6, 0.7, 0.7],
            keep_all=False,
            device=self.device,
        )

        self.transform = transforms.Compose(
            [
                transforms.Resize((224, 224)),
                transforms.ToTensor(),
                transforms.Normalize(
                    mean=[0.485, 0.456, 0.406],
                    std=[0.229, 0.224, 0.225],
                ),
            ]
        )

    def _target_frame_count(self, total_frames: int, duration: float) -> int:
        if total_frames > 0:
            cap = min(self.max_frames, total_frames)
        else:
            cap = self.max_frames

        if duration > 0:
            by_duration = max(self.min_frames, int(duration * 1.5))
            cap = min(cap, by_duration)

        return max(self.min_frames, min(cap, self.max_frames))

    def _random_indices(self, total: int, count: int) -> List[int]:
        if total <= 0 or count <= 0:
            return []
        count = min(count, total)
        chosen = self._rng.choice(total, size=count, replace=False)
        return sorted(int(i) for i in chosen)

    def _random_timestamps(self, duration: float, count: int) -> List[float]:
        if duration <= 0 or count <= 0:
            return []
        stamps = self._rng.uniform(0, max(duration - 0.05, 0), size=count)
        return sorted(float(t) for t in stamps)

    def _frame_to_entry(
        self, frame, frame_index: int, timestamp: float
    ) -> Dict[str, Any]:
        cv2 = self._cv2
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        pil_image = self._Image.fromarray(rgb)
        return {
            "frame_index": frame_index,
            "timestamp": timestamp,
            "image": pil_image,
        }

    def _append_frame(
        self,
        frames: List[Dict[str, Any]],
        frame,
        frame_index: int,
        timestamp: float,
        on_progress: ProgressCallback,
        target: int,
    ) -> None:
        frames.append(self._frame_to_entry(frame, frame_index, timestamp))
        if on_progress and target > 0:
            pct = len(frames) / target * 100
            emit_progress(
                on_progress,
                "extract",
                "running",
                phase_progress=pct,
                current=len(frames),
                total=target,
                message=f"Frame {len(frames)}/{target} extraite",
            )

    def _adaptive_stride(self, total_frames: int, duration: float) -> int:
        """
        Ajuste le pas d'échantillonnage : vidéos courtes → moins de frames candidates.
        FRAME_SAMPLE_RATE=1 dans .env serait trop lent → pas minimum 8.
        """
        base = max(8, self.frame_sample_rate)
        if total_frames <= 0:
            return base
        if duration > 0:
            target_candidates = min(
                self.max_frames * 2,
                max(12, int(duration * 0.5)),
            )
        else:
            target_candidates = min(self.max_frames * 2, 20)
        stride = max(base, (total_frames + target_candidates - 1) // max(target_candidates, 1))
        n_candidates = len(range(0, total_frames, stride))
        logger.info(
            "[ANALYSE] Échantillonnage : {} frames, {:.1f}s → 1/{}, ~{} candidates "
            "(max {} visages analysés)",
            total_frames,
            duration,
            stride,
            n_candidates,
            self.max_frames,
        )
        return stride

    def _stride_indices(self, total_frames: int, duration: float = 0.0) -> tuple[List[int], int]:
        """Indices des frames à extraire + pas effectif."""
        stride = self._adaptive_stride(total_frames, duration)
        if total_frames <= 0:
            return [], stride
        indices = list(range(0, total_frames, stride))
        max_extract = self.max_frames * 3
        if len(indices) > max_extract:
            step = max(1, len(indices) // max_extract)
            indices = indices[::step][:max_extract]
            logger.info(
                "[ANALYSE] Liste candidates plafonnée à {} (évite extraction excessive)",
                len(indices),
            )
        return indices, stride

    def extract_frames(
        self, video_path: str, on_progress: ProgressCallback = None
    ) -> Tuple[List[Dict[str, Any]], float]:
        cv2 = self._cv2
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError(f"Impossible d'ouvrir la vidéo : {video_path}")

        fps = float(cap.get(cv2.CAP_PROP_FPS)) or 25.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        frames: List[Dict[str, Any]] = []
        duration = 0.0
        stride = max(8, self.frame_sample_rate)

        if total_frames > 0:
            duration = total_frames / fps
            indices, stride = self._stride_indices(total_frames, duration)
            target = len(indices)

            emit_progress(
                on_progress,
                "extract",
                "running",
                phase_progress=0,
                current=0,
                total=target,
                message=f"Extraction 1 frame / {stride} ({target} candidate(s))…",
            )

            for frame_index in indices:
                cap.set(cv2.CAP_PROP_POS_FRAMES, frame_index)
                success, frame = cap.read()
                if not success:
                    continue
                self._append_frame(
                    frames, frame, frame_index, frame_index / fps, on_progress, target
                )
            cap.release()
            logger.info(
                "[ANALYSE] Extraction OK — 1/{} → {} candidate(s) / {} frames (~{:.1f}s)",
                stride,
                len(frames),
                total_frames,
                duration,
            )
            if on_progress:
                emit_progress(
                    on_progress,
                    "extract",
                    "completed",
                    phase_progress=100,
                    current=len(frames),
                    total=max(len(frames), 1),
                    message=f"{len(frames)} frame(s) candidate(s)",
                )
            return frames, duration

        read_buffer: List[Tuple[int, Any]] = []
        index = 0
        stride = max(8, self.frame_sample_rate)
        while True:
            success, frame = cap.read()
            if not success:
                break
            if index % stride == 0:
                read_buffer.append((index, frame))
            index += 1

        cap.release()
        total_frames = index
        duration = total_frames / fps if total_frames > 0 else 0.0
        max_extract = self.max_frames * 3
        if len(read_buffer) > max_extract:
            step = max(1, len(read_buffer) // max_extract)
            read_buffer = read_buffer[::step][:max_extract]
        target = len(read_buffer)

        emit_progress(
            on_progress,
            "extract",
            "running",
            phase_progress=0,
            current=0,
            total=target,
            message=f"Lecture séquentielle 1/{stride}…",
        )
        for frame_index, frame in read_buffer:
            self._append_frame(
                frames, frame, frame_index, frame_index / fps, on_progress, target
            )

        if on_progress:
            emit_progress(
                on_progress,
                "extract",
                "completed",
                phase_progress=100,
                current=len(frames),
                total=max(len(frames), 1),
                message=f"{len(frames)} frame(s) candidate(s)",
            )
        logger.info(
            "[ANALYSE] Extraction séquentielle 1/{} — {} candidate(s)",
            stride,
            len(frames),
        )
        return frames, duration

    def detect_face_tensor(self, pil_image) -> Optional[Any]:
        """MTCNN : détecte et recadre le visage en 224×224. None si aucun visage."""
        face_tensor = self.mtcnn(pil_image)
        if face_tensor is None:
            return None

        face_pil = self._transforms.functional.to_pil_image(face_tensor)
        return self.transform(face_pil).unsqueeze(0).to(self.device)

    def _infer_probability(self, model, tensor) -> float:
        torch = self._torch
        with torch.no_grad():
            logit = model(tensor)
            if logit.dim() > 1:
                logit = logit.squeeze()
            return float(torch.sigmoid(logit).item())

    def predict_frame(self, pil_image) -> Optional[FramePrediction]:
        """
        Un visage → une prédiction selon la spec hybride.
        """
        from app.models.deepfake_models import ModelRegistry

        if ModelRegistry.efficientnet_b3 is None:
            raise RuntimeError("EfficientNet-B3 non chargé")

        tensor = self.detect_face_tensor(pil_image)
        if tensor is None:
            return None

        p_b3 = self._infer_probability(ModelRegistry.efficientnet_b3, tensor)
        b3_confidence = self.router.b3_confidence(p_b3)

        p_swin: Optional[float] = None
        if b3_confidence < self.router.confidence_threshold:
            if ModelRegistry.ensure_swin() and ModelRegistry.swin_transformer is not None:
                p_swin = self._infer_probability(ModelRegistry.swin_transformer, tensor)
            else:
                logger.warning(
                    "Confiance B3 {:.2f} < {:.2f} mais Swin indisponible — repli B3",
                    b3_confidence,
                    self.router.confidence_threshold,
                )

        return self.router.route_frame(p_b3, p_swin)

    def analyze_video(
        self, video_path: str, on_progress: ProgressCallback = None
    ) -> Dict[str, Any]:
        from app.models.deepfake_models import ModelRegistry

        t_start = time.perf_counter()
        logger.info("[ANALYSE] ═══ Début pipeline — fichier: {}", video_path)

        emit_progress(
            on_progress,
            "models",
            "running",
            phase_progress=20,
            message="Initialisation EfficientNet-B3 & MTCNN…",
        )

        if ModelRegistry.efficientnet_b3 is None:
            ModelRegistry.initialize(load_swin=False)

        emit_progress(
            on_progress,
            "models",
            "completed",
            phase_progress=100,
            message="Modèles prêts",
            detail="EfficientNet-B3 chargé · Swin à la demande",
        )

        emit_progress(
            on_progress,
            "extract",
            "running",
            phase_progress=0,
            message="Ouverture de la vidéo…",
        )

        t_extract = time.perf_counter()
        frames, duration = self.extract_frames(video_path, on_progress)
        logger.info(
            "[ANALYSE] Extraction : {:.2f}s — {} frame(s) candidate(s), durée vidéo {:.1f}s",
            time.perf_counter() - t_extract,
            len(frames),
            duration,
        )
        base_meta = {
            "duration_seconds": round(duration, 2),
            "frame_sample_rate": self.frame_sample_rate,
            "max_frames_analyzed": self.max_frames,
            "frames_candidates": len(frames),
            "sampling_mode": "stride",
        }

        if not frames:
            return {
                **base_meta,
                "final_verdict": "UNKNOWN",
                "confidence_score": 0.0,
                "fake_probability": 0.0,
                "total_frames_analyzed": 0,
                "analysis_ok": False,
                "routing_mode": "none",
                "swin_frames_used": 0,
                "faces_detected": 0,
                "message": "Impossible d'extraire des images de la vidéo.",
            }

        if ModelRegistry.efficientnet_b3 is None:
            return {
                **base_meta,
                "final_verdict": "UNKNOWN",
                "confidence_score": 0.0,
                "fake_probability": 0.0,
                "total_frames_analyzed": 0,
                "analysis_ok": False,
                "routing_mode": "none",
                "swin_frames_used": 0,
                "faces_detected": 0,
                "message": "Modèle EfficientNet-B3 non chargé — vérifiez ml_models/",
            }

        predictions: List[FramePrediction] = []
        skipped_no_face = 0
        total_frames = len(frames)
        t_infer = time.perf_counter()

        logger.info(
            "[ANALYSE] Inférence MTCNN + B3/Swin sur {} candidate(s) (plafond {} visages)…",
            total_frames,
            self.max_frames,
        )

        for idx, frame_data in enumerate(frames):
            if len(predictions) >= self.max_frames:
                logger.info(
                    "[ANALYSE] Plafond atteint : {} visage(s) analysé(s) (max={})",
                    len(predictions),
                    self.max_frames,
                )
                break

            frame_num = idx + 1
            frame_id = frame_data.get("frame_index", idx)

            try:
                emit_progress(
                    on_progress,
                    "detect",
                    "running",
                    phase_progress=(frame_num - 1) / max(total_frames, 1) * 100,
                    current=frame_num,
                    total=total_frames,
                    message=f"MTCNN — frame {frame_num}/{total_frames}",
                    detail=f"Index vidéo #{frame_id}",
                )

                tensor = self.detect_face_tensor(frame_data["image"])
                if tensor is None:
                    skipped_no_face += 1
                    emit_progress(
                        on_progress,
                        "detect",
                        "running",
                        phase_progress=frame_num / max(total_frames, 1) * 100,
                        current=frame_num,
                        total=total_frames,
                        message=f"Aucun visage — frame {frame_num}/{total_frames}",
                        detail="Passage à la frame suivante",
                    )
                    continue

                emit_progress(
                    on_progress,
                    "detect",
                    "running",
                    phase_progress=frame_num / max(total_frames, 1) * 100,
                    current=frame_num,
                    total=total_frames,
                    message=f"Visage détecté — frame {frame_num}/{total_frames}",
                    detail="Recadrage 224×224 terminé",
                )

                emit_progress(
                    on_progress,
                    "predict",
                    "running",
                    phase_progress=(frame_num - 1) / max(total_frames, 1) * 100,
                    current=frame_num,
                    total=total_frames,
                    message=f"EfficientNet-B3 — frame {frame_num}/{total_frames}",
                )

                p_b3 = self._infer_probability(ModelRegistry.efficientnet_b3, tensor)
                b3_confidence = self.router.b3_confidence(p_b3)

                p_swin: Optional[float] = None
                if b3_confidence < self.router.confidence_threshold:
                    emit_progress(
                        on_progress,
                        "predict",
                        "running",
                        phase_progress=(frame_num - 0.5) / max(total_frames, 1) * 100,
                        current=frame_num,
                        total=total_frames,
                        message=f"Confiance B3 faible ({b3_confidence:.0%}) → Swin",
                        detail="Chargement du modèle Swin si nécessaire",
                    )
                    if ModelRegistry.ensure_swin() and ModelRegistry.swin_transformer is not None:
                        p_swin = self._infer_probability(
                            ModelRegistry.swin_transformer, tensor
                        )

                result = self.router.route_frame(p_b3, p_swin)
                predictions.append(result)

                emit_progress(
                    on_progress,
                    "predict",
                    "running",
                    phase_progress=frame_num / max(total_frames, 1) * 100,
                    current=frame_num,
                    total=total_frames,
                    message=f"{result.prediction} — {result.model_used}",
                    detail=(
                        f"p={result.probability:.2f} · confiance B3={result.b3_confidence:.0%}"
                    ),
                )

                logger.info(
                    "[ANALYSE] Visage {}/{} | frame #{} | {} | {} | p={:.2f} conf={:.0%}",
                    len(predictions),
                    self.max_frames,
                    frame_id,
                    result.prediction,
                    result.model_used,
                    result.probability,
                    result.b3_confidence,
                )
            except Exception as exc:
                logger.warning("Frame {} ignorée : {}", frame_id, exc)
                emit_progress(
                    on_progress,
                    "predict",
                    "running",
                    current=frame_num,
                    total=total_frames,
                    message=f"Erreur frame {frame_num} — ignorée",
                    detail=str(exc),
                )

        emit_progress(
            on_progress,
            "detect",
            "completed",
            phase_progress=100,
            message="Détection terminée",
        )
        emit_progress(
            on_progress,
            "predict",
            "completed",
            phase_progress=100,
            message="Prédictions terminées",
        )

        if not predictions:
            return {
                **base_meta,
                "final_verdict": "UNKNOWN",
                "confidence_score": 0.0,
                "fake_probability": 0.0,
                "total_frames_analyzed": 0,
                "analysis_ok": False,
                "routing_mode": "none",
                "swin_frames_used": 0,
                "faces_detected": 0,
                "message": (
                    f"Aucun visage détecté par MTCNN sur {len(frames)} image(s) "
                    f"({skipped_no_face} sans visage)."
                ),
            }

        final_verdict = self.router.video_verdict(predictions)
        routing_mode = self.router.routing_mode_from_frames(predictions)
        swin_frames_used = sum(1 for p in predictions if p.used_swin)
        b3_only_frames = len(predictions) - swin_frames_used

        probabilities = [p.probability for p in predictions]
        confidences = [p.confidence for p in predictions]
        fake_count = sum(1 for p in predictions if p.prediction == "FAKE")

        avg_prob = sum(probabilities) / len(predictions)
        avg_conf = sum(confidences) / len(predictions)

        if routing_mode == "efficientnet_only":
            routing_label = (
                f"Chemin rapide B3 uniquement ({b3_only_frames} visage(s))"
            )
        else:
            routing_label = (
                f"Hybride : B3 rapide ({b3_only_frames} visage(s)), "
                f"Swin précis ({swin_frames_used} visage(s))"
            )

        emit_progress(
            on_progress,
            "done",
            "running",
            phase_progress=50,
            message="Calcul du verdict final…",
        )

        elapsed_infer = time.perf_counter() - t_infer
        elapsed_total = time.perf_counter() - t_start
        logger.info(
            "[ANALYSE] Inférence terminée en {:.2f}s ({} visage(s), {} sans visage)",
            elapsed_infer,
            len(predictions),
            skipped_no_face,
        )
        logger.info(
            "[ANALYSE] ═══ Verdict : {} | {}/{} visages FAKE | mode={} | temps total {:.2f}s",
            final_verdict,
            fake_count,
            len(predictions),
            routing_mode,
            elapsed_total,
        )

        result_payload = {
            **base_meta,
            "final_verdict": final_verdict,
            "confidence_score": round(avg_conf, 4),
            "fake_probability": round(avg_prob, 4),
            "total_frames_analyzed": len(predictions),
            "faces_detected": len(predictions),
            "frames_without_face": skipped_no_face,
            "analysis_ok": True,
            "routing_mode": routing_mode,
            "routing_label": routing_label,
            "swin_frames_used": swin_frames_used,
            "b3_only_frames": b3_only_frames,
            "fake_faces": fake_count,
            "real_faces": len(predictions) - fake_count,
            "message": None,
        }

        emit_progress(
            on_progress,
            "done",
            "completed",
            phase_progress=100,
            message=f"Verdict : {final_verdict}",
            detail=routing_label,
        )

        return result_payload

    @staticmethod
    def compute_hash(file_path: str) -> str:
        md5 = hashlib.md5()
        with open(file_path, "rb") as file:
            for chunk in iter(lambda: file.read(8192), b""):
                md5.update(chunk)
        return md5.hexdigest()


def get_detector() -> DeepfakeDetector:
    global _detector_instance
    if _detector_instance is None:
        settings = get_settings()
        logger.info(
            "[ANALYSE] Initialisation détecteur — device={} sample_rate={} max_visages={}",
            settings.device,
            settings.frame_sample_rate,
            settings.max_frames_per_video,
        )
        _detector_instance = DeepfakeDetector()
    return _detector_instance


def reset_detector() -> None:
    """Force rechargement après changement du .env (redémarrer le serveur de préférence)."""
    global _detector_instance
    _detector_instance = None
