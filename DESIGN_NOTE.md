# DESIGN_NOTE.md — Margaret Care Sim

A 1-page architecture and design note for the **Margaret Care Sim** voice simulation prototype (healthcare students practicing encouraging a fictional 82-year-old resident with mild memory loss to take a shower).

---

## 1. Key Design Choices

- **Zero-PII Ephemeral State:** All sessions live strictly in an in-memory Python dictionary (`SESSION_STORE`) with a 30-minute TTL and explicit delete-on-end. Audio uploads and TTS MP3 streams stay entirely in RAM (`io.BytesIO` / `bytearray`)—nothing is ever written to disk or a database.
- **Prompt Caching & Bounded Context:** The static persona prompt (`MARGARET_SYSTEM_PROMPT`) is always Message `0` so Groq prefix caching can activate. Only the last 10 turns plus up to 8 deduplicated `memory_anchors` are sent on each turn, keeping latency and token growth flat.
- **Rate-Limit & Model Resilience:** Structured JSON turns and end-of-session evaluations run through an automatic fallback chain on HTTP `429`, timeouts, `5xx`, or malformed JSON: `openai/gpt-oss-120b` → `openai/gpt-oss-20b` → `qwen/qwen3.8-27b`. Output caps are enforced (`max_tokens=400` per turn, `max_tokens=700` for feedback).
- **Two-Layer Student Distress Override:**
  1. *Layer 1 (Deterministic Python pre-check)* catches explicit distress phrases before any LLM call runs.
  2. *Layer 2 (LLM classification)* detects implicit overwhelm, grief triggers, or anxiety.
  Either layer immediately sets `mode = "support_pause"`, leaves Margaret's state untouched, switches TTS to the `facilitator` voice (`en-US-AvaNeural`), and shows trainer handoff options.
- **Graceful Audio Fallback:** Each TTS call creates a fresh `edge_tts.Communicate(...)` instance (pinned to `edge-tts>=7.4.2`) with 2 retries. If synthesis still fails, the API returns HTTP `200` with `audio_base64: null`, and the frontend transparently falls back to `window.speechSynthesis`.
- **Separate Evaluator Pass:** End-of-session feedback runs a dedicated Evaluator LLM prompt over the full transcript and `trust_history`, returning concise **Communication**, **Consent**, and **Dignity** cards grounded in verbatim student quotes.

## 2. Known Limits & Trade-Offs

- **Single-process session store:** In-memory storage is ideal for a zero-PII prototype but does not share state across multiple workers or survive server restarts.
- **Uncontracted TTS endpoint:** `edge-tts` works well for demos at \$0 cost, but it is not backed by an enterprise SLA.
- **No speaker diarization / English-only STT:** Transcription uses `whisper-large-v3-turbo` with `language="en"` and assumes a single student microphone.
- **Demo trainer contact card:** Escalation details in `SupportBanner` are fictional placeholders.
- **Heuristic trust scoring:** Trust deltas (`-25` to `+20`) are LLM-estimated and clamped server-side; they aid behavioral responsiveness and trainer visibility rather than formal clinical grading.

## 3. Estimated Cost per Session (Indicative)

Assumptions for a typical **8-turn voice session** (~10 sec audio per student turn, ~80 sec total) plus **1 evaluator call**:

| Component | Usage / Session | Indicative Rate | Est. Cost / Session |
| --- | --- | --- | --- |
| STT (`whisper-large-v3-turbo`) | ~80 sec (0.022 hr) | ~\$0.04 / hour | ~\$0.0009 |
| Turn LLM (`openai/gpt-oss-120b` + prompt caching) | ~8 × (~1,100 in / ~120 out) | ~\$0.15 / 1M in, ~\$0.60 / 1M out | ~\$0.0019 |
| Evaluator LLM (1 call) | ~1,400 in / ~350 out | ~\$0.15 / 1M in, ~\$0.60 / 1M out | ~\$0.0004 |
| TTS (`edge-tts`) | ~9 spoken replies | \$0 (prototype) | \$0.0000 |
| **Total (prototype)** | **1 full session** | — | **~\$0.003 – \$0.005** |

*Even running 1,000 student sessions costs roughly \$3–\$5 (before migrating TTS to a commercial provider with SLA).*

## 4. Next Steps for Production

1. **Multi-worker ephemeral state:** Move `SESSION_STORE` to an encrypted, zero-logging Redis instance with strict TTL expiry.
2. **Commercial TTS with SLA:** Replace or backstop `edge-tts` with an official neural TTS API (e.g., Azure Speech, Google Cloud TTS, or ElevenLabs).
3. **Real trainer escalation:** Wire `support_pause` events to an institution-approved notification channel (SMS/Teams/email) without exposing raw transcripts unless consented.
4. **Clinician-calibrated evaluation:** Validate trust-score rules and Communication/Consent/Dignity rubrics with aged-care educators and add multilingual support.
5. **Accessibility & browser matrix:** Add keyboard push-to-talk shortcuts, captions toggle, and automated Playwright checks across Chrome, Safari, and Edge.
