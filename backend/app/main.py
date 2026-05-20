import asyncio
import sys
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from app.core.config import get_settings
from app.db.mongodb import close_mongo_connection, connect_to_mongo
from app.db.redis_client import close_redis_connection, connect_to_redis
from app.routers import auth, dashboard, detection


logger.remove()
logger.add(
    sys.stdout,
    format="<green>{time:HH:mm:ss}</green> | <level>{level: <8}</level> | <level>{message}</level>",
    level="INFO",
    colorize=True,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logger.info("Démarrage ZEROFAKE API ({})", settings.app_env)

    await connect_to_mongo()
    try:
        await connect_to_redis()
    except Exception as exc:
        logger.warning("Redis ignoré au démarrage : {}", exc)

    from app.services.detector_service import reset_detector

    reset_detector()
    logger.info(
        "API prête — analyse : device={} FRAME_SAMPLE_RATE={} MAX_FRAMES={}",
        settings.device,
        settings.frame_sample_rate,
        settings.max_frames_per_video,
    )

    try:
        yield
    finally:
        try:
            await close_mongo_connection()
            await close_redis_connection()
            logger.info("Arrêt ZEROFAKE API")
        except asyncio.CancelledError:
            logger.info("Arrêt ZEROFAKE API (interruption Ctrl+C)")
        except Exception as exc:
            logger.warning("Nettoyage à l'arrêt : {}", exc)


settings = get_settings()

app = FastAPI(
    title="ZEROFAKE API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(detection.router)
app.include_router(dashboard.router)


@app.get("/")
async def root() -> dict:
    return {
        "name": settings.app_name,
        "version": "1.0.0",
        "tagline": "Zero Tolerance for Fake.",
    }


@app.get("/health")
async def health() -> dict:
    from app.models.deepfake_models import ModelRegistry

    models_loaded = (
        ModelRegistry.efficientnet_b3 is not None
        or ModelRegistry.swin_transformer is not None
    )
    return {
        "status": "ok",
        "auth_ready": True,
        "models_ready": models_loaded,
    }


@app.get("/api/health")
async def api_health() -> dict:
    return await health()


def run_server() -> None:
    """Démarrage Uvicorn ; arrêt Ctrl+C géré proprement sur Windows."""
    config = uvicorn.Config(
        "app.main:app",
        host="127.0.0.1",
        port=settings.app_port,
        reload=settings.uvicorn_reload,
        log_level="info",
    )
    server = uvicorn.Server(config)

    try:
        asyncio.run(server.serve())
    except KeyboardInterrupt:
        logger.info(
            "Serveur arrêté (Ctrl+C). Ce n'est pas une erreur de l'application."
        )
    except SystemExit:
        raise
    except Exception as exc:
        if isinstance(exc, asyncio.CancelledError):
            logger.info("Serveur arrêté (annulation des tâches asyncio).")
        else:
            raise


if __name__ == "__main__":
    run_server()
