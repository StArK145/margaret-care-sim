from typing import Literal

from pydantic import BaseModel, Field

SessionMode = Literal["in_character", "support_pause", "ended"]
MargaretMood = Literal["calm", "guarded", "defensive", "receptive"]
StudentTone = Literal["rushed_or_forceful", "neutral", "patient_and_respectful"]
TurnRole = Literal["student", "margaret", "facilitator"]


class TurnRecord(BaseModel):
    role: TurnRole
    text: str
    tone: StudentTone | None = None
    trust_after: int | None = None
    timestamp: float


class SessionState(BaseModel):
    session_id: str
    mode: SessionMode = "in_character"
    trust_score: int = 40
    margaret_mood: MargaretMood = "guarded"
    memory_anchors: list[str] = Field(default_factory=list)
    turns: list[TurnRecord] = Field(default_factory=list)
    trust_history: list[int] = Field(default_factory=lambda: [40])
    created_at: float
    updated_at: float


class LLMTurnOutput(BaseModel):
    student_distress_detected: bool = False
    distress_reason: str | None = None
    student_tone: StudentTone = "neutral"
    trust_delta: int = Field(default=0, ge=-30, le=25)
    margaret_mood: MargaretMood = "guarded"
    new_memory_anchor: str | None = None
    spoken_reply: str = Field(min_length=1)


class SessionStartResponse(BaseModel):
    session_id: str
    mode: SessionMode
    spoken_reply: str
    audio_base64: str | None = None
    audio_mime: str = "audio/mpeg"
    voice_profile: str
    trust_score: int
    margaret_mood: MargaretMood
    memory_anchors: list[str]


class SessionTurnResponse(BaseModel):
    session_id: str
    mode: SessionMode
    student_transcript: str
    spoken_reply: str
    audio_base64: str | None = None
    audio_mime: str = "audio/mpeg"
    voice_profile: str
    student_tone: StudentTone | None = None
    trust_delta: int = 0
    trust_score: int
    margaret_mood: MargaretMood
    memory_anchors: list[str]
    model_used: str | None = None
    turn_count: int
