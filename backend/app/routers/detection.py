import asyncio
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, StreamingResponse
from loguru import logger

from app.services.analysis_stream import ALLOWED_EXTENSIONS, MAX_FILE_SIZE, stream_video_analysis

from app.core.config import get_settings
from app.core.security import get_current_user
from app.db.mongodb import get_analyses_collection, get_users_collection
from app.db.redis_client import cache_get, cache_set
from app.schemas.analysis import AnalysisResult
from app.services.detector_service import get_detector
from app.services.storage import delete_analysis_video, get_video_absolute, save_analysis_video

router = APIRouter(prefix="/api/detection", tags=["detection"])



def _parse_created_at(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    raise ValueError("Format de created_at invalide")


def analysis_to_response(doc: Dict[str, Any]) -> AnalysisResult:
    return AnalysisResult(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        filename=doc["filename"],
        video_hash=doc["video_hash"],
        final_verdict=doc["final_verdict"],
        confidence_score=doc["confidence_score"],
        fake_probability=doc["fake_probability"],
        total_frames_analyzed=doc["total_frames_analyzed"],
        created_at=_parse_created_at(doc["created_at"]),
        duration_seconds=doc.get("duration_seconds", 0.0),
        has_video=bool(doc.get("video_path")),
        routing_mode=doc.get("routing_mode"),
    )


async def _save_analysis_record(
    user_id: str,
    filename: str,
    video_hash: str,
    result: Dict[str, Any],
    tmp_path: str,
    suffix: str,
) -> ObjectId:
    analysis_id = ObjectId()
    video_path = None
    if result.get("analysis_ok") and tmp_path:
        try:
            video_path = save_analysis_video(tmp_path, user_id, analysis_id, suffix)
        except Exception as exc:
            logger.warning("Vidéo non archivée pour {} : {}", analysis_id, exc)

    now = datetime.now(timezone.utc)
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
    return analysis_id


@router.post("/analyze")
async def analyze_video(
    file: UploadFile = File(...),
    current_user: Dict[str, str] = Depends(get_current_user),
) -> Dict[str, Any]:
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nom de fichier manquant",
        )

    suffix = Path(file.filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Format non supporté. Extensions autorisées : {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Fichier trop volumineux (max 100 Mo)",
        )

    tmp_path: str | None = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp_file:
            tmp_file.write(content)
            tmp_path = tmp_file.name

        detector = get_detector()
        video_hash = detector.compute_hash(tmp_path)
        user_id = current_user["user_id"]
        cache_key = f"analysis:v3:{video_hash}:{user_id}"

        cached = await cache_get(cache_key)
        if cached is not None:
            return {**cached, "from_cache": True}

        result = await asyncio.to_thread(detector.analyze_video, tmp_path)

        if result.get("analysis_ok"):
            await _save_analysis_record(
                user_id, file.filename, video_hash, result, tmp_path, suffix
            )

        response = {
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

        await cache_set(
            cache_key,
            response,
            ttl=get_settings().analysis_cache_ttl_seconds,
        )
        return response

    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Erreur analyse vidéo : {}", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de l'analyse de la vidéo",
        ) from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


@router.post("/analyze/stream")
async def analyze_video_stream(
    file: UploadFile = File(...),
    current_user: Dict[str, str] = Depends(get_current_user),
) -> StreamingResponse:
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nom de fichier manquant",
        )

    suffix = Path(file.filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Format non supporté. Extensions : {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content = await file.read()
    user_id = current_user["user_id"]

    return StreamingResponse(
        stream_video_analysis(content, file.filename, user_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/history")
async def get_history(
    limit: int = Query(20, ge=1, le=100),
    skip: int = Query(0, ge=0),
    current_user: Dict[str, str] = Depends(get_current_user),
) -> Dict[str, Any]:
    user_id = current_user["user_id"]
    analyses = get_analyses_collection()

    query = {"user_id": user_id}
    total = await analyses.count_documents(query)

    cursor = (
        analyses.find(query)
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
    )

    items: List[Dict[str, Any]] = []
    async for doc in cursor:
        created_at = _parse_created_at(doc["created_at"])
        items.append(
            {
                "id": str(doc["_id"]),
                "filename": doc["filename"],
                "final_verdict": doc["final_verdict"],
                "confidence_score": doc["confidence_score"],
                "fake_probability": doc.get("fake_probability", 0.0),
                "total_frames_analyzed": doc.get("total_frames_analyzed", 0),
                "duration_seconds": doc.get("duration_seconds", 0.0),
                "has_video": bool(doc.get("video_path")),
                "created_at": created_at.isoformat(),
            }
        )

    return {"total": total, "items": items, "skip": skip, "limit": limit}


@router.get("/result/{analysis_id}", response_model=AnalysisResult)
async def get_result(
    analysis_id: str,
    current_user: Dict[str, str] = Depends(get_current_user),
) -> AnalysisResult:
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analyse introuvable",
        )

    doc = await get_analyses_collection().find_one(
        {"_id": ObjectId(analysis_id), "user_id": current_user["user_id"]}
    )

    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analyse introuvable",
        )

    return analysis_to_response(doc)


@router.get("/result/{analysis_id}/video")
async def get_analysis_video(
    analysis_id: str,
    current_user: Dict[str, str] = Depends(get_current_user),
) -> FileResponse:
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analyse introuvable",
        )

    doc = await get_analyses_collection().find_one(
        {"_id": ObjectId(analysis_id), "user_id": current_user["user_id"]}
    )

    if not doc or not doc.get("video_path"):
        logger.warning(
            "[STOCKAGE] Vidéo absente en BD — analysis_id={} user={}",
            analysis_id,
            current_user["user_id"],
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vidéo non disponible pour cette analyse",
        )

    full = get_video_absolute(doc["video_path"])
    if not full:
        logger.warning(
            "[STOCKAGE] Fichier manquant sur disque — path={} analysis_id={}",
            doc.get("video_path"),
            analysis_id,
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Fichier vidéo introuvable sur le serveur",
        )

    media_types = {
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".mov": "video/quicktime",
        ".avi": "video/x-msvideo",
        ".mkv": "video/x-matroska",
    }
    media = media_types.get(full.suffix.lower(), "video/mp4")
    return FileResponse(full, media_type=media, filename=doc.get("filename"))


@router.delete("/result/{analysis_id}")
async def delete_result(
    analysis_id: str,
    current_user: Dict[str, str] = Depends(get_current_user),
) -> Dict[str, str]:
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analyse introuvable",
        )

    doc = await get_analyses_collection().find_one(
        {"_id": ObjectId(analysis_id), "user_id": current_user["user_id"]}
    )

    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analyse introuvable",
        )

    delete_analysis_video(doc.get("video_path"))
    await get_analyses_collection().delete_one({"_id": doc["_id"]})
    await get_users_collection().update_one(
        {"_id": ObjectId(current_user["user_id"])},
        {"$inc": {"total_analyses": -1}},
    )

    return {"message": "Analyse supprimée avec succès"}
