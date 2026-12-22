from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import DEMO_ACCOUNTS, SEED_DEMO
from ..db import get_db
from ..envelope import ApiError, ok
from ..models import AuditLog, User
from ..security import current_user, hash_password, make_token, verify_password
from ..services import login_limit

router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_out(u: User) -> dict:
    return {
        "id": u.id, "name": u.name, "phone": u.phone, "role": u.role, "village": u.village,
        "district": u.district, "state": u.state, "preferredLang": u.preferred_lang,
        "createdAt": u.created_at.isoformat() if u.created_at else None,
    }


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(pattern=r"^\d{10}$")
    password: str = Field(min_length=6, max_length=72)
    village: str = Field(default="", max_length=120)
    district: str = Field(default="", max_length=120)
    state: str = Field(default="", max_length=120)
    preferredLang: str = Field(default="en", pattern=r"^(en|hi|mr)$")


class LoginIn(BaseModel):
    phone: str = Field(max_length=20)
    password: str = Field(max_length=72)


@router.post("/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.phone == body.phone)):
        raise ApiError("VALIDATION", "Phone number already registered", 409, "phone")
    # Public registration always creates a farmer; admins are created out-of-band.
    u = User(name=body.name, phone=body.phone, password_hash=hash_password(body.password),
             village=body.village, district=body.district, state=body.state,
             preferred_lang=body.preferredLang, role="farmer")
    db.add(u)
    db.flush()  # assigns u.id
    db.add(AuditLog(user_id=u.id, action="register"))
    db.commit()
    return ok({"token": make_token(u), "user": user_out(u)}, status=201)


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    who = (request.client.host if request.client else "", body.phone)
    wait = login_limit.seconds_left(who)
    if wait:
        raise ApiError("RATE_LIMIT", f"Too many wrong attempts. Try again in {-(-wait // 60)} minutes.", 429)
    u = db.scalar(select(User).where(User.phone == body.phone))
    demo_off = not SEED_DEMO and DEMO_ACCOUNTS.get(body.phone) == body.password
    if not u or demo_off or not verify_password(body.password, u.password_hash):
        login_limit.fail(who)
        raise ApiError("AUTH", "Invalid phone or password", 401)
    login_limit.clear(who)
    db.add(AuditLog(user_id=u.id, action="login"))
    db.commit()
    return ok({"token": make_token(u), "user": user_out(u)})


@router.get("/me")
def me(user: User = Depends(current_user)):
    return ok(user_out(user))


@router.post("/logout")
def logout(_: User = Depends(current_user)):
    return ok({})  # stateless JWT: client discards the token
