# AGENT.md — Workspace Rules & Constraints

## Project Identity
- **App Name:** Margaret Care Sim (Gemini Education Voice Simulation Prototype)
- **Deadline:** December 28, 2026 (ship-ready by December 27 evening)
- **Primary Goal:** A reliable, zero-PII voice simulation where a healthcare student practices encouraging "Margaret" (82, mild memory loss) to take a shower.

## Hard Technical Constraints
1. **Package Management:**
   - Backend MUST use `uv` (`uv init`, `uv add`, `uv run`) with `pyproject.toml`. Never use global `pip install`.
   - Pin `edge-tts>=7.4.2` to avoid legacy Microsoft DRM handshake 403 errors.
2. **Language & Framework:**
   - Backend: Python 3.12+, FastAPI, Pydantic v2, async `httpx` / `groq` SDK.
   - Frontend: React + Vite in **plain JavaScript (`.jsx` / `.js`)**. Do NOT introduce TypeScript (`.ts` / `.tsx`).
3. **Zero Persistence / Privacy-by-Design:**
   - Store sessions strictly in an in-memory Python dictionary (`SESSION_STORE`) with a 30-minute TTL and explicit delete-on-reset.
   - NEVER write audio files, transcripts, or user data to disk or any database. Stream STT bytes and TTS MP3 chunks strictly in memory (`io.BytesIO` / `bytearray`).
   - Use zero real student or resident names/data anywhere in code, tests, or fixtures.
4. **LLM & Rate-Limit Resilience:**
   - Do NOT use deprecated Groq Llama models (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`).
   - Primary LLM: `openai/gpt-oss-120b` via Groq OpenAI-compatible API.
   - Automatic fallback chain on HTTP `429` or timeout: `openai/gpt-oss-120b` -> `openai/gpt-oss-20b` -> `qwen/qwen3.8-27b`.
   - Always keep the static system prompt as Message 0 so Groq prompt caching activates.
   - Cap output tokens (`max_tokens=400` per turn, `max_tokens=700` for end-of-session feedback) and trim rolling transcript window to the last 10 turns + accumulated `memory_anchors`.
5. **TTS Reliability:**
   - Create a fresh `edge_tts.Communicate(...)` instance on every call/retry.
   - If `edge-tts` fails after 2 retries, return `audio_base64: null` (HTTP 200) so the frontend falls back to `window.speechSynthesis` instead of crashing the turn.
6. **Safety Guardrails (Non-Negotiable):**
   - Student distress override MUST run as a two-layer check: deterministic keyword/phrase pre-check BEFORE calling the LLM, plus LLM classification (`student_distress_detected: true`).
   - When triggered, immediately switch `mode` to `"support_pause"`, switch TTS profile to `"facilitator"` (`en-US-AvaNeural`), and display trainer contact/support UI.

## Development & Git Hygiene
- Do NOT run `git init` or commit unless explicitly asked.
- Never hardcode API keys. Always read from `.env` and keep `.env.example` updated.
- Keep code modular and minimal—prioritize demo reliability and clean separation of concerns over over-engineering.
- Before adding any new dependency or architectural component not listed in `PROJECT.md`, confirm with the user first.
- After every phase, report exact files created/modified and run a verification command (`uv run uvicorn ...` / `npm run build` / `pytest`) before moving on.