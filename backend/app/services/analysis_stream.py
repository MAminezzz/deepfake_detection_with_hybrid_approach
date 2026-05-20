"""Analyse vidéo avec flux SSE de progression temps réel."""

from __future__ import annotations

import asyncio
import json
import os
import queue
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncGenerator, Dict

from bson import ObjectId
from loguru import logger

from app.core.config import get_settings
from app.db.mongodb import get_analyses_collection, get_users_collection
from app.db.redis_client import cache_get, cache_set
from app.services.detector_service import get_detector
from app.services.progress_events import emit_progress
from app.services.storage import save_analysis_video

ALLOWED_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}
MAX_FILE_SIZE = 100 * 1024 * 1024


def _sse(payload: Dict[str, Any]) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _safe_remove_temp(path: str | None) -> None:
    """Suppression du fichier temporaire (Windows : fichier parfois encore verrouillé)."""
    if not path or not os.path.exists(path):
        return
    for attempt in range(5):
        try:
            os.unlink(path)
            logger.debug("[ANALYSE] Fichier temp supprimé : {}", path)
            return
        except PermissionError:
            time.sleep(0.5 * (attempt + 1))
        except OSError as exc:
            logger.warning("[ANALYSE] Impossible de supprimer {} : {}", path, exc)
            return
    logger.warning(
        "[ANALYSE] Fichier temp toujours verrouillé après 5 essais (Windows) : {}",
        path,
    )


async def stream_video_analysis(
    content: bytes,
    filename: str,
    user_id: str,
) -> AsyncGenerator[str, None]:
    suffix = Path(filename).suffix.lower()
    tmp_path: str | None = None
    progress_queue: queue.Queue = queue.Queue()
    analysis_thread: threading.Thread | None = None

    def on_progress(event: Dict[str, Any]) -> None:
        progress_queue.put({"type": "progress", **event})

    def run_analysis() -> None:
        try:
            detector = get_detector()
            result = detector.analyze_video(tmp_path, on_progress=on_progress)
            progress_queue.put({"type": "_result", "result": result})
        except Exception as exc:
            logger.exception("[ANALYSE] Erreur pipeline : {}", exc)
            progress_queue.put({"type": "error", "message": str(exc)})
        finally:
            progress_queue.put(None)

    logger.info(
        "[ANALYSE] ▶ Requête stream — user={} fichier={} taille={:.2f} Mo",
        user_id,
        filename,
        len(content) / (1024 * 1024),
    )

    try:
        if len(content) > MAX_FILE_SIZE:
            yield _sse(
                {
                    "type": "error",
                    "message": "Fichier trop volumineux (max 100 Mo)",
                }
            )
            return

        emit_progress(
            on_progress,
            "upload",
            "running",
            phase_progress=50,
            message="Réception du fichier…",
        )

        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp_file:
            tmp_file.write(content)
            tmp_path = tmp_file.name

        emit_progress(
            on_progress,
            "upload",
            "completed",
            phase_progress=100,
            message="Vidéo enregistrée sur le serveur",
            detail=f"{len(content) / (1024 * 1024):.2f} Mo",
        )

        detector = get_detector()
        video_hash = detector.compute_hash(tmp_path)
        cache_key = f"analysis:v3:{video_hash}:{user_id}"

        cached = await cache_get(cache_key)
        if cached is not None:
            ttl_h = get_settings().analysis_cache_ttl_seconds / 3600
            logger.info(
                "[ANALYSE] Résultat servi depuis le cache Redis (TTL configuré : {:.1f} h)",
                ttl_h,
            )
            yield _sse(
                {
                    "type": "progress",
                    "phase": "done",
                    "status": "completed",
                    "label": "Synthèse du verdict",
                    "progress": 100,
                    "phaseProgress": 100,
                    "message": "Résultat en cache — analyse instantanée",
                }
            )
            yield _sse({"type": "result", "data": {**cached, "from_cache": True}})
            return

        analysis_thread = threading.Thread(target=run_analysis, daemon=True)
        analysis_thread.start()

        while analysis_thread.is_alive() or not progress_queue.empty():
            try:
                item = await asyncio.to_thread(progress_queue.get, True, 0.3)
            except queue.Empty:
                await asyncio.sleep(0.05)
                continue

            if item is None:
                break

            if item.get("type") == "_result":
                result = item["result"]
                now = datetime.now(timezone.utc)

                response: Dict[str, Any] = {
                    "final_verdict": result["final_verdict"],
                    "confidence_score": result["confidence_score"],
                    "fake_probability": result["fake_probability"],
                    "total_frames_analyzed": result["total_frames_analyzed"],
                    "duration_seconds": result["duration_seconds"],
                    "max_frames_analyzed": result.get(
                        "max_frames_analyzed",
                        result.get("max_frames_planned", 100),
                    ),
                    "frames_candidates": result.get(
                        "frames_candidates",
                        result.get("frames_extracted", 0),
                    ),
                    "frame_sample_rate": result.get("frame_sample_rate", 5),
                    "analysis_ok": result.get("analysis_ok", True),
                    "routing_mode": result.get("routing_mode"),
                    "routing_label": result.get("routing_label"),
                    "swin_frames_used": result.get("swin_frames_used", 0),
                    "sampling_mode": result.get("sampling_mode", "stride"),
                    "message": result.get("message"),
                    "from_cache": False,
                }

                if result.get("analysis_ok"):
                    analysis_id = ObjectId()
                    video_path = None
                    if tmp_path:
                        try:
                            video_path = save_analysis_video(
                                tmp_path, user_id, analysis_id, suffix
                            )
                            logger.info(
                                "[ANALYSE] ✓ Vidéo archivée — id={} chemin={}",
                                analysis_id,
                                video_path,
                            )
                        except Exception as exc:
                            logger.warning(
                                "[ANALYSE] ✗ Archivage vidéo échoué {} : {}",
                                analysis_id,
                                exc,
                            )

                    await get_analyses_collection().insert_one(
                        {
                            "_id": analysis_id,
                            "user_id": user_id,
                            "filename": filename,
                            "video_hash": video_hash,
                            "final_verdict": result["final_verdict"],
                            "confidence_score": result["confidence_score"],
                            "fake_probability": result["fake_probability"],
                            "total_frames_analyzed": result["total_frames_analyzed"],
                            "duration_seconds": result["duration_seconds"],
                            "routing_mode": result.get("routing_mode"),
                            "video_path": video_path,
                            "created_at": now,
                        }
                    )
                    await get_users_collection().update_one(
                        {"_id": ObjectId(user_id)},
                        {"$inc": {"total_analyses": 1}},
                    )
                    response["analysis_id"] = str(analysis_id)
                    await cache_set(
                        cache_key,
                        response,
                        ttl=get_settings().analysis_cache_ttl_seconds,
                    )

                yield _sse({"type": "result", "data": response})
                continue

            yield _sse(item)

    except Exception as exc:
        logger.exception("[ANALYSE] Stream interrompu : {}", exc)
        yield _sse({"type": "error", "message": str(exc)})
    finally:
        if analysis_thread is not None and analysis_thread.is_alive():
            logger.info("[ANALYSE] Attente fin du thread d'analyse avant nettoyage…")
            analysis_thread.join(timeout=900)
        _safe_remove_temp(tmp_path)
