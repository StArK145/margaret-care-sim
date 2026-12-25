import time

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.prompts.margaret import OPENING_LINE
from app.schemas import SessionStartResponse, SessionTurnResponse, TurnRecord
from app.services.llm_service import generate_margaret_turn
from app.services.stt_service import transcribe_audio
from app.services.tts_service import select_voice_profile, synthesize_speech_base64
from app.store import (
    append_memory_anchor,
    apply_trust_delta,
    create_session,
    get_session,
)

router = APIRouter(prefix="/api/session", tags=["session"])


@router.post("/start", response_model=SessionStartResponse)
async def start_session() -> SessionStartResponse:
    state = create_session()
    state.turns.append(
        TurnRecord(
            role="margaret",
            text=OPENING_LINE,
            trust_after=state.trust_score,
            timestamp=time.time(),
        )
    )

    voice_profile = select_voice_profile(state.mode, state.margaret_mood)
    audio_base64 = await synthesize_speech_base64(OPENING_LINE, voice_profile)

    return SessionStartResponse(
        session_id=state.session_id,
        mode=state.mode,
        spoken_reply=OPENING_LINE,
        audio_base64=audio_base64,
        voice_profile=voice_profile,
        trust_score=state.trust_score,
        margaret_mood=state.margaret_mood,
        memory_anchors=list(state.memory_anchors),
    )


@router.post("/turn", response_model=SessionTurnResponse)
async def submit_turn(
    session_id: str = Form(...),
    text: str | None = Form(None),
    audio: UploadFile | None = File(None),
) -> SessionTurnResponse:
    state = get_session(session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found or expired.")

    student_transcript = ""
    if audio is not None:
        audio_bytes = await audio.read()
        if audio_bytes:
            try:
                student_transcript = await transcribe_audio(
                    audio_bytes=audio_bytes,
                    filename=audio.filename or "audio.webm",
                    content_type=audio.content_type or "audio/webm",
                )
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            except Exception as exc:
                raise HTTPException(
                    status_code=502,
                    detail=f"Speech transcription failed: {exc}",
                ) from exc

    if not student_transcript and text is not None:
        student_transcript = text.strip()

    if not student_transcript:
        raise HTTPException(
            status_code=400,
            detail="Please provide a non-empty text message or audio recording.",
        )

    try:
        llm_output, model_used = await generate_margaret_turn(state, student_transcript)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to generate resident response: {exc}",
        ) from exc

    now = time.time()
    state.turns.append(
        TurnRecord(
            role="student",
            text=student_transcript,
            tone=llm_output.student_tone,
            timestamp=now,
        )
    )

    applied_delta = apply_trust_delta(state, llm_output.trust_delta)
    state.margaret_mood = llm_output.margaret_mood
    append_memory_anchor(state, llm_output.new_memory_anchor)

    reply_text = llm_output.spoken_reply.strip()
    state.turns.append(
        TurnRecord(
            role="margaret",
            text=reply_text,
            trust_after=state.trust_score,
            timestamp=time.time(),
        )
    )

    voice_profile = select_voice_profile(state.mode, state.margaret_mood)
    audio_base64 = await synthesize_speech_base64(reply_text, voice_profile)

    return SessionTurnResponse(
        session_id=state.session_id,
        mode=state.mode,
        student_transcript=student_transcript,
        spoken_reply=reply_text,
        audio_base64=audio_base64,
        voice_profile=voice_profile,
        student_tone=llm_output.student_tone,
        trust_delta=applied_delta,
        trust_score=state.trust_score,
        margaret_mood=state.margaret_mood,
        memory_anchors=list(state.memory_anchors),
        model_used=model_used,
        turn_count=len(state.turns),
    )
