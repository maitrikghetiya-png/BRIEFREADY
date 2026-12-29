"""HMAC-SHA256 tamper-evident evidence proof tokens.

Token lifecycle:
1. Issued on `POST /api/analyze` in response header `X-BriefReady-Proof`.
2. Format: `<base64url(json_payload)>.<base64url(hmac_sha256_signature)>`.
3. Payload binds:
   - `v`: token version (`1`)
   - `analysis_id`: unique analysis identifier
   - `iat` / `exp`: issued-at and expiry UNIX timestamps
   - `original_message_sha256`: SHA-256 hex digest of UTF-8 `original_message`
   - `requirements_sha256`: SHA-256 hex digest of canonical JSON requirements
     (id, name, status, quote, quote_verified, impact, source, previous_quote,
     user_reviewed), sorted by `id`
4. Sent back by the client on `POST /api/reply-resolve` via `X-BriefReady-Proof`.
5. Verified using constant-time `hmac.compare_digest` before reply extraction runs.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from collections.abc import Sequence

from app.schemas import RequirementItem

PROOF_HEADER_NAME = "X-BriefReady-Proof"
_TOKEN_VERSION = 1


class ProofTokenError(ValueError):
    """Raised when an evidence proof token is missing, malformed, or tampered."""

    def __init__(self, message: str, *, status_code: int = 403) -> None:
        super().__init__(message)
        self.status_code = status_code


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode((encoded + padding).encode("ascii"))


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _canonical_requirements_digest(requirements: Sequence[RequirementItem]) -> str:
    canonical = sorted(
        (
            {
                "id": req.id,
                "name": req.name,
                "status": req.status.value,
                "quote": req.quote,
                "quote_verified": req.quote_verified,
                "impact": sorted({tag.strip().lower() for tag in req.impact}),
                "source": req.source.value if req.source is not None else None,
                "previous_quote": req.previous_quote,
                "user_reviewed": req.user_reviewed,
            }
            for req in requirements
        ),
        key=lambda entry: entry["id"],
    )
    serialized = json.dumps(canonical, separators=(",", ":"), sort_keys=True)
    return _sha256_text(serialized)


def _sign_bytes(payload_b64: str, secret: str) -> str:
    digest = hmac.new(
        secret.encode("utf-8"),
        payload_b64.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return _b64url_encode(digest)


def create_evidence_proof_token(
    *,
    analysis_id: str,
    original_message: str,
    requirements: Sequence[RequirementItem],
    secret: str,
    ttl_seconds: int,
    now_ts: int | None = None,
) -> str:
    """Create a signed HMAC-SHA256 tamper-evident evidence proof token."""
    issued_at = int(time.time()) if now_ts is None else int(now_ts)
    payload = {
        "v": _TOKEN_VERSION,
        "analysis_id": analysis_id,
        "iat": issued_at,
        "exp": issued_at + int(ttl_seconds),
        "original_message_sha256": _sha256_text(original_message),
        "requirements_sha256": _canonical_requirements_digest(requirements),
    }
    payload_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = _b64url_encode(payload_bytes)
    sig_b64 = _sign_bytes(payload_b64, secret)
    return f"{payload_b64}.{sig_b64}"


def verify_evidence_proof_token(
    token: str | None,
    *,
    analysis_id: str,
    original_message: str,
    requirements: Sequence[RequirementItem],
    secret: str,
    now_ts: int | None = None,
) -> None:
    """Verify an HMAC-SHA256 proof token and raise `ProofTokenError` on any failure."""
    if not token or not token.strip():
        raise ProofTokenError("Missing evidence proof token.", status_code=401)

    parts = token.strip().split(".")
    if len(parts) != 2 or not parts[0] or not parts[1]:
        raise ProofTokenError("Invalid evidence proof token.", status_code=403)

    payload_b64, provided_sig = parts
    expected_sig = _sign_bytes(payload_b64, secret)
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise ProofTokenError("Invalid evidence proof token.", status_code=403)

    try:
        raw_payload = _b64url_decode(payload_b64)
        payload = json.loads(raw_payload.decode("utf-8"))
    except Exception as exc:
        raise ProofTokenError("Invalid evidence proof token.", status_code=403) from exc

    if not isinstance(payload, dict) or payload.get("v") != _TOKEN_VERSION:
        raise ProofTokenError("Invalid evidence proof token.", status_code=403)

    current_ts = int(time.time()) if now_ts is None else int(now_ts)
    exp = payload.get("exp")
    if not isinstance(exp, int) or current_ts > exp:
        raise ProofTokenError("Evidence proof token has expired.", status_code=401)

    expected_msg_hash = _sha256_text(original_message)
    expected_reqs_hash = _canonical_requirements_digest(requirements)

    if (
        not isinstance(payload.get("analysis_id"), str)
        or not hmac.compare_digest(payload["analysis_id"], analysis_id)
        or not isinstance(payload.get("original_message_sha256"), str)
        or not hmac.compare_digest(payload["original_message_sha256"], expected_msg_hash)
        or not isinstance(payload.get("requirements_sha256"), str)
        or not hmac.compare_digest(payload["requirements_sha256"], expected_reqs_hash)
    ):
        raise ProofTokenError("Evidence integrity check failed.", status_code=403)
