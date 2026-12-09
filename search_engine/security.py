"""Admin login and request guards for the preview server.

* Admin login: the password is ADMIN_PASSWORD in .env. Without it nobody is admin (write-protected by default).
  A successful login sets a signed, HttpOnly, SameSite=Strict cookie that expires after 8 hours or when the server restarts.
* Host guard: only requests for 127.0.0.1 / localhost are served (add names with ALLOWED_HOSTS=name1,name2), which stops
  DNS-rebinding tricks from other websites.
* Origin guard: a browser request that changes data (POST/PUT/DELETE) must come from this same page. A page on any other
  website is refused. Programs without an Origin header (curl, tests) are not affected.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from urllib.parse import urlparse

from fastapi import Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse

COOKIE = "ri_admin"
TTL_SECONDS = 8 * 3600
MAX_FAILED, FAIL_WINDOW = 5, 300
_SECRET = secrets.token_bytes(32)             # new on every start: old sessions stop working after a restart
_failed: dict[str, list[float]] = {}


def admin_configured() -> bool:
    return bool(os.environ.get("ADMIN_PASSWORD"))


def _sign(payload: str) -> str:
    return hmac.new(_SECRET, payload.encode(), hashlib.sha256).hexdigest()


def make_token() -> str:
    exp = str(int(time.time()) + TTL_SECONDS)
    return f"{exp}.{_sign(exp)}"


def valid_token(token: str | None) -> bool:
    if not token or "." not in token:
        return False
    exp, sig = token.split(".", 1)
    return exp.isdigit() and int(exp) > time.time() and hmac.compare_digest(sig, _sign(exp))


def is_admin(request: Request) -> bool:
    return admin_configured() and valid_token(request.cookies.get(COOKIE))


def require_admin(request: Request) -> None:
    if not admin_configured():
        raise HTTPException(503, "Admin login is not set up: put ADMIN_PASSWORD=... in the .env file and restart.")
    if not valid_token(request.cookies.get(COOKIE)):
        raise HTTPException(401, "Admin login required.")


def login(request: Request, response: Response, password: str) -> None:
    if not admin_configured():
        raise HTTPException(503, "Admin login is not set up: put ADMIN_PASSWORD=... in the .env file and restart.")
    who = request.client.host if request.client else "?"
    now = time.time()
    recent = [t for t in _failed.get(who, []) if now - t < FAIL_WINDOW]
    if len(recent) >= MAX_FAILED:
        raise HTTPException(429, "Too many wrong passwords. Wait a few minutes.")
    expected = hashlib.sha256(os.environ["ADMIN_PASSWORD"].encode()).digest()
    if not hmac.compare_digest(hashlib.sha256(password.encode()).digest(), expected):
        _failed[who] = recent + [now]
        raise HTTPException(401, "Wrong password.")
    _failed.pop(who, None)
    response.set_cookie(COOKIE, make_token(), max_age=TTL_SECONDS, httponly=True, samesite="strict", path="/")


def logout(response: Response) -> None:
    response.delete_cookie(COOKIE, path="/")


def allowed_hosts() -> set[str]:
    extra = {h.strip().lower() for h in os.environ.get("ALLOWED_HOSTS", "").split(",") if h.strip()}
    return {"127.0.0.1", "localhost", "::1", "[::1]"} | extra


async def guard(request: Request, call_next):
    host_header = (request.headers.get("host") or "").lower()
    host = host_header.rsplit(":", 1)[0] if not host_header.startswith("[") else host_header.split("]")[0] + "]"
    if host not in allowed_hosts():
        return JSONResponse({"detail": f"Host {host!r} is not allowed (set ALLOWED_HOSTS to add it)."}, status_code=403)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if origin and urlparse(origin).netloc.lower() != host_header:
            return JSONResponse({"detail": "Requests from another website are refused."}, status_code=403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response
