"""Reply-to-Resolve verification service built on top of Proof Lock.

Enforces:
- Old quotes are verified strictly against `original_message`.
- New quotes are verified strictly against `reply_message`.
- Previous verified evidence is preserved when the AI omits `old_quote`.
- When AI supplies an invalid `old_quote`, it is rejected in `old_quote` (`""`)
  AND contradiction detection still checks the existing verified quote against
  the reply so a corrupted AI `old_quote` cannot bypass conflict checks.
- Currency-symbol-aware and year-aware deterministic contradiction detection.
- Unknown requirement IDs, duplicate candidate IDs, and `added_by_you` items are excluded.
- Contradictions always keep `proposed_status` as `unclear`.
"""

from __future__ import annotations

import datetime
import re
from collections.abc import Sequence

from app.schemas import (
    EvidenceSource,
    ReplyResolutionItem,
    RequirementItem,
    RequirementStatus,
    UntrustedReplyCandidate,
)
from app.services.proof_lock import verify_quote_against_source, verify_reply_resolution_candidate
from app.services.ranking import compute_impact_score
from app.services.text_normalization import is_blank

# Carefully scoped switch/replacement phrasing avoiding benign phrases like "replace placeholder".
_SWITCH_LANGUAGE_RE = re.compile(
    r"\b("
    r"instead of|rather than|switch(?:ing)? to|swap(?:ping)?|"
    r"no longer|changed? (?:our minds?|to)|actually (?:use|want|need)|move(?:d)? to|"
    r"replace\b(?!\s+(?:placeholder|dummy|temp|temporary|stock))"
    r")\b",
    re.IGNORECASE,
)

# Expanded negation patterns with negative lookaheads to avoid fitness/UX false positives.
_NEGATION_RE = re.compile(
    r"\b("
    r"don'?t need|do not need|won'?t need|no need for|not needed|not required|"
    r"can'?t(?: use| do| support| accept)?|cannot(?: use| do| support| accept)?|"
    r"won'?t(?: accept| support| use| need)?|wouldn'?t|never mind|hold off|"
    r"out of scope|exclude|excluding|skip|"
    r"drop\b(?!-in\b|\s+in\b)|"
    r"cancel\b(?!\s+(?:anytime|policy|fee|fees|classes?|bookings?|appointments?)\b)|"
    r"remove\b(?!\s+(?:placeholder|dummy|temp|temporary)\b)|"
    r"without\b(?!\s+(?:extra|additional|hidden|custom|much|any\s+extra|needing)\b)"
    r")\b",
    re.IGNORECASE,
)

_SYMBOL_CURRENCY_MAP: dict[str, str] = {
    "$": "USD",
    "£": "GBP",
    "€": "EUR",
    "₹": "INR",
}

_CURRENCY_AMOUNT_RE = re.compile(
    r"(?:([$€£₹])\s*(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s*(usd|eur|gbp|inr|cad|aud)\b)",
    re.IGNORECASE,
)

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

_MONTH_DAY_RE = re.compile(
    r"\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
    r"aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
    r"\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b",
    re.IGNORECASE,
)
_ISO_DATE_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
_SLASH_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b")

_PROVIDER_GROUPS: tuple[tuple[str, frozenset[str]], ...] = (
    (
        "booking/payment platform",
        frozenset({"stripe", "paypal", "square", "mindbody", "razorpay", "adyen", "braintree", "calendly"}),
    ),
    (
        "web platform",
        frozenset({"wordpress", "webflow", "shopify", "woocommerce", "squarespace", "wix", "framer"}),
    ),
    (
        "hosting/cloud provider",
        frozenset({"aws", "gcp", "azure", "vercel", "netlify", "heroku", "digitalocean"}),
    ),
    (
        "auth provider",
        frozenset({"auth0", "clerk", "okta", "cognito", "firebase"}),
    ),
    (
        "database",
        frozenset({"postgresql", "postgres", "mysql", "mongodb", "sqlite", "firestore"}),
    ),
)


def _normalize_amount(raw: str) -> str:
    cleaned = raw.replace(",", "")
    if "." in cleaned:
        cleaned = cleaned.rstrip("0").rstrip(".")
    return cleaned


def _extract_currency_values(text: str) -> set[tuple[str, str]]:
    """Return normalized `(currency_code, numeric_amount)` pairs."""
    values: set[tuple[str, str]] = set()
    for match in _CURRENCY_AMOUNT_RE.finditer(text):
        sym, sym_amt, code_amt, code = match.groups()
        if sym and sym_amt:
            values.add((_SYMBOL_CURRENCY_MAP[sym], _normalize_amount(sym_amt)))
        elif code and code_amt:
            values.add((code.upper(), _normalize_amount(code_amt)))
    return values


def _valid_date_tuple(year: int | None, month: int, day: int) -> tuple[int | None, int, int] | None:
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    check_year = year if year is not None else 2024
    try:
        datetime.date(check_year, month, day)
        return (year, month, day)
    except ValueError:
        return None


def _extract_date_tuples(text: str) -> set[tuple[int | None, int, int]]:
    dates: set[tuple[int | None, int, int]] = set()
    for match in _ISO_DATE_RE.finditer(text):
        parsed = _valid_date_tuple(int(match.group(1)), int(match.group(2)), int(match.group(3)))
        if parsed:
            dates.add(parsed)
    for match in _MONTH_DAY_RE.finditer(text):
        y = int(match.group(3)) if match.group(3) else None
        parsed = _valid_date_tuple(y, _MONTH_MAP[match.group(1).lower()], int(match.group(2)))
        if parsed:
            dates.add(parsed)
    for match in _SLASH_DATE_RE.finditer(text):
        raw_y = match.group(3)
        y = (2000 + int(raw_y) if len(raw_y) == 2 else int(raw_y)) if raw_y else None
        a, b = int(match.group(1)), int(match.group(2))
        parsed = _valid_date_tuple(y, a, b)
        if parsed:
            dates.add(parsed)
    return dates


def _dates_conflict(
    old_dates: set[tuple[int | None, int, int]],
    new_dates: set[tuple[int | None, int, int]],
) -> bool:
    """Detect conflicts including year mismatches while allowing year clarification."""
    if not old_dates or not new_dates:
        return False

    def _compatible(a: tuple[int | None, int, int], b: tuple[int | None, int, int]) -> bool:
        if a[1] != b[1] or a[2] != b[2]:
            return False
        if a[0] is not None and b[0] is not None and a[0] != b[0]:
            return False
        return True

    # Conflict if any old date has NO compatible new date (catches year flips & date shifts).
    for old_d in old_dates:
        if not any(_compatible(old_d, new_d) for new_d in new_dates):
            return True
    return False


def detect_contradiction(old_quote: str, new_quote: str) -> tuple[bool, str]:
    """Deterministically detect conflicts between verified old and new quotes."""
    if not old_quote or not new_quote:
        return False, ""

    lower_old = old_quote.lower()
    lower_new = new_quote.lower()

    if _SWITCH_LANGUAGE_RE.search(new_quote):
        return (
            True,
            "Reply indicates a change or replacement relative to the original requirement.",
        )

    if _NEGATION_RE.search(new_quote) and not _NEGATION_RE.search(old_quote):
        return (
            True,
            "Reply removes, negates, or excludes something stated in the original message.",
        )

    for group_label, providers in _PROVIDER_GROUPS:
        old_providers = {p for p in providers if re.search(rf"\b{re.escape(p)}\b", lower_old)}
        new_providers = {p for p in providers if re.search(rf"\b{re.escape(p)}\b", lower_new)}
        if old_providers and new_providers and old_providers != new_providers:
            old_list = ", ".join(sorted(old_providers))
            new_list = ", ".join(sorted(new_providers))
            return (
                True,
                f"Conflicting {group_label} mentioned: '{old_list}' vs '{new_list}'.",
            )

    old_amounts = _extract_currency_values(old_quote)
    new_amounts = _extract_currency_values(new_quote)
    if old_amounts and new_amounts and old_amounts != new_amounts:
        return (
            True,
            "Reply states a different budget amount or currency than the original message.",
        )

    old_dates = _extract_date_tuples(old_quote)
    new_dates = _extract_date_tuples(new_quote)
    if _dates_conflict(old_dates, new_dates):
        return (
            True,
            "Reply states a different concrete date or year than the original message.",
        )

    return False, ""


def resolve_reply_candidates(
    *,
    original_message: str,
    reply_message: str,
    requirements: Sequence[RequirementItem],
    candidates: Sequence[UntrustedReplyCandidate],
    max_candidates: int | None = None,
) -> list[ReplyResolutionItem]:
    """Verify untrusted reply candidates against strictly separated sources."""
    req_by_id = {req.id: req for req in requirements}
    seen_candidate_ids: set[str] = set()
    indexed_resolutions: list[tuple[int, int, ReplyResolutionItem]] = []

    bounded_candidates = (
        candidates[:max_candidates] if max_candidates is not None else candidates
    )

    for idx, candidate in enumerate(bounded_candidates):
        if candidate.requirement_id in seen_candidate_ids:
            continue

        existing_req = req_by_id.get(candidate.requirement_id)
        if existing_req is None:
            continue

        if (
            existing_req.source == EvidenceSource.USER_ADDED
            or existing_req.status == RequirementStatus.ADDED_BY_YOU
        ):
            continue

        seen_candidate_ids.add(candidate.requirement_id)

        # Preserve prior original-message quote if AI omitted old_quote.
        # If AI supplied a non-empty old_quote, verify it strictly as-is so bad/cross-source quotes are rejected.
        effective_old_quote = (
            existing_req.quote if is_blank(candidate.old_quote) else candidate.old_quote
        )

        prelim_candidate = candidate.model_copy(
            update={
                "requirement_name": existing_req.name,
                "old_quote": effective_old_quote,
            }
        )
        resolution, old_audit, new_audit = verify_reply_resolution_candidate(
            prelim_candidate,
            original_message=original_message,
            reply_message=reply_message,
        )

        # Fix M-1: if AI supplied a corrupted/invalid old_quote, still check existing_req.quote
        # (independently verified against original_message) strictly for contradiction detection
        # WITHOUT leaking invalid AI text into resolution.old_quote.
        baseline_old_quote = ""
        if old_audit.quote_verified:
            baseline_old_quote = old_audit.matched_quote
        elif not is_blank(existing_req.quote):
            fallback_old = verify_quote_against_source(
                existing_req.quote,
                source_type=EvidenceSource.ORIGINAL_MESSAGE,
                original_message=original_message,
                reply_message=reply_message,
                requirement_name=existing_req.name,
            )
            if fallback_old.quote_verified:
                baseline_old_quote = fallback_old.matched_quote

        det_contradiction = False
        det_reason = ""
        if baseline_old_quote and new_audit.quote_verified:
            det_contradiction, det_reason = detect_contradiction(
                baseline_old_quote,
                new_audit.matched_quote,
            )

        is_contradiction = bool(candidate.contradiction or det_contradiction)
        contradiction_reason = (
            candidate.contradiction_reason.strip()
            if candidate.contradiction and candidate.contradiction_reason.strip()
            else det_reason
        )

        if is_contradiction:
            safe_status = (
                RequirementStatus.UNCLEAR
                if new_audit.quote_verified
                else RequirementStatus.MISSING
            )
            resolution = resolution.model_copy(
                update={
                    "proposed_status": safe_status,
                    "contradiction": True,
                    "contradiction_reason": contradiction_reason,
                }
            )

        # Final invariant check: never return CONFIRMED without verified reply quote or on contradiction.
        if (resolution.proposed_status == RequirementStatus.CONFIRMED) and (
            not resolution.quote_verified or resolution.contradiction
        ):
            resolution = resolution.model_copy(
                update={
                    "proposed_status": (
                        RequirementStatus.UNCLEAR
                        if resolution.quote_verified
                        else RequirementStatus.MISSING
                    )
                }
            )

        score = compute_impact_score(existing_req.impact)
        indexed_resolutions.append((-score, idx, resolution))

    indexed_resolutions.sort(key=lambda item: (item[0], item[1]))
    return [item[2] for item in indexed_resolutions]
