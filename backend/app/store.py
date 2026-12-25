import time
import uuid

from app.config import settings
from app.schemas import SessionState

SESSION_STORE: dict[str, SessionState] = {}

MAX_MEMORY_ANCHORS = 8
MIN_TRUST_DELTA = -25
MAX_TRUST_DELTA = 20


def cleanup_expired_sessions(now: float | None = None) -> int:
    """Remove sessions that have exceeded the configured TTL."""
    current = now if now is not None else time.time()
    ttl = settings.session_ttl_seconds
    expired = [
        sid
        for sid, state in SESSION_STORE.items()
        if (current - state.updated_at) > ttl
    ]
    for sid in expired:
        SESSION_STORE.pop(sid, None)
    return len(expired)


def create_session() -> SessionState:
    """Create and store a new in-memory session."""
    now = time.time()
    cleanup_expired_sessions(now)
    session_id = str(uuid.uuid4())
    state = SessionState(
        session_id=session_id,
        created_at=now,
        updated_at=now,
    )
    SESSION_STORE[session_id] = state
    return state


def get_session(session_id: str) -> SessionState | None:
    """Fetch a live session by ID, or None if missing or expired."""
    now = time.time()
    cleanup_expired_sessions(now)
    state = SESSION_STORE.get(session_id)
    if state is not None:
        state.updated_at = now
    return state


def delete_session(session_id: str) -> bool:
    """Explicitly purge a session from memory."""
    return SESSION_STORE.pop(session_id, None) is not None


def clamp_trust_delta(delta: int) -> int:
    return max(MIN_TRUST_DELTA, min(MAX_TRUST_DELTA, int(delta)))


def apply_trust_delta(state: SessionState, delta: int) -> int:
    """Clamp and apply a trust delta, recording the new score in history."""
    applied = clamp_trust_delta(delta)
    new_score = max(0, min(100, state.trust_score + applied))
    state.trust_score = new_score
    state.trust_history.append(new_score)
    return applied


def append_memory_anchor(
    state: SessionState,
    anchor: str | None,
    max_anchors: int = MAX_MEMORY_ANCHORS,
) -> None:
    """Add a concise, non-duplicate memory anchor capped at max_anchors."""
    if not anchor:
        return
    cleaned = " ".join(anchor.strip().split())
    if not cleaned:
        return
    lower = cleaned.lower()
    if any(existing.lower() == lower for existing in state.memory_anchors):
        return
    state.memory_anchors.append(cleaned)
    if len(state.memory_anchors) > max_anchors:
        state.memory_anchors = state.memory_anchors[-max_anchors:]
