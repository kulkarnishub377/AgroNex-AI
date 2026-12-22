from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import CalendarDone, CropPlanting, User
from ..security import current_user
from ..services import advice
from ..services.calendar import CalendarError
from .farms import own_farm, own_planting

router = APIRouter(prefix="/api/calendar", tags=["calendar"])


class TaskStatusIn(BaseModel):
    farmId: str
    cropPlantingId: str
    taskId: str = Field(min_length=1, max_length=80)
    status: Literal["done", "open"]


def _calendar(db: Session, planting: CropPlanting) -> dict:
    try:
        return advice.crop_calendar(db, planting)
    except CalendarError as e:
        raise ApiError("VALIDATION", e.message, 422, e.field)


@router.get("")
def get_calendar(farmId: str, cropPlantingId: str | None = Query(default=None), user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    return ok(_calendar(db, own_planting(own_farm(db, user, farmId), cropPlantingId)))


@router.post("/status")
def set_status(body: TaskStatusIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    planting = own_planting(own_farm(db, user, body.farmId), body.cropPlantingId)
    if body.taskId not in {t["id"] for t in _calendar(db, planting)["tasks"]}:
        raise ApiError("NOT_FOUND", "Task not found", 404, "taskId")
    row = db.get(CalendarDone, (planting.id, body.taskId))
    if body.status == "done" and not row:
        db.add(CalendarDone(planting_id=planting.id, task_id=body.taskId))
    elif body.status == "open" and row:
        db.delete(row)
    db.commit()
    return ok(_calendar(db, planting))
