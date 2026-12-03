from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import Farm, User
from ..routers.farms import crop_out, farm_out
from ..security import current_user
from ..services import decision as engine
from ..services import irrigation as irr_engine
from ..services import weather as weather_svc

router = APIRouter(prefix="/api/decision", tags=["decision"])


class DecisionIn(BaseModel):
    farmId: str
    cropPlantingId: str
    latestDisease: dict[str, Any] | None = None
    calendarTasks: list[dict[str, Any]] | None = None


def _build_ctx(body: DecisionIn, user: User, db: Session) -> dict:
    farm = db.get(Farm, body.farmId)
    if not farm or farm.owner_id != user.id:  # same 404 for missing and not-yours
        raise ApiError("NOT_FOUND", "Farm not found", 404)
    planting = next((c for c in farm.crops if c.id == body.cropPlantingId), None)
    if not planting:
        raise ApiError("NOT_FOUND", "Crop not found", 404)
    return {"farm": farm_out(farm), "crop": crop_out(planting)}


@router.post("")
@router.post("/evaluate")
async def decide(body: DecisionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    ctx = _build_ctx(body, user, db)
    farm, crop = ctx["farm"], ctx["crop"]
    weather = await run_in_threadpool(weather_svc.get_weather, farm["lat"], farm["lon"])
    ctx["weather"] = weather
    ctx["today"] = weather["daily"][0]["date"]
    ctx["stage"] = engine.stage_for(crop, ctx["today"])
    if crop["status"] == "growing":
        try:
            ctx["irrigation"] = irr_engine.recommend({
                "cropKey": crop["cropKey"], "sowingDate": crop["sowingDate"], "soilType": farm["soilType"],
                "areaAcres": crop["areaAcres"], "soilMoisturePct": crop["soilMoisturePct"],
                "lastIrrigationDate": crop["lastIrrigationDate"], "weather": weather,
            })
        except irr_engine.EngineError:
            pass  # rules needing irrigation will report missing info
    if body.latestDisease:
        ctx["latestDisease"] = body.latestDisease
    if body.calendarTasks is not None:
        ctx["calendarTasks"] = body.calendarTasks
    report = engine.evaluate(ctx)
    return ok(report, is_sample=True, source=weather["source"])
