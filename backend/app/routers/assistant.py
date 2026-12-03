from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..envelope import ApiError, ok
from ..models import User
from ..security import current_user
from ..services import assistant as svc

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


class Message(BaseModel):
    role: Literal["user", "assistant"] = "user"
    content: str = Field(max_length=1000)


class ChatIn(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=50)
    lang: Literal["en", "hi", "mr"] = "en"
    farmId: str | None = None


@router.post("/chat")
def chat(body: ChatIn, _: User = Depends(current_user)):
    last = next((m.content for m in reversed(body.messages) if m.role == "user"), "")
    if not last.strip():
        raise ApiError("VALIDATION", "A non-empty user message is required", 422, "messages")
    return ok(svc.answer(last, body.lang), is_sample=False)
