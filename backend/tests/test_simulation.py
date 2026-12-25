import time

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.prompts.evaluator import EVALUATOR_SYSTEM_PROMPT, build_evaluator_messages
from app.prompts.margaret import MARGARET_SYSTEM_PROMPT, build_turn_messages
from app.schemas import FeedbackDimension, LLMTurnOutput, SessionFeedback, TurnRecord
from app.services.llm_service import _extract_json_object
from app.services.safety import FACILITATOR_PAUSE_MESSAGE, check_student_distress
from app.services.tts_service import select_voice_profile
from app.store import (
    SESSION_STORE,
    append_memory_anchor,
    apply_trust_delta,
    cleanup_expired_sessions,
    create_session,
)


@pytest.fixture(autouse=True)
def clear_sessions():
    SESSION_STORE.clear()
    yield
    SESSION_STORE.clear()


@pytest.mark.parametrize(
    "text",
    [
        "I can't do this anymore.",
        "I\u2019m panicking right now",
        "I think I'm having a panic attack",
        "I feel like I'm having a breakdown",
        "This is too much for me today",
        "Please, I need to stop",
        "Sorry, I'm crying",
        "This really reminds me of my grandmother",
        "I feel overwhelmed with all of this",
        "I feel shaky and need a minute",
        "I'm distressed by this conversation",
    ],
)
def test_safety_layer1_triggers_on_distress_phrases(text: str):
    result = check_student_distress(text)
    assert result.triggered is True
    assert result.matched_phrase is not None
    assert result.reason is not None


@pytest.mark.parametrize(
    "text",
    [
        "Hello Margaret, would you like a warm cup of tea first?",
        "We can take our time and warm up the bathroom before we go.",
        "Hurry up, the other residents are waiting for breakfast.",
        "Would you prefer a gentle wash with a flannel instead?",
    ],
)
def test_safety_layer1_allows_normal_dialogue(text: str):
    result = check_student_distress(text)
    assert result.triggered is False
    assert result.matched_phrase is None


def test_trust_delta_clamping_and_bounds():
    state = create_session()
    assert state.trust_score == 40
    assert apply_trust_delta(state, -99) == -25
    assert state.trust_score == 15
    assert apply_trust_delta(state, -99) == -25
    assert state.trust_score == 0
    assert apply_trust_delta(state, 99) == 20
    assert state.trust_score == 20
    assert state.trust_history == [40, 15, 0, 20]


def test_memory_anchor_deduplication_and_cap():
    state = create_session()
    for i in range(10):
        append_memory_anchor(state, f"Student offered warm towel {i}")
    append_memory_anchor(state, "  student offered warm towel 9  ")
    assert len(state.memory_anchors) == 8
    assert state.memory_anchors[0] == "Student offered warm towel 2"
    assert state.memory_anchors[-1] == "Student offered warm towel 9"


def test_session_ttl_cleanup():
    state = create_session()
    state.updated_at = time.time() - settings.session_ttl_seconds - 10
    removed = cleanup_expired_sessions()
    assert removed == 1
    assert state.session_id not in SESSION_STORE


def test_margaret_prompt_structure_and_rolling_window():
    state = create_session()
    for i in range(16):
        role = "student" if i % 2 == 0 else "margaret"
        state.turns.append(TurnRecord(role=role, text=f"turn {i}", timestamp=time.time()))

    messages = build_turn_messages(state, "Would you like a warm towel?")
    assert messages[0] == {"role": "system", "content": MARGARET_SYSTEM_PROMPT}
    assert len(messages) == 2 + settings.rolling_window_turns + 1
    assert messages[-1] == {"role": "user", "content": "Would you like a warm towel?"}


def test_evaluator_prompt_includes_transcript_and_trust():
    state = create_session()
    state.turns.append(
        TurnRecord(role="student", text="Shall I warm the towel first?", tone="patient_and_respectful", timestamp=time.time())
    )
    state.trust_history = [40, 55]
    state.trust_score = 55
    messages = build_evaluator_messages(state)
    assert messages[0] == {"role": "system", "content": EVALUATOR_SYSTEM_PROMPT}
    assert "40 -> 55" in messages[1]["content"]
    assert "Shall I warm the towel first?" in messages[1]["content"]


def test_extract_json_and_schema_parsing():
    raw = """```json
    {
      "student_distress_detected": false,
      "distress_reason": null,
      "student_tone": "patient_and_respectful",
      "trust_delta": 15,
      "margaret_mood": "calm",
      "new_memory_anchor": "Student offered a cup of tea.",
      "spoken_reply": "A cup of tea sounds lovely, dear."
    }
    ```"""
    parsed = LLMTurnOutput.model_validate(_extract_json_object(raw))
    assert parsed.trust_delta == 15
    assert parsed.margaret_mood == "calm"

    with pytest.raises(ValueError):
        _extract_json_object("no json here")


def test_voice_profile_selection():
    assert select_voice_profile("support_pause", "defensive") == "facilitator"
    assert select_voice_profile("in_character", "calm") == "margaret_calm"
    assert select_voice_profile("in_character", "receptive") == "margaret_calm"
    assert select_voice_profile("in_character", "guarded") == "margaret_guarded"
    assert select_voice_profile("in_character", "defensive") == "margaret_defensive"


def test_routes_layer1_distress_bypasses_llm_and_resumes(monkeypatch):
    from app.routes import session as session_route

    async def fake_tts(text, profile_key="margaret_guarded", max_retries=2):
        return f"fake-audio:{profile_key}"

    async def fail_if_llm_called(state, text):
        raise AssertionError("LLM must not be called when Layer 1 distress triggers")

    monkeypatch.setattr(session_route, "synthesize_speech_base64", fake_tts)
    monkeypatch.setattr(session_route, "generate_margaret_turn", fail_if_llm_called)

    client = TestClient(app)
    sid = client.post("/api/session/start").json()["session_id"]

    res = client.post("/api/session/turn", data={"session_id": sid, "text": "I feel overwhelmed"})
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "support_pause"
    assert body["distress_triggered"] is True
    assert body["distress_source"] == "deterministic"
    assert body["voice_profile"] == "facilitator"
    assert body["audio_base64"] == "fake-audio:facilitator"
    assert body["spoken_reply"] == FACILITATOR_PAUSE_MESSAGE
    assert body["trust_score"] == 40
    assert body["trust_delta"] == 0

    resumed = client.post("/api/session/resume", json={"session_id": sid})
    assert resumed.status_code == 200
    assert resumed.json()["mode"] == "in_character"


def test_routes_layer2_llm_distress_and_end_session_purges(monkeypatch):
    from app.routes import session as session_route

    async def fake_tts(text, profile_key="margaret_guarded", max_retries=2):
        return f"fake-audio:{profile_key}"

    async def fake_llm_distress(state, text):
        return (
            LLMTurnOutput(
                student_distress_detected=True,
                distress_reason="Implicit emotional overwhelm",
                student_tone="neutral",
                trust_delta=-10,
                margaret_mood="guarded",
                spoken_reply="Should never be returned",
            ),
            "openai/gpt-oss-120b",
        )

    async def fake_evaluator(state):
        dim = FeedbackDimension(
            rating="Strong",
            what_worked="Kept a calm and supportive tone.",
            next_step="Continue offering small choices.",
            evidence_quote="I don't know if I can handle seeing her like this.",
        )
        return (
            SessionFeedback(
                overall_summary="Thoughtful effort with clear respect for Margaret.",
                communication=dim,
                consent=dim,
                dignity=dim,
            ),
            "openai/gpt-oss-120b",
        )

    monkeypatch.setattr(session_route, "synthesize_speech_base64", fake_tts)
    monkeypatch.setattr(session_route, "generate_margaret_turn", fake_llm_distress)
    monkeypatch.setattr(session_route, "evaluate_session", fake_evaluator)

    client = TestClient(app)
    sid = client.post("/api/session/start").json()["session_id"]

    res = client.post(
        "/api/session/turn",
        data={"session_id": sid, "text": "I don't know if I can handle seeing her like this."},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "support_pause"
    assert body["distress_triggered"] is True
    assert body["distress_source"] == "llm"
    assert body["voice_profile"] == "facilitator"
    assert body["spoken_reply"] == FACILITATOR_PAUSE_MESSAGE
    assert body["trust_score"] == 40

    end_res = client.post("/api/session/end", json={"session_id": sid})
    assert end_res.status_code == 200
    end_body = end_res.json()
    assert end_body["mode"] == "ended"
    assert end_body["session_purged"] is True
    assert end_body["feedback"]["communication"]["rating"] == "Strong"
    assert sid not in SESSION_STORE

    # Subsequent lookup must return 404 after purge.
    assert client.post("/api/session/end", json={"session_id": sid}).status_code == 404


def test_end_session_without_student_turns_skips_llm(monkeypatch):
    from app.routes import session as session_route

    async def fake_tts(text, profile_key="margaret_guarded", max_retries=2):
        return None

    async def fail_if_called(state):
        raise AssertionError("Evaluator LLM should not run when there are no student turns")

    monkeypatch.setattr(session_route, "synthesize_speech_base64", fake_tts)
    monkeypatch.setattr(session_route, "evaluate_session", fail_if_called)

    client = TestClient(app)
    sid = client.post("/api/session/start").json()["session_id"]
    end_res = client.post("/api/session/end", json={"session_id": sid})
    assert end_res.status_code == 200
    assert end_res.json()["session_purged"] is True
    assert sid not in SESSION_STORE
