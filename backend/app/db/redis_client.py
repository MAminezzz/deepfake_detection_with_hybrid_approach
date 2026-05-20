import json
from typing import Any, Optional

from loguru import logger
import redis.asyncio as redis

from app.core.config import get_settings

_redis: Optional[redis.Redis] = None
_redis_available: bool = False


def is_redis_available() -> bool:
    return _redis_available


async def connect_to_redis() -> None:
    global _redis, _redis_available

    settings = get_settings()
    try:
        _redis = redis.Redis(
            host=settings.redis_host,
            port=settings.redis_port,
            db=settings.redis_db,
            password=settings.redis_password or None,
            decode_responses=True,
        )
        await _redis.ping()
        _redis_available = True
        logger.info("Connected to Redis at {}:{}", settings.redis_host, settings.redis_port)
    except Exception as exc:
        _redis = None
        _redis_available = False
        logger.warning(
            "Redis indisponible ({}:{}) — mode dégradé sans cache : {}",
            settings.redis_host,
            settings.redis_port,
            exc,
        )


async def close_redis_connection() -> None:
    global _redis, _redis_available

    if _redis is not None:
        await _redis.close()
        logger.info("Redis connection closed")

    _redis = None
    _redis_available = False


def get_redis() -> redis.Redis:
    if not _redis_available or _redis is None:
        raise RuntimeError("Redis is not connected.")
    return _redis


async def cache_set(key: str, value: Any, ttl: int = 300) -> None:
    if not _redis_available:
        return
    try:
        client = get_redis()
        await client.setex(key, ttl, json.dumps(value, default=str))
    except Exception as exc:
        logger.warning("cache_set échoué pour {} : {}", key, exc)


async def cache_get(key: str) -> Optional[Any]:
    if not _redis_available:
        return None
    try:
        client = get_redis()
        raw = await client.get(key)
        if raw is None:
            return None
        return json.loads(raw)
    except Exception as exc:
        logger.warning("cache_get échoué pour {} : {}", key, exc)
        return None


async def cache_delete(key: str) -> None:
    if not _redis_available:
        return
    try:
        client = get_redis()
        await client.delete(key)
    except Exception as exc:
        logger.warning("cache_delete échoué pour {} : {}", key, exc)
