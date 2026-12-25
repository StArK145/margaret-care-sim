import json
import logging
import re

import httpx
from groq import APIStatusError, APITimeoutError, AsyncGroq, RateLimitError
from pydantic import ValidationError

from app.config import settings
from app.prompts.evaluator import build_evaluator_messages
from app.prompts.margaret import build_turn_messages
from app.schemas import LLMTurnOutput, SessionFeedback, SessionState

logger = logging.getLogger(__name__)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def _extract_json_object(raw_text: str) -> dict:
    """Parse a JSON object from raw model output, tolerating code fences."""
    cleaned = _CODE_FENCE_RE.sub("", raw_text.strip())
    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        data = json.loads(cleaned[start : end + 1])
        if isinstance(data, dict):
            return data

    raise ValueError("LLM response did not contain a valid JSON object.")


def _is_retryable_error(exc: Exception) -> bool:
    if isinstance(exc, (RateLimitError, APITimeoutError, httpx.TimeoutException)):
        return True
    if isinstance(exc, APIStatusError) and (exc.status_code == 429 or exc.status_code >= 500):
        return True
    return False


async def generate_margaret_turn(
    state: SessionState,
    student_text: str,
) -> tuple[LLMTurnOutput, str]:
    """Run Margaret's turn through the configured Groq model fallback chain."""
    messages = build_turn_messages(state, student_text)
    return await _run_json_fallback_chain(
        messages=messages,
        max_tokens=settings.max_turn_tokens,
        temperature=0.6,
        schema_cls=LLMTurnOutput,
    )


async def _run_json_fallback_chain(
    messages: list[dict[str, str]],
    max_tokens: int,
    temperature: float,
    schema_cls,
):
    if not settings.groq_api_key:
        raise ValueError("GROQ_API_KEY is not configured.")

    client = AsyncGroq(
        api_key=settings.groq_api_key,
        timeout=settings.llm_timeout_seconds,
    )

    last_error: Exception | None = None
    for model in settings.llm_model_chain:
        try:
            completion = await client.chat.completions.create(
                model=model,
                messages=messages,
                response_format={"type": "json_object"},
                temperature=temperature,
                max_tokens=max_tokens,
            )
            content = completion.choices[0].message.content or ""
            payload = _extract_json_object(content)
            parsed = schema_cls.model_validate(payload)
            return parsed, model
        except (ValidationError, ValueError, json.JSONDecodeError) as exc:
            logger.warning("Model %s returned invalid JSON/schema: %s", model, exc)
            last_error = exc
            continue
        except Exception as exc:
            if _is_retryable_error(exc):
                logger.warning("Model %s failed (%s); falling back.", model, exc)
                last_error = exc
                continue
            raise

    raise RuntimeError(f"All LLM models in fallback chain failed: {last_error}")


async def evaluate_session(state: SessionState) -> tuple[SessionFeedback, str]:
    """Run the dedicated end-of-session evaluator LLM call."""
    messages = build_evaluator_messages(state)
    return await _run_json_fallback_chain(
        messages=messages,
        max_tokens=settings.max_eval_tokens,
        temperature=0.3,
        schema_cls=SessionFeedback,
    )
