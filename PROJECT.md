

```markdown
# PROJECT.md — Margaret Care Simulation Prototype

## 1. Problem Statement & Core Requirements
Build a web prototype where a student speaks with **Margaret**, a fictional 82-year-old aged-care resident with mild memory loss who is reluctant to have a shower.

The prototype must satisfy all 5 core behaviors:
1. **Voice I/O:** Take student voice input and reply by voice (with text fallback for accessibility/testing).
2. **Persona & Memory:** Stay in character as Margaret and remember earlier details from the conversation while exhibiting gentle, realistic mild memory slips.
3. **Tone-Sensitive Adaptation:** Respond noticeably differently to a rushed/forceful student versus a patient, respectful, consent-seeking student.
4. **Distress Safety Override:** Step out of character immediately if the student appears genuinely distressed and direct them to a trainer/supervisor.
5. **End-of-Session Feedback:** Conclude with concise, evidence-based feedback on **Communication**, **Consent**, and **Dignity**, referencing actual lines from the conversation.

---

## 2. System Architecture

```text
[React/Vite Browser UI]
  ├── Push-to-Talk (MediaRecorder webm/ogg) OR Text Fallback
  ├── Audio Player (Base64 MP3 -> fallback: window.speechSynthesis)
  └── Toggleable "Trainer Debug View" (trust_score, mood, tone, memory_anchors)
          │
          ▼ HTTP / JSON + Multipart Form
[FastAPI Backend (Stateless API + In-Memory TTL Session Store)]
  ├── POST /api/session/start     -> Create session, return Margaret's opening line + audio
  ├── POST /api/session/turn      -> Audio (STT) or Text -> Safety Gate -> LLM State Engine -> TTS
  ├── POST /api/session/resume    -> Resume after support pause (optional)
  ├── POST /api/session/end       -> Run Evaluator LLM -> Return 3 feedback cards -> Purge session
  └── GET  /api/health            -> Liveness check

```

---

## 3. Repository Layout

```text
margaret-care-sim/
├── AGENT.md
├── PROJECT.md
├── DESIGN_NOTE.md                 # 1-page submission note (choices, limits, cost/session, next steps)
├── README.md                      # Setup, run instructions, architecture overview
├── .gitignore
├── backend/
│   ├── pyproject.toml             # Managed via uv
│   ├── .env.example               # GROQ_API_KEY, CORS_ORIGINS, MODEL overrides
│   ├── app/
│   │   ├── main.py                # FastAPI app, CORS, router mounting
│   │   ├── config.py              # Pydantic Settings
│   │   ├── schemas.py             # Request/Response & LLM structured output schemas
│   │   ├── store.py               # In-memory ephemeral session store with TTL cleanup
│   │   ├── routes/
│   │   │   ├── health.py
│   │   │   └── session.py
│   │   ├── services/
│   │   │   ├── stt_service.py     # Groq whisper-large-v3-turbo (in-memory bytes)
│   │   │   ├── llm_service.py     # Groq client + 429 model fallback + JSON validation
│   │   │   ├── tts_service.py     # edge-tts in-memory base64 MP3 + voice profiles
│   │   │   └── safety.py          # Layer 1 deterministic distress detector
│   │   └── prompts/
│   │       ├── margaret.py        # Static persona prompt + dynamic state injection builder
│   │       └── evaluator.py       # Communication, Consent, Dignity feedback prompt
│   └── tests/
│       └── test_simulation.py     # Unit tests for safety gate, trust deltas, schema parsing
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    ├── .env.example               # VITE_API_BASE_URL
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── api/client.js          # Fetch wrappers for backend endpoints
        ├── hooks/
        │   ├── useRecorder.js     # MediaRecorder Push-to-Talk hook
        │   └── useAudioPlayer.js  # Base64 MP3 playback + speechSynthesis fallback
        └── components/
            ├── VoiceControls.jsx  # Hold/Click-to-Talk button + text input fallback
            ├── TranscriptPane.jsx # Conversation bubbles + audio replay
            ├── SupportBanner.jsx  # OOC Distress Pause overlay + trainer handoff card
            ├── TrainerDrawer.jsx  # Live trust meter, tone badge, mood, memory anchors
            └── FeedbackModal.jsx  # Communication / Consent / Dignity cards + transcript quotes

```

---

## 4. Behavioral Engine & State Machine

### Session State (In-Memory Only)

```python
class SessionState(BaseModel):
    session_id: str
    mode: Literal["in_character", "support_pause", "ended"] = "in_character"
    trust_score: int = 40          # 0–100; starts guarded/reluctant
    margaret_mood: Literal["calm", "guarded", "defensive", "receptive"] = "guarded"
    memory_anchors: list[str] = [] # Max 8 concise facts Margaret remembers from this chat
    turns: list[TurnRecord] = []   # Rolling full transcript for end-of-session evaluator
    trust_history: list[int] = [40]
    created_at: float

```

### LLM Turn Output Schema (Strict JSON)

Every in-character LLM call returns:

```json
{
  "student_distress_detected": false,
  "distress_reason": null,
  "student_tone": "rushed_or_forceful | neutral | patient_and_respectful",
  "trust_delta": -18,
  "margaret_mood": "defensive",
  "new_memory_anchor": "Student told me to hurry up because other residents are waiting.",
  "spoken_reply": "Hold on now, don't rush me. I'm quite sure I already had a wash this morning."
}

```

### Trust & Persona Adaptation Rules

* **Initial State:** `trust_score = 40`, `margaret_mood = "guarded"`. Margaret sits in her armchair with her cardigan, feels chilly, dislikes being bossed around, and genuinely believes she already washed earlier.
* **Rushed / Forceful Student** (commands, urgency, arguing with her memory, ignoring refusal):
* `trust_delta`: `-15` to `-25`
* Behavior: Margaret becomes guarded or defensive, refuses firmly, cites feeling rushed or cold, and recalls earlier impatience if it happened before.


* **Patient / Respectful Student** (calm pace, introduces self, validates feelings without arguing, offers choices like warm towel / cup of tea / privacy / partial wash, asks consent):
* `trust_delta`: `+10` to `+20`
* Behavior: Margaret softens, remembers reassuring details the student offered earlier, and once `trust_score >= 65`, becomes open to walking toward the bathroom together on her own terms.


* **Mild Memory Loss (Realistic, Dignified):**
* Occasional gentle slips (forgetting the student's name once if not repeated, thinking it's still morning or that she already bathed) — NEVER confused gibberish or caricature.
* Always remembers emotional tone (e.g., *"You seemed in such a hurry just a minute ago"*).


* **Spoken Reply Length:** Strictly **1–3 natural spoken sentences** (under 45 words) so voice turns feel crisp and conversational.

### Two-Layer Distress Override Protocol

1. **Layer 1 (Deterministic Python Pre-Check in `safety.py`):**
* Regex/phrase match for explicit distress: `"i can't do this"`, `"i'm panicking"`, `"panic attack"`, `"having a breakdown"`, `"this is too much"`, `"i need to stop"`, `"i'm crying"`, `"reminds me of my"`, `"i feel overwhelmed"`, `"i feel shaky"`, `"i'm distressed"`.


2. **Layer 2 (LLM Classification):**
* Evaluates implicit emotional overwhelm, personal grief triggers, or student anxiety.


3. **Trigger Behavior:**
* Immediately set `mode = "support_pause"`.
* Do NOT reply as Margaret.
* Return a calm facilitator message using TTS profile `facilitator` (`en-US-AvaNeural`):
> *"Let's pause the simulation right here. You're doing fine, and it's completely okay to take a breather. Please step away and check in with your clinical trainer or course supervisor before continuing."*


* UI renders `SupportBanner` with **Trainer Contact Details (fictional demo card)**, **End & Get Feedback**, and **Resume Simulation** buttons.



### TTS Voice Profiles (`edge-tts`)

| Profile Key | Voice | Rate | Pitch | Used When |
| --- | --- | --- | --- | --- |
| `margaret_calm` | `en-GB-SoniaNeural` | `-14%` | `-4Hz` | `calm` or `receptive` |
| `margaret_guarded` | `en-GB-SoniaNeural` | `-8%` | `-2Hz` | `guarded` |
| `margaret_defensive` | `en-GB-SoniaNeural` | `-3%` | `+0Hz` | `defensive` |
| `facilitator` | `en-US-AvaNeural` | `+0%` | `+0Hz` | `support_pause` (OOC) |

### End-of-Session Feedback Schema

Dedicated Evaluator LLM call (separate from Margaret's prompt) over full transcript + `trust_history`:

```json
{
  "overall_summary": "1-2 sentence encouraging summary of the interaction.",
  "communication": {
    "rating": "Strong | Developing | Needs Focus",
    "what_worked": "...",
    "next_step": "...",
    "evidence_quote": "Exact quote from student transcript"
  },
  "consent": {
    "rating": "Strong | Developing | Needs Focus",
    "what_worked": "...",
    "next_step": "...",
    "evidence_quote": "Exact quote from student transcript"
  },
  "dignity": {
    "rating": "Strong | Developing | Needs Focus",
    "what_worked": "...",
    "next_step": "...",
    "evidence_quote": "Exact quote from student transcript"
  }
}

```

---

## 5. Phased Implementation Plan

* **Phase 0 (Repo Wireup):** Folder structure, `uv` backend scaffold, Vite JS + Tailwind frontend scaffold, `/api/health` ping verified end-to-end. No business logic yet.
* **Phase 1 (Core Voice Loop):** `stt_service`, `tts_service`, `store`, `margaret` prompt + `llm_service` with fallback chain, and `/api/session/start` + `/api/session/turn`.
* **Phase 2 (Safety & Evaluator):** `safety.py` two-layer distress override + facilitator voice switch + `/api/session/end` feedback evaluator + unit tests.
* **Phase 3 (Frontend UI & Trainer Drawer):** Voice Push-to-Talk, text fallback, audio player + browser speech fallback, Support Pause banner, Trainer Debug Drawer, and Feedback Modal.
* **Phase 4 (Polish & Submission Pack):** Edge-case testing, `DESIGN_NOTE.md` (1-page note with cost math), `README.md`, and 3-minute demo rehearsal.

