"""Ephemeral dashboard sessions for the single local API process."""
from dataclasses import dataclass
from threading import RLock
from time import monotonic
import hashlib
import secrets
import guard

LIFETIME = 12 * 3600
_lock = RLock()
_sessions = {}


@dataclass
class Session:
    access: str
    expires: float
    idle: int
    deadline: float
    pin: bytes = b""
    failures: int = 0

    def active(self, now):
        return self.access and now < min(self.expires, self.deadline)


def credential(request):
    header = request.headers.get("authorization", "")
    return header[7:] if header.startswith("Bearer ") else ""


def _issue(pin, idle, expires):
    now = monotonic()
    ticket = secrets.token_urlsafe(32)
    session = Session("gs-" + secrets.token_urlsafe(32), expires, idle, now + idle * 60, pin)
    _sessions[ticket] = session
    return dict(access=session.access, ticket=ticket, remaining=int(expires-now), idle=idle, quick=bool(pin))


def create(idle):
    with _lock:
        now = monotonic()
        for ticket in list(_sessions):
            if _sessions[ticket].expires <= now:
                del _sessions[ticket]
        return _issue(b"", idle, now + LIFETIME)


def _find(request):
    key = credential(request)
    if not key.startswith("gs-"):
        return None
    return next((s for s in _sessions.values() if s.access == key), None)


def valid(request):
    with _lock:
        session = _find(request)
        return bool(session and session.active(monotonic()))


def _digest(pin, salt):
    return hashlib.scrypt(pin.encode(), salt=salt, n=2**14, r=8, p=1)


def update(request, idle=None, pin=None):
    with _lock:
        session = _find(request)
        now = monotonic()
        if not session or not session.active(now):
            raise guard.Error(401, "Unlock the dashboard again.")
        if idle is not None:
            session.idle = idle
        if pin is not None:
            salt = secrets.token_bytes(16)
            session.pin = salt + _digest(pin, salt) if pin else b""
        session.deadline = now + session.idle * 60
        return dict(quick=bool(session.pin), idle=session.idle)


def end(ticket, logout):
    with _lock:
        session = _sessions.get(ticket)
        if session:
            session.access = ""
            if logout or not session.pin:
                del _sessions[ticket]
    return {"ok": True}


def unlock(ticket, pin):
    with _lock:
        session = _sessions.get(ticket)
        now = monotonic()
        if session and session.pin and not session.active(now) and now < session.expires:
            if secrets.compare_digest(_digest(pin, session.pin[:16]), session.pin[16:]):
                del _sessions[ticket]
                return _issue(session.pin, session.idle, session.expires)
            session.failures += 1
            if session.failures < 5:
                raise guard.Error(403, f"Incorrect PIN. {5-session.failures} attempts left.")
            del _sessions[ticket]
        raise guard.Error(401, "Use your owner key to sign in again.")
