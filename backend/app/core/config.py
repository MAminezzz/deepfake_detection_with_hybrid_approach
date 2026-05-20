from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "ZEROFAKE"
    app_env: str = "development"
    app_port: int = 8000
    # True = rechargement auto à chaque sauvegarde (lent avec PyTorch sur Windows)
    uvicorn_reload: bool = False

    secret_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    mongodb_url: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "zerofake_db"

    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_db: int = 0
    redis_password: str = ""

    model_efficientnet_b3: str = "ml_models/efficientnet_b3.pth"
    model_swin_transformer: str = "ml_models/swin_transformer.pth"
    model_mobilenet_v3: str = "ml_models/mobilenet_v3.pth"
    model_efficientnet_b4: str = "ml_models/efficientnet_b4.pth"

    confidence_threshold: float = 0.85
    frame_sample_rate: int = 5
    max_frames_per_video: int = 100
    min_frames_per_video: int = 1
    device: str = "cuda"
    load_swin_on_startup: bool = False
    use_mtcnn: bool = True

    cors_origins: str = "http://localhost:5173"
    uploads_dir: str = "uploads"

    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_email: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "ZEROFAKE"

    reset_code_expire_minutes: int = 15

    # Durée de cache Redis pour le résultat d'une analyse (même vidéo + même utilisateur)
    analysis_cache_ttl_seconds: int = 3600

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
