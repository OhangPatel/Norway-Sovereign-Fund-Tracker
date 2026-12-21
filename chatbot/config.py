"""Central configuration for the chatbot backend.

Everything that affects cost or security is a tunable here so it can be reviewed
in one place. Values come from chatbot/.env (gitignored) with safe defaults.
"""
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)

# ── Model + cost controls ─────────────────────────────────────────────────────
# The model has to be strong enough to follow the analyst prompt in gemini_client:
# pick a scoring methodology, apply it, and render nulls as unavailable rather than 0.
# Measured on the "split 100 CAD across Canadian holdings" question:
#   gemini-3.6-flash        8.3s  score-weighted split, nulls as N/A   <- default
#   gemini-2.5-flash        7.9s  score-weighted split, nulls as N/A   (retired 1 Dec 2026)
#   gemini-3-flash-preview 43.3s  equal-weight only, printed a null divYield as "0.00%"
#   gemini-2.5-flash-lite    —    stalls: asks the user for criteria instead of answering
# Override via GEMINI_MODEL in .env; the README has a diagnostic that lists the
# models your specific key has free quota for.
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.6-flash")
# Answers instead while GEMINI_MODEL is overloaded (Google returns 5xx or never answers).
# On 30 Nov 2026 a developer reported it still answering while 3.6 and 3.8 Flash returned
# 503. It has not been measured on the question above, so its analytical answers may be weaker.
GEMINI_BACKUP_MODEL = os.getenv("GEMINI_BACKUP_MODEL", "gemini-3.5-flash-lite")
# Hard caps on tokens => hard cap on per-request cost.
# NOTE: on 2.5/3 "thinking" models this budget must cover BOTH the internal thinking
# AND the visible answer, so it is set well above the answer length (see THINKING_BUDGET).
# 1536 was sized for one-line lookups and truncated analytical answers mid-table —
# which also swallowed the trailing "not financial advice" line. This is a CEILING,
# not a charge: you are billed for tokens actually generated, so raising it costs
# nothing on short answers and only spends more where the answer genuinely is longer.
MAX_OUTPUT_TOKENS = int(os.getenv("MAX_OUTPUT_TOKENS", "3072"))
MAX_INPUT_CHARS = int(os.getenv("MAX_INPUT_CHARS", "2000"))
MAX_HISTORY_MESSAGES = int(os.getenv("MAX_HISTORY_MESSAGES", "10"))
GEMINI_TIMEOUT = float(os.getenv("GEMINI_TIMEOUT", "30"))
# gemini-2.5/3 "thinking" budget, in output tokens (applied to thinking-capable models
# only). This is a CEILING on the internal reasoning, which is counted against
# MAX_OUTPUT_TOKENS. Do NOT set 0: with thinking off, flash-lite returns an empty reply
# after a tool call. A small budget (≈512) is enough to phrase tool results and keeps
# cost bounded; MAX_OUTPUT_TOKENS is sized to leave ample room for the answer on top.
THINKING_BUDGET = int(os.getenv("THINKING_BUDGET", "512"))
# Max tool (function-call) round-trips per question. Each round-trip is one extra
# Gemini call, so this also bounds per-question cost. Needs >=2: one to call a data
# tool, one to phrase the answer.
MAX_TOOL_CALLS = int(os.getenv("MAX_TOOL_CALLS", "3"))

# ── Dataset for the in-app data tools ─────────────────────────────────────────
# The chatbot answers data questions by querying this holdings file (the same one
# the frontend uses). For a standalone deploy, ship the file with the service and
# point DATA_PATH at it.
DATA_PATH = os.getenv("DATA_PATH", str(BASE_DIR.parent / "frontend" / "public" / "data.json"))

# ── Rate limits (charge protection) ───────────────────────────────────────────
# Per-IP sliding minute window AND a global daily ceiling. The daily ceiling is
# the important one: no matter what, the backend makes at most RATE_PER_DAY calls
# to Gemini per day, so spend is bounded even if someone floods the endpoint.
RATE_PER_MINUTE = int(os.getenv("RATE_PER_MINUTE", "6"))
RATE_PER_DAY = int(os.getenv("RATE_PER_DAY", "100"))

# The daily counter is persisted here so a restart/redeploy can't silently reset
# your spend ceiling to zero. Lives next to .env and is gitignored.
RATE_STATE_PATH = os.getenv("RATE_STATE_PATH", str(BASE_DIR / "rate_state.json"))

# Reject bodies larger than this before doing any work (cheap DoS guard).
MAX_BODY_BYTES = int(os.getenv("MAX_BODY_BYTES", str(64 * 1024)))

# ── Network exposure ──────────────────────────────────────────────────────────
# CORS allow-list: which browser origin(s) may call this service. For a public
# deployment set this to your real frontend URL (e.g. https://yourapp.example).
# NOTE: CORS is browser-only — it does not stop direct scripted requests.
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:8080,http://127.0.0.1:8080"
    ).split(",")
    if o.strip()
]
# When deployed behind a reverse proxy (Render/Railway/nginx/etc.), set
# TRUST_PROXY=true so per-IP rate limiting reads the real client IP from
# X-Forwarded-For instead of treating every user as the proxy's single IP.
# Leave false for local/direct runs (the header would then be spoofable).
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").strip().lower() in ("1", "true", "yes")

# Bind to localhost by default (safe for local dev). A PaaS host usually requires
# binding 0.0.0.0 and using its injected $PORT — set CHATBOT_HOST=0.0.0.0 there.
HOST = os.getenv("CHATBOT_HOST", "127.0.0.1")
PORT = int(os.getenv("CHATBOT_PORT", "8001"))
