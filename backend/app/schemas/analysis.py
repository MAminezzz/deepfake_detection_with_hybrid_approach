from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel


class AnalysisResult(BaseModel):
    id: str
    user_id: str
    filename: str
    video_hash: str
    final_verdict: Literal["REAL", "FAKE", "UNKNOWN"]
    confidence_score: float
    fake_probability: float
    total_frames_analyzed: int
    created_at: datetime
    duration_seconds: float
    has_video: bool = False
    routing_mode: Optional[str] = None


class AnalysisSummary(BaseModel):
    id: str
    filename: str
    final_verdict: Literal["REAL", "FAKE", "UNKNOWN"]
    confidence_score: float
    created_at: datetime


class DashboardStats(BaseModel):
    total_analyses: int
    total_real: int
    total_fake: int
    fake_ratio: float
    recent_analyses: List[AnalysisSummary]
