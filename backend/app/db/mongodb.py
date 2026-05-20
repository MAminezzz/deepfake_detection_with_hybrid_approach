from typing import Optional

from loguru import logger
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import get_settings

_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None


async def connect_to_mongo() -> None:
    global _client, _db

    settings = get_settings()
    _client = AsyncIOMotorClient(settings.mongodb_url)
    _db = _client[settings.mongodb_db_name]

    await _client.admin.command("ping")
    logger.info("Connected to MongoDB: {}", settings.mongodb_db_name)

    users = _db["users"]
    await users.create_index("email", unique=True)

    analyses = _db["analyses"]
    await analyses.create_index([("user_id", 1), ("created_at", -1)])
    await analyses.create_index("video_hash")

    password_resets = _db["password_resets"]
    await password_resets.create_index("email")
    await password_resets.create_index("expires_at", expireAfterSeconds=0)

    logger.info("MongoDB indexes ensured")


async def close_mongo_connection() -> None:
    global _client, _db

    if _client is not None:
        _client.close()
        logger.info("MongoDB connection closed")

    _client = None
    _db = None


def get_db() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("MongoDB is not connected. Call connect_to_mongo() first.")
    return _db


def get_users_collection():
    return get_db()["users"]


def get_analyses_collection():
    return get_db()["analyses"]


def get_resets_collection():
    return get_db()["password_resets"]
