from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import Notification, User
from ..security import current_user
from ..services import notifications as svc
from ..services.notifications import notification_out

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


class NotificationPatch(BaseModel):
    read: bool = True


@router.get("")
def list_notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    svc.refresh(db, user)
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id)
                      .order_by(Notification.created_at.desc()).limit(100)).all()
    return ok([notification_out(n) for n in rows])


# Declared before "/{id}" so the literal path is never captured as an id.
@router.post("/read-all")
def read_all(user: User = Depends(current_user), db: Session = Depends(get_db)):
    res = db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read.is_(False))
                     .values(read=True))
    db.commit()
    return ok({"updated": res.rowcount})


@router.patch("/{notification_id}")
def patch_notification(notification_id: str, body: NotificationPatch, user: User = Depends(current_user),
                       db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:  # same 404 for missing and not-yours
        raise ApiError("NOT_FOUND", "Notification not found", 404)
    n.read = body.read
    db.commit()
    return ok(notification_out(n))
