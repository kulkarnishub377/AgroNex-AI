from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from starlette.concurrency import run_in_threadpool

from ..envelope import ApiError, ok
from ..models import User
from ..security import current_user
from ..services import irrigation as engine
from ..services import weather as weather_svc

router = APIRouter(prefix="/api/irrigation", tags=["irrigation"])


class IrrigationRequest(BaseModel):
    farmId: str | None = None
    cropPlantingId: str | None = None
    cropKey: str
    sowingDate: str
    soilType: str
    areaAcres: float = Field(gt=0, le=100000)
    method: Literal["drip", "sprinkler", "flood"] | None = None
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    soilMoisturePct: float | None = Field(default=None, ge=0, le=100)
    lastIrrigationDate: str | None = None
    horizonDays: int = Field(default=7, ge=1, le=7)
    fixedIntervalDays: int = Field(default=4, ge=1, le=30)
    fixedDepthMm: float = Field(default=40, ge=0, le=300)
    weather: dict[str, Any] | None = None

    @field_validator("sowingDate", "lastIrrigationDate")
    @classmethod
    def _iso(cls, v):
        if v is not None:
            date.fromisoformat(v)
        return v


@router.post("/recommend")
async def recommend(body: IrrigationRequest, _: User = Depends(current_user)):
    weather = body.weather
    if not weather or not weather.get("daily"):
        weather = await run_in_threadpool(weather_svc.get_weather, body.lat, body.lon)
    req = body.model_dump(exclude={"weather"})
    req["weather"] = weather
    try:
        result = engine.recommend(req)
    except engine.EngineError as e:
        raise ApiError("VALIDATION", e.message, 422, e.field)
    return ok(result, is_sample=True, source=result["weatherSource"])
