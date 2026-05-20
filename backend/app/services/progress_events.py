"""Événements de progression temps réel pour le pipeline d'analyse."""

from __future__ import annotations

from typing import Any, Callable, Dict, Optional

ProgressCallback = Optional[Callable[[Dict[str, Any]], None]]

PHASE_LABELS = {
    "upload": "Téléversement vidéo",
    "models": "Chargement des modèles IA",
    "extract": "Extraction des frames",
    "detect": "Détection & recadrage visage (MTCNN)",
    "predict": "Prédiction hybride (B3 / Swin)",
    "done": "Synthèse du verdict",
}

PHASE_WEIGHTS: Dict[str, tuple[float, float]] = {
    "upload": (0, 10),
    "models": (10, 16),
    "extract": (16, 36),
    "detect": (36, 62),
    "predict": (62, 98),
    "done": (98, 100),
}


def emit_progress(
    callback: ProgressCallback,
    phase: str,
    status: str,
    *,
    phase_progress: float = 0,
    current: int = 0,
    total: int = 0,
    message: str = "",
    detail: str | None = None,
) -> None:
    if callback is None:
        return

    start, end = PHASE_WEIGHTS.get(phase, (0, 100))
    overall = start + (end - start) * (max(0.0, min(100.0, phase_progress)) / 100.0)

    callback(
        {
            "phase": phase,
            "status": status,
            "label": PHASE_LABELS.get(phase, phase),
            "progress": round(overall, 1),
            "phaseProgress": round(phase_progress, 1),
            "current": current,
            "total": total,
            "message": message,
            "detail": detail,
        }
    )
