import time

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.prompts.margaret import OPENING_LINE
from app.schemas import (
    DistressSource,
    FeedbackDimension,
    SessionEndRequest,
    SessionEndResponse,
    SessionFeedback,
    SessionResumeRequest,
    SessionResumeResponse,
    SessionStartResponse,
    SessionTurnResponse,
    TurnRecord,
)
from app.services.llm_service import evaluate_session, generate_margaret_turn
from app.services.safety import FACILITATOR_PAUSE_MESSAGE, check_student_distress
from app.services.stt_service import transcribe_audio
from app.services.tts_service import select_voice_profile, synthesize_speech_base64
from app.store import (
    append_memory_anchor,
    apply_trust_delta,
    create_session,
    delete_session,
    get_session,
)

router = APIRouter(prefix="/api/session", tags=["session"])


async def _build_support_pause_response(
    state,
    student_transcript: str,
    distress_source: DistressSource,
    distress_reason: str | None,
    model_used: str | None = None,
) -> SessionTurnResponse:
    """Switch session to support_pause and return facilitator audio without updating Margaret."""
    state.mode = "support_pause"
    now = time.time()
    state.turns.append(
        TurnRecord(
            role="student",
            text=student_transcript,
            timestamp=now,
        )
    )
    state.turns.append(
        TurnRecord(
            role="facilitator",
            text=FACILITATOR_PAUSE_MESSAGE,
            timestamp=time.time(),
        )
    )

    voice_profile = select_voice_profile("support_pause", state.margaret_mood)
    audio_base64 = await synthesize_speech_base64(FACILITATOR_PAUSE_MESSAGE, voice_profile)

    return SessionTurnResponse(
        session_id=state.session_id,
        mode=state.mode,
        student_transcript=student_transcript,
        spoken_reply=FACILITATOR_PAUSE_MESSAGE,
        audio_base64=audio_base64,
        voice_profile=voice_profile,
        student_tone=None,
        trust_delta=0,
        trust_score=state.trust_score,
        margaret_mood=state.margaret_mood,
        memory_anchors=list(state.memory_anchors),
        model_used=model_used,
        turn_count=len(state.turns),
        distress_triggered=True,
        distress_source=distress_source,
        distress_reason=distress_reason,
    )


def _build_empty_session_feedback() -> SessionFeedback:
    placeholder = FeedbackDimension(
        rating="Developing",
        what_worked="You started the simulation and opened the conversation with Margaret.",
        next_step="Try speaking or typing at least one turn so we can offer tailored feedback.",
        evidence_quote="(No student turns recorded)",
    )
    return SessionFeedback(
        overall_summary="The session ended before any student turns were recorded.",
        communication=placeholder,
        consent=placeholder,
        dignity=placeholder,
    )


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

    # Layer 1: Deterministic distress pre-check BEFORE calling the LLM.
    safety_result = check_student_distress(student_transcript)
    if safety_result.triggered:
        return await _build_support_pause_response(
            state=state,
            student_transcript=student_transcript,
            distress_source="deterministic",
            distress_reason=safety_result.reason,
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

    # Layer 2: LLM distress classification override.
    if llm_output.student_distress_detected:
        return await _build_support_pause_response(
            state=state,
            student_transcript=student_transcript,
            distress_source="llm",
            distress_reason=llm_output.distress_reason
            or "Emotional distress detected during turn analysis.",
            model_used=model_used,
        )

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
        distress_triggered=False,
    )


@router.post("/resume", response_model=SessionResumeResponse)
async def resume_session(payload: SessionResumeRequest) -> SessionResumeResponse:
    state = get_session(payload.session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found or expired.")

    if state.mode == "support_pause":
        state.mode = "in_character"

    return SessionResumeResponse(
        session_id=state.session_id,
        mode=state.mode,
        trust_score=state.trust_score,
        margaret_mood=state.margaret_mood,
        memory_anchors=list(state.memory_anchors),
    )


@router.post("/end", response_model=SessionEndResponse)
async def end_session(payload: SessionEndRequest) -> SessionEndResponse:
    state = get_session(payload.session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found or expired.")

    has_student_turn = any(turn.role == "student" for turn in state.turns)
    model_used: str | None = None

    if has_student_turn:
        try:
            feedback, model_used = await evaluate_session(state)
        except ValueError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Failed to generate end-of-session feedback: {exc}",
            ) from exc
    else:
        feedback = _build_empty_session_feedback()

    final_trust_score = state.trust_score
    trust_history = list(state.trust_history)
    state.mode = "ended"
    purged = delete_session(state.session_id)

    return SessionEndResponse(
        session_id=state.session_id,
        mode="ended",
        final_trust_score=final_trust_score,
        trust_history=trust_history,
        feedback=feedback,
        model_used=model_used,
        session_purged=purged,
    )
