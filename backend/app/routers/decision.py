from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ok
from ..models import User
from ..security import current_user
from ..services import advice
from ..services import weather as weather_svc
from .farms import own_farm, own_planting

router = APIRouter(prefix="/api/decision", tags=["decision"])


class DecisionIn(BaseModel):
    farmId: str
    cropPlantingId: str | None = None  # default: the first growing crop


@router.post("")
@router.post("/evaluate")
def decide(body: DecisionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    farm = own_farm(db, user, body.farmId)
    planting = own_planting(farm, body.cropPlantingId)
    weather = weather_svc.get_weather(farm.lat, farm.lon)
    return ok(advice.report(db, farm, planting, weather), is_sample=True, source=weather["source"])
