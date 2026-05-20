import os
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from loguru import logger
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.mongodb import get_resets_collection, get_users_collection
from app.schemas.user import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    Token,
    UserLogin,
    UserRegister,
    UserResponse,
    VerifyCodeRequest,
)
from app.services.storage import (
    ALLOWED_AVATAR_EXT,
    MAX_AVATAR_BYTES,
    get_avatar_absolute,
    save_user_avatar,
)
from app.services.email_service import (
    generate_reset_code,
    send_reset_code_email,
    send_welcome_email,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class MessageResponse(BaseModel):
    message: str


class VerifyCodeResponse(BaseModel):
    valid: bool


def _parse_birth_date(value: Any) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        return date.fromisoformat(value[:10])
    raise ValueError("Format de date de naissance invalide")


def _parse_created_at(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    raise ValueError("Format de created_at invalide")


def user_to_response(doc: Dict[str, Any]) -> UserResponse:
    return UserResponse(
        id=str(doc["_id"]),
        first_name=doc["first_name"],
        last_name=doc["last_name"],
        email=doc["email"],
        birth_date=_parse_birth_date(doc["birth_date"]),
        created_at=_parse_created_at(doc["created_at"]),
        total_analyses=doc.get("total_analyses", 0),
        avatar_url="/api/auth/me/avatar" if doc.get("avatar_path") else None,
    )


def _build_tokens(user_doc: Dict[str, Any]) -> Token:
    user_id = str(user_doc["_id"])
    email = user_doc["email"]
    token_data = {"sub": user_id, "email": email}

    return Token(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        user=user_to_response(user_doc),
    )


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister) -> Token:
    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Les mots de passe ne correspondent pas",
        )

    users = get_users_collection()
    existing = await users.find_one({"email": payload.email})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cet email est déjà utilisé",
        )

    now = datetime.now(timezone.utc)
    user_doc = {
        "first_name": payload.first_name,
        "last_name": payload.last_name,
        "birth_date": payload.birth_date.isoformat(),
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "created_at": now,
        "total_analyses": 0,
    }

    result = await users.insert_one(user_doc)
    user_doc["_id"] = result.inserted_id

    try:
        await send_welcome_email(payload.email, payload.first_name)
    except Exception as exc:
        logger.warning("Email de bienvenue non envoyé pour {} : {}", payload.email, exc)

    return _build_tokens(user_doc)


@router.post("/login", response_model=Token)
async def login(payload: UserLogin) -> Token:
    users = get_users_collection()
    user_doc = await users.find_one({"email": payload.email})

    if not user_doc or not verify_password(payload.password, user_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email ou mot de passe incorrect",
        )

    return _build_tokens(user_doc)


@router.post("/refresh")
async def refresh_token(payload: RefreshTokenRequest) -> Dict[str, str]:
    token_payload = decode_token(payload.refresh_token)

    if token_payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    user_id = token_payload.get("sub")
    email = token_payload.get("email")

    if not user_id or not email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    access_token = create_access_token({"sub": str(user_id), "email": email})
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: Dict[str, str] = Depends(get_current_user)) -> UserResponse:
    users = get_users_collection()
    user_doc = await users.find_one({"_id": ObjectId(current_user["user_id"])})

    if not user_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Utilisateur introuvable",
        )

    return user_to_response(user_doc)


@router.post("/logout", response_model=MessageResponse)
async def logout(
    current_user: Dict[str, str] = Depends(get_current_user),
) -> MessageResponse:
    return MessageResponse(message="Déconnexion réussie")


@router.post("/change-password", response_model=MessageResponse)
async def change_password(
    payload: ChangePasswordRequest,
    current_user: Dict[str, str] = Depends(get_current_user),
) -> MessageResponse:
    if payload.new_password != payload.confirm_new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Les mots de passe ne correspondent pas",
        )

    users = get_users_collection()
    user_doc = await users.find_one({"_id": ObjectId(current_user["user_id"])})

    if not user_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Utilisateur introuvable",
        )

    if not verify_password(payload.current_password, user_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mot de passe actuel incorrect",
        )

    await users.update_one(
        {"_id": user_doc["_id"]},
        {"$set": {"password_hash": hash_password(payload.new_password)}},
    )

    return MessageResponse(message="Mot de passe modifié avec succès")


@router.post("/avatar", response_model=UserResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: Dict[str, str] = Depends(get_current_user),
) -> UserResponse:
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fichier manquant",
        )

    suffix = Path(file.filename).suffix.lower()
    if suffix not in ALLOWED_AVATAR_EXT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Format accepté : JPG, PNG ou WEBP",
        )

    content = await file.read()
    if len(content) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image trop volumineuse (max 5 Mo)",
        )

    user_id = current_user["user_id"]
    tmp_path: str | None = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        avatar_path = save_user_avatar(user_id, tmp_path, suffix)
        users = get_users_collection()
        await users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"avatar_path": avatar_path}},
        )
        user_doc = await users.find_one({"_id": ObjectId(user_id)})
        if not user_doc:
            raise HTTPException(status_code=404, detail="Utilisateur introuvable")
        return user_to_response(user_doc)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


@router.get("/me/avatar")
async def get_my_avatar(
    current_user: Dict[str, str] = Depends(get_current_user),
) -> FileResponse:
    users = get_users_collection()
    user_doc = await users.find_one({"_id": ObjectId(current_user["user_id"])})

    if not user_doc or not user_doc.get("avatar_path"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Aucune photo de profil",
        )

    full = get_avatar_absolute(user_doc["avatar_path"])
    if not full:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Fichier avatar introuvable",
        )

    media = "image/jpeg"
    if full.suffix.lower() == ".png":
        media = "image/png"
    elif full.suffix.lower() == ".webp":
        media = "image/webp"

    return FileResponse(full, media_type=media)


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(payload: ForgotPasswordRequest) -> MessageResponse:
    settings = get_settings()
    users = get_users_collection()
    resets = get_resets_collection()

    user_doc = await users.find_one({"email": payload.email})

    if user_doc:
        code = generate_reset_code()
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(minutes=settings.reset_code_expire_minutes)

        await resets.update_one(
            {"email": payload.email},
            {
                "$set": {
                    "email": payload.email,
                    "code": code,
                    "expires_at": expires_at,
                    "used": False,
                    "created_at": now,
                }
            },
            upsert=True,
        )

        try:
            await send_reset_code_email(
                payload.email,
                user_doc["first_name"],
                code,
            )
        except Exception as exc:
            logger.warning("Email de reset non envoyé pour {} : {}", payload.email, exc)

    return MessageResponse(
        message="Si cet email existe, un code a été envoyé",
    )


@router.post("/verify-reset-code", response_model=VerifyCodeResponse)
async def verify_reset_code(payload: VerifyCodeRequest) -> VerifyCodeResponse:
    resets = get_resets_collection()
    now = datetime.now(timezone.utc)

    reset_doc = await resets.find_one(
        {
            "email": payload.email,
            "code": payload.code,
            "used": False,
            "expires_at": {"$gt": now},
        }
    )

    if not reset_doc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Code invalide ou expiré",
        )

    return VerifyCodeResponse(valid=True)


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(payload: ResetPasswordRequest) -> MessageResponse:
    if payload.new_password != payload.confirm_new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Les mots de passe ne correspondent pas",
        )

    resets = get_resets_collection()
    users = get_users_collection()
    now = datetime.now(timezone.utc)

    reset_doc = await resets.find_one(
        {
            "email": payload.email,
            "code": payload.code,
            "used": False,
            "expires_at": {"$gt": now},
        }
    )

    if not reset_doc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Code invalide ou expiré",
        )

    await users.update_one(
        {"email": payload.email},
        {"$set": {"password_hash": hash_password(payload.new_password)}},
    )

    await resets.update_one(
        {"_id": reset_doc["_id"]},
        {"$set": {"used": True}},
    )

    return MessageResponse(message="Mot de passe réinitialisé avec succès")
