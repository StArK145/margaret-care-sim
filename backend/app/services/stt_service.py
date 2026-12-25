import io

from groq import AsyncGroq

from app.config import settings


async def transcribe_audio(
    audio_bytes: bytes,
    filename: str = "audio.webm",
    content_type: str = "audio/webm",
) -> str:
    """Transcribe in-memory audio bytes via Groq Whisper without touching disk."""
    if not settings.groq_api_key:
        raise ValueError("GROQ_API_KEY is not configured.")
    if not audio_bytes:
        raise ValueError("Empty audio upload.")

    client = AsyncGroq(
        api_key=settings.groq_api_key,
        timeout=settings.llm_timeout_seconds,
    )

    buffer = io.BytesIO(audio_bytes)
    buffer.name = filename or "audio.webm"

    result = await client.audio.transcriptions.create(
        file=(buffer.name, buffer, content_type or "audio/webm"),
        model=settings.stt_model,
        language="en",
        response_format="json",
        temperature=0.0,
    )
    text = getattr(result, "text", "") or ""
    return text.strip()
