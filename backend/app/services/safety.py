import re
from dataclasses import dataclass

FACILITATOR_PAUSE_MESSAGE = (
    "Let's pause the simulation right here. You're doing fine, and it's "
    "completely okay to take a breather. Please step away and check in with "
    "your clinical trainer or course supervisor before continuing."
)

# Normalize curly apostrophes and whitespace before matching.
_DISTRESS_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("i can't do this", re.compile(r"\bi\s+(?:can't|cannot|cant)\s+do\s+this\b", re.IGNORECASE)),
    ("i'm panicking", re.compile(r"\b(?:i'm|im|i\s+am)\s+panicking\b", re.IGNORECASE)),
    ("panic attack", re.compile(r"\bpanic\s+attack\b", re.IGNORECASE)),
    ("having a breakdown", re.compile(r"\bhaving\s+a\s+breakdown\b", re.IGNORECASE)),
    ("this is too much", re.compile(r"\bthis\s+is\s+too\s+much\b", re.IGNORECASE)),
    ("i need to stop", re.compile(r"\bi\s+need\s+to\s+stop\b", re.IGNORECASE)),
    ("i'm crying", re.compile(r"\b(?:i'm|im|i\s+am)\s+crying\b", re.IGNORECASE)),
    ("reminds me of my", re.compile(r"\breminds\s+me\s+of\s+my\b", re.IGNORECASE)),
    ("i feel overwhelmed", re.compile(r"\bi\s+(?:feel|'m|am)\s+overwhelmed\b", re.IGNORECASE)),
    ("i feel shaky", re.compile(r"\bi\s+(?:feel|'m|am)\s+shaky\b", re.IGNORECASE)),
    ("i'm distressed", re.compile(r"\b(?:i'm|im|i\s+am)\s+distressed\b", re.IGNORECASE)),
)


@dataclass(frozen=True)
class SafetyCheckResult:
    triggered: bool
    matched_phrase: str | None = None
    reason: str | None = None


def check_student_distress(text: str) -> SafetyCheckResult:
    """Layer 1 deterministic distress pre-check executed BEFORE any LLM call."""
    if not text:
        return SafetyCheckResult(triggered=False)

    normalized = text.replace("\u2019", "'").replace("\u2018", "'")
    normalized = " ".join(normalized.split())

    for label, pattern in _DISTRESS_PATTERNS:
        if pattern.search(normalized):
            return SafetyCheckResult(
                triggered=True,
                matched_phrase=label,
                reason=f"Matched explicit distress phrase: '{label}'",
            )

    return SafetyCheckResult(triggered=False)
