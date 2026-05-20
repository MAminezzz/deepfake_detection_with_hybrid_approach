"""Stockage fichiers : vidéos d'analyse et avatars utilisateur."""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Optional

from bson import ObjectId

from app.core.config import get_settings

ALLOWED_VIDEO_EXT = {".mp4", ".avi", ".mov", ".mkv", ".webm"}
ALLOWED_AVATAR_EXT = {".jpg", ".jpeg", ".png", ".webp"}
MAX_AVATAR_BYTES = 5 * 1024 * 1024


def _uploads_root() -> Path:
    root = Path(get_settings().uploads_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def video_dir(user_id: str) -> Path:
    path = _uploads_root() / "videos" / user_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def avatar_dir() -> Path:
    path = _uploads_root() / "avatars"
    path.mkdir(parents=True, exist_ok=True)
    return path


def save_analysis_video(
    source_path: str,
    user_id: str,
    analysis_id: ObjectId,
    suffix: str,
) -> str:
    """Copie la vidéo vers uploads/videos/{user_id}/{analysis_id}{suffix}. Retourne le chemin relatif."""
    from loguru import logger

    suffix = suffix.lower() if suffix.lower() in ALLOWED_VIDEO_EXT else ".mp4"
    dest = video_dir(user_id) / f"{analysis_id}{suffix}"
    shutil.copy2(source_path, dest)
    rel = str(dest.relative_to(_uploads_root()))
    logger.info(
        "[STOCKAGE] Vidéo archivée — {} ({} octets)",
        dest.resolve(),
        dest.stat().st_size if dest.is_file() else 0,
    )
    return rel


def get_video_absolute(relative_path: str) -> Optional[Path]:
    if not relative_path:
        return None
    full = _uploads_root() / relative_path
    return full if full.is_file() else None


def delete_analysis_video(relative_path: Optional[str]) -> None:
    full = get_video_absolute(relative_path) if relative_path else None
    if full and full.is_file():
        full.unlink(missing_ok=True)


def save_user_avatar(user_id: str, source_path: str, suffix: str) -> str:
    suffix = suffix.lower()
    if suffix not in ALLOWED_AVATAR_EXT:
        suffix = ".jpg"
    dest = avatar_dir() / f"{user_id}{suffix}"
    for old in avatar_dir().glob(f"{user_id}.*"):
        if old != dest:
            old.unlink(missing_ok=True)
    shutil.copy2(source_path, dest)
    return str(dest.relative_to(_uploads_root()))


def get_avatar_absolute(relative_path: str) -> Optional[Path]:
    return get_video_absolute(relative_path)
