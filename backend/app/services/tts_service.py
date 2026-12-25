import base64
import logging

import edge_tts

logger = logging.getLogger(__name__)

VOICE_PROFILES: dict[str, dict[str, str]] = {
    "margaret_calm": {
        "voice": "en-GB-SoniaNeural",
        "rate": "-14%",
        "pitch": "-4Hz",
    },
    "margaret_guarded": {
        "voice": "en-GB-SoniaNeural",
        "rate": "-8%",
        "pitch": "-2Hz",
    },
    "margaret_defensive": {
        "voice": "en-GB-SoniaNeural",
        "rate": "-3%",
        "pitch": "+0Hz",
    },
    "facilitator": {
        "voice": "en-US-AvaNeural",
        "rate": "+0%",
        "pitch": "+0Hz",
    },
}


def select_voice_profile(mode: str, margaret_mood: str) -> str:
    if mode == "support_pause":
        return "facilitator"
    if margaret_mood in ("calm", "receptive"):
        return "margaret_calm"
    if margaret_mood == "defensive":
        return "margaret_defensive"
    return "margaret_guarded"


async def synthesize_speech_base64(
    text: str,
    profile_key: str = "margaret_guarded",
    max_retries: int = 2,
) -> str | None:
    """Synthesize MP3 speech strictly in memory and return Base64, or None on failure."""
    cleaned = text.strip()
    if not cleaned:
        return None

    profile = VOICE_PROFILES.get(profile_key, VOICE_PROFILES["margaret_guarded"])
    attempts = max_retries + 1

    for attempt in range(1, attempts + 1):
        try:
            # Always create a fresh Communicate instance on every call/retry.
            communicate = edge_tts.Communicate(
                text=cleaned,
                voice=profile["voice"],
                rate=profile["rate"],
                pitch=profile["pitch"],
            )
            audio_buffer = bytearray()
            async for chunk in communicate.stream():
                if chunk.get("type") == "audio":
                    audio_buffer.extend(chunk["data"])

            if not audio_buffer:
                raise RuntimeError("edge-tts returned empty audio stream.")

            return base64.b64encode(bytes(audio_buffer)).decode("ascii")
        except Exception as exc:
            logger.warning(
                "edge-tts synthesis attempt %d/%d failed for profile %s: %s",
                attempt,
                attempts,
                profile_key,
                exc,
            )

    return None
