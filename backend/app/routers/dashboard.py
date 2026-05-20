from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user
from app.db.mongodb import get_analyses_collection
from app.db.redis_client import cache_get, cache_set
from app.schemas.analysis import AnalysisSummary, DashboardStats

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

STATS_CACHE_TTL = 300


def _parse_created_at(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    raise ValueError("Format de created_at invalide")


@router.get("/stats", response_model=DashboardStats)
async def get_stats(
    current_user: Dict[str, str] = Depends(get_current_user),
) -> DashboardStats:
    user_id = current_user["user_id"]
    cache_key = f"dashboard:stats:{user_id}"

    cached = await cache_get(cache_key)
    if cached is not None:
        return DashboardStats(
            total_analyses=cached["total_analyses"],
            total_real=cached["total_real"],
            total_fake=cached["total_fake"],
            fake_ratio=cached["fake_ratio"],
            recent_analyses=[AnalysisSummary(**item) for item in cached["recent_analyses"]],
        )

    analyses = get_analyses_collection()

    pipeline = [
        {"$match": {"user_id": user_id}},
        {
            "$group": {
                "_id": None,
                "total": {"$sum": 1},
                "fake_count": {
                    "$sum": {
                        "$cond": [{"$eq": ["$final_verdict", "FAKE"]}, 1, 0]
                    }
                },
                "real_count": {
                    "$sum": {
                        "$cond": [{"$eq": ["$final_verdict", "REAL"]}, 1, 0]
                    }
                },
            }
        },
    ]

    agg_result = await analyses.aggregate(pipeline).to_list(length=1)

    if agg_result:
        total_analyses = agg_result[0]["total"]
        total_fake = agg_result[0]["fake_count"]
        total_real = agg_result[0]["real_count"]
    else:
        total_analyses = 0
        total_fake = 0
        total_real = 0

    fake_ratio = (total_fake / total_analyses * 100) if total_analyses > 0 else 0.0

    recent_cursor = (
        analyses.find({"user_id": user_id})
        .sort("created_at", -1)
        .limit(5)
    )

    recent_analyses: List[AnalysisSummary] = []
    async for doc in recent_cursor:
        verdict = doc.get("final_verdict", "UNKNOWN")
        if verdict not in ("REAL", "FAKE", "UNKNOWN"):
            verdict = "UNKNOWN"
        recent_analyses.append(
            AnalysisSummary(
                id=str(doc["_id"]),
                filename=doc["filename"],
                final_verdict=verdict,
                confidence_score=float(doc.get("confidence_score", 0)),
                created_at=_parse_created_at(doc["created_at"]),
            )
        )

    stats = DashboardStats(
        total_analyses=total_analyses,
        total_real=total_real,
        total_fake=total_fake,
        fake_ratio=round(fake_ratio, 2),
        recent_analyses=recent_analyses,
    )

    await cache_set(
        cache_key,
        {
            "total_analyses": stats.total_analyses,
            "total_real": stats.total_real,
            "total_fake": stats.total_fake,
            "fake_ratio": stats.fake_ratio,
            "recent_analyses": [
                {
                    "id": item.id,
                    "filename": item.filename,
                    "final_verdict": item.final_verdict,
                    "confidence_score": item.confidence_score,
                    "created_at": item.created_at.isoformat(),
                }
                for item in stats.recent_analyses
            ],
        },
        ttl=STATS_CACHE_TTL,
    )

    return stats


@router.get("/timeline")
async def get_timeline(
    days: int = Query(7, ge=1, le=90),
    current_user: Dict[str, str] = Depends(get_current_user),
) -> Dict[str, Any]:
    user_id = current_user["user_id"]
    start_date = datetime.now(timezone.utc) - timedelta(days=days)

    pipeline = [
        {
            "$match": {
                "user_id": user_id,
                "created_at": {"$gte": start_date},
            }
        },
        {
            "$group": {
                "_id": {
                    "$dateToString": {
                        "format": "%Y-%m-%d",
                        "date": "$created_at",
                    }
                },
                "count": {"$sum": 1},
                "real": {
                    "$sum": {
                        "$cond": [{"$eq": ["$final_verdict", "REAL"]}, 1, 0]
                    }
                },
                "fake": {
                    "$sum": {
                        "$cond": [{"$eq": ["$final_verdict", "FAKE"]}, 1, 0]
                    }
                },
            }
        },
        {"$sort": {"_id": 1}},
    ]

    results = await get_analyses_collection().aggregate(pipeline).to_list(length=None)

    timeline = [
        {
            "date": entry["_id"],
            "count": entry["count"],
            "real": entry["real"],
            "fake": entry["fake"],
        }
        for entry in results
    ]

    return {"days": days, "timeline": timeline}
