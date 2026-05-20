"""
Routeur hybride frame par frame (spécification ZEROFAKE) :

1. p_B3 = sigmoid(EfficientNet-B3), 0=réel, 1=fake
2. confiance_B3 = |p_B3 - 0.5| * 2
3. confiance_B3 >= seuil (0.85) → prédiction = B3 (chemin rapide)
4. confiance_B3 < seuil  → prédiction = Swin (chemin précis)
5. proba_finale >= 0.5 → FAKE, sinon REAL
6. Vidéo : >50 % des visages FAKE → vidéo FAKE
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Literal, Optional

RoutingMode = Literal["efficientnet_only", "hybrid"]


@dataclass
class FramePrediction:
    """Résultat pour un visage (une frame)."""

    probability: float
    confidence: float
    prediction: Literal["REAL", "FAKE"]
    model_used: str
    b3_probability: float
    b3_confidence: float
    used_swin: bool


class HybridRouter:
    def __init__(self, confidence_threshold: float = 0.85) -> None:
        self.confidence_threshold = confidence_threshold

    @staticmethod
    def b3_confidence(p_b3: float) -> float:
        return abs(p_b3 - 0.5) * 2

    @staticmethod
    def probability_confidence(probability: float) -> float:
        return abs(probability - 0.5) * 2

    @staticmethod
    def verdict_from_probability(probability: float) -> Literal["REAL", "FAKE"]:
        return "FAKE" if probability >= 0.5 else "REAL"

    def route_frame(self, p_b3: float, p_swin: Optional[float] = None) -> FramePrediction:
        b3_conf = self.b3_confidence(p_b3)

        if b3_conf >= self.confidence_threshold:
            p_final = p_b3
            model_used = "efficientnet_b3"
            used_swin = False
        elif p_swin is not None:
            p_final = p_swin
            model_used = "swin_transformer"
            used_swin = True
        else:
            p_final = p_b3
            model_used = "efficientnet_b3"
            used_swin = False

        prediction = self.verdict_from_probability(p_final)
        return FramePrediction(
            probability=p_final,
            confidence=self.probability_confidence(p_final),
            prediction=prediction,
            model_used=model_used,
            b3_probability=p_b3,
            b3_confidence=b3_conf,
            used_swin=used_swin,
        )

    @staticmethod
    def video_verdict(frame_predictions: List[FramePrediction]) -> Literal["REAL", "FAKE"]:
        if not frame_predictions:
            raise ValueError("Aucun visage analysé")
        fake_count = sum(1 for fp in frame_predictions if fp.prediction == "FAKE")
        return "FAKE" if fake_count / len(frame_predictions) > 0.5 else "REAL"

    def routing_mode_from_frames(
        self, frame_predictions: List[FramePrediction]
    ) -> RoutingMode:
        if not frame_predictions:
            return "efficientnet_only"
        if all(not fp.used_swin for fp in frame_predictions):
            return "efficientnet_only"
        return "hybrid"
