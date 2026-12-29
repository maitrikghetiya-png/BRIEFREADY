"""Deterministic Proof Lock verification engine for BriefReady.

Core rule: NO QUOTE, NO CONFIRMED.
- AI-supplied `status`, `proposed_status`, and `quote_verified` are NEVER trusted.
- Every quote must be a case-insensitive verbatim substring of its designated source
  respecting alphanumeric word boundaries (no fuzzy or mid-word matching).
- Repeated occurrences are inspected; if any valid occurrence carries preceding
  negation context in the same clause, the requirement is downgraded to UNCLEAR.
- Original client messages and follow-up replies are strictly separated; cross-source
  quotes are rejected.
- User-added requirements are never attributed to the client.
- Concrete calendar dates are validated via `datetime.date`.
- Specificity checks inspect quote content directly in addition to category/name.
"""

from __future__ import annotations

import datetime
import re

from app.schemas import (
    EvidenceSource,
    ProofLockResult,
    ReplyResolutionItem,
    RequirementItem,
    RequirementStatus,
    UntrustedCandidateRequirement,
    UntrustedReplyCandidate,
)
from app.services.text_normalization import (
    find_all_verbatim_matches,
    has_preceding_negation,
    has_word_boundaries,
    is_blank,
)

# Minimum informative characters required before a quote can be treated as specific.
_MIN_SPECIFIC_CHARS = 8

_MONTH_MAP: dict[str, int] = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

# Hedging / vagueness / negation patterns inside the matched quote itself.
_VAGUENESS_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("hedged_uncertainty", re.compile(r"\b(not sure|unsure|don'?t know|undecided|uncertain|tbd|to be decided|to be confirmed)\b", re.IGNORECASE)),
    ("still_deciding", re.compile(r"\b(still figuring|figuring out|working on it|we'?ll see|yet to decide)\b", re.IGNORECASE)),
    ("tentative_language", re.compile(r"\b(maybe|might|possibly|probably|perhaps|ideally|hopefully|if possible|kind of|sort of)\b", re.IGNORECASE)),
    ("vague_timeline", re.compile(r"\b(soon|quickly|pretty quickly|asap|next month|next week|sometime|eventually|roughly|around|end of (?:the )?(?:year|month|quarter)|later this year|q[1-4])\b", re.IGNORECASE)),
    ("vague_budget", re.compile(r"\b(reasonable|affordable|cheap|inexpensive|low budget|small budget|flexible budget|open budget|modest|within reason)\b", re.IGNORECASE)),
    ("vague_qualifier", re.compile(r"\b(modern|nice|cool|clean|simple|good|better|awesome|etc\.?)\b", re.IGNORECASE)),
    ("deferred_decision", re.compile(r"\b(later|open to|depending|depends|something like)\b", re.IGNORECASE)),
    ("quote_contains_negation", re.compile(r"\b(do not|don't|does not|didn't|cannot|can't|won't|not using|no longer|never|exclude|excluding)\b", re.IGNORECASE)),
)

# Date candidate extractors — validated against real calendar dates.
_MONTH_DAY_RE = re.compile(
    r"\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
    r"aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
    r"\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b",
    re.IGNORECASE,
)
_DAY_MONTH_RE = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
    r"aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
    r"\.?(?:,?\s+(\d{4}))?\b",
    re.IGNORECASE,
)
_ISO_DATE_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
_SLASH_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b")
_DURATION_RE = re.compile(
    r"\b(?:(?:within|in)\s+(\d+)\s+(day|days|week|weeks|month|months)|(\d+)\s+(?:business\s+)?(day|days|week|weeks))\b",
    re.IGNORECASE,
)

_EXACT_BUDGET_RE = re.compile(
    r"(?:[$€£₹]\s*\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:usd|eur|gbp|inr|cad|aud)\b)",
    re.IGNORECASE,
)

_DEADLINE_HINT_RE = re.compile(r"\b(deadline|timeline|launch|go[- ]?live|due|schedule|delivery|deliver|rollout|live by)\b", re.IGNORECASE)
_BUDGET_HINT_RE = re.compile(r"\b(budget|price|pricing|cost|costs|fee|fees|cap|capped|spend|quote|rate)\b", re.IGNORECASE)

_TRIVIAL_RESPONSES = frozenset({"yes", "no", "ok", "okay", "sure", "yep", "nope", "fine", "thanks", "thank you"})


def _is_valid_calendar_date(year: int | None, month: int, day: int) -> bool:
    """Validate actual calendar month/day/year combinations."""
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return False
    # When year is omitted, use leap year 2024 so 'Feb 29' is allowed while 'Feb 30'/'May 99' fail.
    check_year = year if year is not None else 2024
    if not (1900 <= check_year <= 2200):
        return False
    try:
        datetime.date(check_year, month, day)
        return True
    except ValueError:
        return False


def _inspect_dates_in_quote(text: str) -> tuple[bool, bool]:
    """Return `(has_valid_date_or_duration, has_invalid_date)`."""
    has_valid = False
    has_invalid = False

    for match in _ISO_DATE_RE.finditer(text):
        y, m, d = int(match.group(1)), int(match.group(2)), int(match.group(3))
        if _is_valid_calendar_date(y, m, d):
            has_valid = True
        else:
            has_invalid = True

    for match in _MONTH_DAY_RE.finditer(text):
        m = _MONTH_MAP[match.group(1).lower()]
        d = int(match.group(2))
        y = int(match.group(3)) if match.group(3) else None
        if _is_valid_calendar_date(y, m, d):
            has_valid = True
        else:
            has_invalid = True

    for match in _DAY_MONTH_RE.finditer(text):
        d = int(match.group(1))
        m = _MONTH_MAP[match.group(2).lower()]
        y = int(match.group(3)) if match.group(3) else None
        if _is_valid_calendar_date(y, m, d):
            has_valid = True
        else:
            has_invalid = True

    for match in _SLASH_DATE_RE.finditer(text):
        a, b = int(match.group(1)), int(match.group(2))
        raw_year = match.group(3)
        y = (2000 + int(raw_year) if len(raw_year) == 2 else int(raw_year)) if raw_year else None
        if _is_valid_calendar_date(y, a, b) or _is_valid_calendar_date(y, b, a):
            has_valid = True
        else:
            has_invalid = True

    for match in _DURATION_RE.finditer(text):
        raw_n = match.group(1) or match.group(3)
        if raw_n and int(raw_n) > 0:
            has_valid = True

    return has_valid, has_invalid


def assess_quote_specificity(
    matched_quote: str,
    *,
    requirement_name: str = "",
    category: str | None = None,
) -> tuple[bool, tuple[str, ...]]:
    """Determine whether a verified verbatim quote is sufficiently specific.

    Checks BOTH `(category, requirement_name)` AND the quote content itself so
    an untrusted AI cannot bypass concreteness checks by relabeling `category`.
    """
    flags: list[str] = []
    stripped = matched_quote.strip()

    if len(stripped) < _MIN_SPECIFIC_CHARS:
        flags.append("too_short")

    if stripped.lower().rstrip(".!?,") in _TRIVIAL_RESPONSES:
        flags.append("trivial_response")

    for flag_name, pattern in _VAGUENESS_PATTERNS:
        if pattern.search(stripped):
            flags.append(flag_name)

    has_valid_date, has_invalid_date = _inspect_dates_in_quote(stripped)
    if has_invalid_date:
        flags.append("invalid_calendar_date")

    # Inspect quote content as well as AI-supplied category/name.
    domain_text = f"{category or ''} {requirement_name} {stripped}".strip()
    is_deadline = (
        (category or "").lower() in {"deadline", "timeline"}
        or bool(_DEADLINE_HINT_RE.search(domain_text))
    )
    is_budget = (
        (category or "").lower() in {"budget", "cost", "pricing"}
        or bool(_BUDGET_HINT_RE.search(domain_text))
    )

    # Avoid false positive on "class schedule page" (UI page name, not a launch deadline).
    if is_deadline and not has_valid_date:
        if re.search(r"\bschedule\s+page\b", stripped, re.IGNORECASE) and not re.search(
            r"\b(deadline|timeline|launch|go[- ]?live|due|delivery|deliver|rollout|live by)\b",
            f"{category or ''} {requirement_name} {stripped}",
            re.IGNORECASE,
        ):
            pass
        else:
            flags.append("missing_specific_date")

    if is_budget and not _EXACT_BUDGET_RE.search(stripped):
        flags.append("missing_specific_amount")

    return (len(flags) == 0, tuple(flags))


def verify_quote_against_source(
    candidate_quote: str | None,
    *,
    source_type: EvidenceSource,
    original_message: str,
    reply_message: str = "",
    requirement_name: str = "",
    category: str | None = None,
    is_contradiction: bool = False,
) -> ProofLockResult:
    """Verify a candidate quote strictly against its designated source."""
    raw_candidate = candidate_quote if candidate_quote is not None else ""

    if source_type == EvidenceSource.USER_ADDED:
        return ProofLockResult(
            status=RequirementStatus.ADDED_BY_YOU,
            quote_verified=False,
            matched_quote="",
            candidate_quote=raw_candidate,
            source=EvidenceSource.USER_ADDED,
            verification_reason="user_added_not_client_evidence",
        )

    if is_blank(raw_candidate):
        return ProofLockResult(
            status=RequirementStatus.MISSING,
            quote_verified=False,
            matched_quote="",
            candidate_quote=raw_candidate,
            source=source_type,
            verification_reason="empty_quote",
        )

    if source_type == EvidenceSource.ORIGINAL_MESSAGE:
        designated_source = original_message
        other_source = reply_message
    elif source_type == EvidenceSource.REPLY_MESSAGE:
        designated_source = reply_message
        other_source = original_message
    else:
        return ProofLockResult(
            status=RequirementStatus.MISSING,
            quote_verified=False,
            matched_quote="",
            candidate_quote=raw_candidate,
            source=source_type,
            verification_reason="invalid_source_type",
        )

    all_matches = find_all_verbatim_matches(designated_source, raw_candidate)
    if not all_matches:
        # Check the opposite source ONLY to detect and flag cross-source bleed.
        cross_matches = find_all_verbatim_matches(other_source, raw_candidate) if other_source else []
        if cross_matches:
            return ProofLockResult(
                status=RequirementStatus.MISSING,
                quote_verified=False,
                matched_quote="",
                candidate_quote=raw_candidate,
                source=source_type,
                verification_reason="cross_source_quote_rejected",
                cross_source_detected=True,
            )

        return ProofLockResult(
            status=RequirementStatus.MISSING,
            quote_verified=False,
            matched_quote="",
            candidate_quote=raw_candidate,
            source=source_type,
            verification_reason="quote_not_found_verbatim",
        )

    # Require alphanumeric word boundaries so mid-word slices are rejected.
    boundary_matches = [m for m in all_matches if has_word_boundaries(designated_source, m)]
    if not boundary_matches:
        return ProofLockResult(
            status=RequirementStatus.MISSING,
            quote_verified=False,
            matched_quote="",
            candidate_quote=raw_candidate,
            source=source_type,
            verification_reason="partial_word_boundary_rejected",
        )

    # Check ALL valid occurrences for preceding negation context so repeated phrases
    # cannot hide a negated occurrence behind an affirmative one.
    negated_match = next(
        (m for m in boundary_matches if has_preceding_negation(designated_source, m.start)),
        None,
    )
    selected_match = negated_match if negated_match is not None else boundary_matches[0]

    if is_contradiction:
        return ProofLockResult(
            status=RequirementStatus.UNCLEAR,
            quote_verified=True,
            matched_quote=selected_match.matched_text,
            candidate_quote=raw_candidate,
            source=source_type,
            verification_reason="contradiction_requires_review",
            specificity_flags=("contradiction_detected",),
            match_start=selected_match.start,
            match_end=selected_match.end,
        )

    is_specific, flags = assess_quote_specificity(
        selected_match.matched_text,
        requirement_name=requirement_name,
        category=category,
    )
    all_flags = list(flags)
    if negated_match is not None:
        all_flags.append("preceding_negation_context")

    if all_flags:
        return ProofLockResult(
            status=RequirementStatus.UNCLEAR,
            quote_verified=True,
            matched_quote=selected_match.matched_text,
            candidate_quote=raw_candidate,
            source=source_type,
            verification_reason=(
                "preceding_negation_context"
                if negated_match is not None
                else "verified_quote_vague"
            ),
            specificity_flags=tuple(all_flags),
            match_start=selected_match.start,
            match_end=selected_match.end,
        )

    return ProofLockResult(
        status=RequirementStatus.CONFIRMED,
        quote_verified=True,
        matched_quote=selected_match.matched_text,
        candidate_quote=raw_candidate,
        source=source_type,
        verification_reason="verified_quote_specific",
        specificity_flags=(),
        match_start=selected_match.start,
        match_end=selected_match.end,
    )


def verify_requirement_candidate(
    candidate: UntrustedCandidateRequirement,
    *,
    original_message: str,
    reply_message: str = "",
) -> tuple[RequirementItem, ProofLockResult]:
    """Verify an untrusted requirement candidate and emit an authoritative RequirementItem.

    Completely ignores `candidate.status` and `candidate.quote_verified`.
    """
    result = verify_quote_against_source(
        candidate.quote,
        source_type=candidate.source,
        original_message=original_message,
        reply_message=reply_message,
        requirement_name=candidate.name,
        category=candidate.category,
    )

    item = RequirementItem(
        id=candidate.id,
        name=candidate.name,
        status=result.status,
        quote=result.matched_quote,
        quote_verified=result.quote_verified,
        question="" if result.status == RequirementStatus.CONFIRMED else candidate.question,
        impact=list(candidate.impact),
        source=result.source,
    )
    return item, result


def verify_reply_resolution_candidate(
    candidate: UntrustedReplyCandidate,
    *,
    original_message: str,
    reply_message: str,
) -> tuple[ReplyResolutionItem, ProofLockResult, ProofLockResult]:
    """Verify a follow-up reply candidate while keeping original and reply strictly separate."""
    old_result = verify_quote_against_source(
        candidate.old_quote,
        source_type=EvidenceSource.ORIGINAL_MESSAGE,
        original_message=original_message,
        reply_message=reply_message,
        requirement_name=candidate.requirement_name,
        category=candidate.category,
    )

    new_result = verify_quote_against_source(
        candidate.new_quote,
        source_type=EvidenceSource.REPLY_MESSAGE,
        original_message=original_message,
        reply_message=reply_message,
        requirement_name=candidate.requirement_name,
        category=candidate.category,
        is_contradiction=candidate.contradiction,
    )

    resolution = ReplyResolutionItem(
        requirement_id=candidate.requirement_id,
        requirement_name=candidate.requirement_name,
        proposed_status=new_result.status,
        old_quote=old_result.matched_quote,
        new_quote=new_result.matched_quote,
        quote_verified=new_result.quote_verified,
        contradiction=candidate.contradiction,
        contradiction_reason=candidate.contradiction_reason if candidate.contradiction else "",
    )
    return resolution, old_result, new_result
