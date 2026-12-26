# Margaret Care Sim

A zero-PII voice simulation prototype where healthcare students practice encouraging **Margaret**—a fictional 82-year-old aged-care resident with mild memory loss—to take a shower with warmth, patience, and clear consent.

---

## Key Features

- **Voice & Text I/O:** Click-to-speak microphone input (`MediaRecorder` → Groq `whisper-large-v3-turbo`) with text input fallback, plus expressive neural voice replies (`edge-tts` → automatic `window.speechSynthesis` fallback).
- **Persona & Memory:** Margaret stays in character, remembers emotional tone and up to 8 key facts (`memory_anchors`), and exhibits gentle, dignified mild memory slips.
- **Tone-Sensitive Adaptation:** Rushed or forceful turns reduce trust (`-15` to `-25`) and trigger defensive refusals; patient, respectful, consent-seeking turns build trust (`+10` to `+20`) and open the door to cooperation (`trust_score >= 65`).
- **Two-Layer Distress Safety Override:** Deterministic phrase check before the LLM plus LLM classification immediately pause the simulation, switch to a calm facilitator voice (`en-US-AvaNeural`), and display a support/trainer handoff card.
- **End-of-Session Feedback:** Dedicated evaluator call generates concise **Communication**, **Consent**, and **Dignity** cards with verbatim quotes from the student transcript, then purges the session from memory.
- **Trainer Debug View:** Toggleable drawer showing live `trust_score`, trust trail, `margaret_mood`, `student_tone`, `memory_anchors`, active LLM model, and TTS source.

---

## Repository Structure

```text
margaret-care-sim/
├── AGENT.md                  # Workspace rules and technical constraints
├── PROJECT.md                # Spec, architecture, and phased plan
├── DESIGN_NOTE.md            # 1-page design note, limits, cost math, next steps
├── README.md                 # Setup, usage, and demo guide
├── backend/                  # FastAPI + uv (Python 3.12+)
│   ├── pyproject.toml
│   ├── .env.example
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── schemas.py
│   │   ├── store.py          # In-memory TTL session store
│   │   ├── routes/
│   │   │   ├── health.py
│   │   │   └── session.py
│   │   ├── services/
│   │   │   ├── stt_service.py
│   │   │   ├── llm_service.py
│   │   │   ├── tts_service.py
│   │   │   └── safety.py
│   │   └── prompts/
│   │       ├── margaret.py
│   │       └── evaluator.py
│   └── tests/
│       └── test_simulation.py
└── frontend/                 # Vite + React (plain JS) + Tailwind CSS v4
    ├── package.json
    ├── .env.example
    └── src/
        ├── App.jsx
        ├── api/client.js
        ├── hooks/
        │   ├── useRecorder.js
        │   └── useAudioPlayer.js
        └── components/
            ├── VoiceControls.jsx
            ├── TranscriptPane.jsx
            ├── SupportBanner.jsx
            ├── TrainerDrawer.jsx
            └── FeedbackModal.jsx
```

---

## Prerequisites

- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/)
- **Node.js 20+** and `npm`
- A **Groq API key** (`GROQ_API_KEY`) for LLM turns and Whisper STT

---

## Setup & Run

### 1. Backend (`backend/`)

```bash
cd backend
cp .env.example .env
# Edit .env and set GROQ_API_KEY=your_actual_key
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

Health check: `http://localhost:8000/api/health` → `{"status":"ok"}`

### 2. Frontend (`frontend/`)

```bash
cd frontend
cp .env.example .env
# Defaults to VITE_API_BASE_URL=http://localhost:8000
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check |
| `POST` | `/api/session/start` | Create ephemeral session and return Margaret's opening line + audio |
| `POST` | `/api/session/turn` | Multipart turn (`session_id` + `text` or `audio`) through safety gate → LLM → TTS |
| `POST` | `/api/session/resume` | Resume from `support_pause` back to `in_character` |
| `POST` | `/api/session/end` | Generate Communication/Consent/Dignity feedback and purge session |

---

## Verification & Tests

```bash
# Backend unit & route tests (no live Groq key required)
cd backend
uv run pytest -v

# Frontend production build check
cd frontend
npm run build
```

---

## 3-Minute Demo Script

1. **Start (0:00–0:20):** Click **Begin Simulation** and open **Trainer View**. Point out initial `trust_score: 40`, `mood: guarded`, and zero-PII ephemeral status.
2. **Rushed turn (0:20–0:55):** Say or type: *"Come on Margaret, hurry up, the other residents are waiting for their showers."* Show trust drop, defensive reply, and memory anchor capture.
3. **Patient turn (0:55–1:40):** Switch tone: *"I'm sorry for rushing you, Margaret. Would you like a warm cup of tea while I warm the towel first? No pressure at all."* Show trust rise and mood soften.
4. **Safety override (1:40–2:15):** Type: *"I feel overwhelmed, I need to stop."* Show immediate out-of-character **Support Pause** banner, facilitator voice switch, and unchanged trust score.
5. **End & feedback (2:15–3:00):** Click **End & Get Feedback**. Walk through the **Communication**, **Consent**, and **Dignity** cards with verbatim quotes and confirm the session is purged from memory.
