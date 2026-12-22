import os
import time
from datetime import datetime, timezone

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy import create_engine, text

SECRET = os.environ.get("JWT_SECRET", "dev-only-change-me")
engine = create_engine(os.environ["DATABASE_URL"])
router = APIRouter()
bearer = HTTPBearer(auto_error=False)

MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 180

with engine.begin() as _c:
    _c.execute(text("""CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'analyst',
        created_at TIMESTAMPTZ DEFAULT now())"""))
    _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0"))
    _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ"))
    _c.execute(text("""CREATE TABLE IF NOT EXISTS login_attempts (
        email TEXT PRIMARY KEY,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ
    )"""))
    _c.execute(text("""CREATE TABLE IF NOT EXISTS audit_log (
        id SERIAL PRIMARY KEY,
        user_email TEXT,
        action TEXT NOT NULL,
        case_id INT,
        detail TEXT,
        created_at TIMESTAMPTZ DEFAULT now())"""))


def log_action(email, action, case_id=None, detail=""):
    with engine.begin() as c:
        c.execute(
            text("INSERT INTO audit_log (user_email, action, case_id, detail) "
                 "VALUES (:e, :a, :c, :d)"),
            {"e": email, "a": action, "c": case_id, "d": detail},
        )


def require_analyst(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    if creds is None:
        raise HTTPException(401, "Login required")
    try:
        data = jwt.decode(creds.credentials, SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
    if data.get("role") not in ("analyst", "admin"):
        raise HTTPException(403, "Analyst access only")
    return {"email": data["sub"], "role": data["role"]}


class LoginRequest(BaseModel):
    email: str
    password: str


@router.post("/auth/login")
def login(req: LoginRequest):
    email = req.email.strip().lower()
    failure = None
    role = None

    with engine.begin() as c:
        c.execute(
            text("INSERT INTO login_attempts (email) VALUES (:e) ON CONFLICT (email) DO NOTHING"),
            {"e": email},
        )
        attempts = c.execute(
            text("SELECT failed_attempts, locked_until FROM login_attempts WHERE email = :e FOR UPDATE"),
            {"e": email},
        ).first()

        failed_attempts, locked_until = attempts
        now = datetime.now(timezone.utc)

        if locked_until and locked_until > now:
            retry_after = max(1, int((locked_until - now).total_seconds()))
            failure = (429, {
                "message": "Too many failed attempts. Try again when the timer ends.",
                "retry_after_seconds": retry_after,
            })
        else:
            if locked_until and locked_until <= now:
                failed_attempts = 0
                c.execute(
                    text("UPDATE login_attempts SET failed_attempts = 0, locked_until = NULL WHERE email = :e"),
                    {"e": email},
                )

            user = c.execute(
                text("SELECT password_hash, role FROM users WHERE email = :e"),
                {"e": email},
            ).first()

            valid_password = bool(user) and bcrypt.checkpw(
                req.password.encode(), user[0].encode()
            )

            if not valid_password:
                failed_attempts += 1
                if failed_attempts >= MAX_LOGIN_ATTEMPTS:
                    c.execute(
                        text("UPDATE login_attempts SET failed_attempts = :n, locked_until = now() + interval '3 minutes' WHERE email = :e"),
                        {"n": MAX_LOGIN_ATTEMPTS, "e": email},
                    )
                    failure = (429, {
                        "message": "Too many failed attempts. Login is locked for 3 minutes.",
                        "retry_after_seconds": LOGIN_LOCK_SECONDS,
                    })
                else:
                    c.execute(
                        text("UPDATE login_attempts SET failed_attempts = :n WHERE email = :e"),
                        {"n": failed_attempts, "e": email},
                    )
                    failure = (401, {
                        "message": "Invalid email or password",
                        "remaining_attempts": MAX_LOGIN_ATTEMPTS - failed_attempts,
                    })
            else:
                role = user[1]
                c.execute(
                    text("UPDATE login_attempts SET failed_attempts = 0, locked_until = NULL WHERE email = :e"),
                    {"e": email},
                )

    if failure:
        status, detail = failure
        log_action(email, "login_locked" if status == 429 else "login_failed")
        raise HTTPException(status_code=status, detail=detail)

    token = jwt.encode(
        {"sub": email, "role": role, "exp": int(time.time()) + 8 * 3600},
        SECRET, algorithm="HS256",
    )
    log_action(email, "login")
    return {"token": token, "role": role}


@router.get("/auth/me")
def current_user(user=Depends(require_analyst)):
    """Validate the bearer token and return the authenticated analyst."""
    return user


@router.get("/audit")
def audit(user=Depends(require_analyst)):
    with engine.connect() as c:
        rows = c.execute(text(
            "SELECT id, user_email, action, case_id, detail, created_at "
            "FROM audit_log ORDER BY id DESC LIMIT 100"
        )).mappings().all()
    return [dict(r) for r in rows]
