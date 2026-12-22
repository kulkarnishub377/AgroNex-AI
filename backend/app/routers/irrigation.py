from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import User
from ..security import current_user
from ..services import advice
from ..services import irrigation as engine
from ..services import weather as weather_svc
from .farms import own_farm, own_planting

router = APIRouter(prefix="/api/irrigation", tags=["irrigation"])


class IrrigationRequest(BaseModel):
    """Send the values directly, or a farmId (+ cropPlantingId) and the server fills what is missing from the farm record."""
    farmId: str | None = None
    cropPlantingId: str | None = None
    cropKey: str | None = None
    sowingDate: str | None = None
    soilType: str | None = None
    areaAcres: float | None = Field(default=None, gt=0, le=100000)
    method: Literal["drip", "sprinkler", "flood"] | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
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
def recommend(body: IrrigationRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    req = body.model_dump(exclude={"weather"})
    if body.farmId:
        farm = own_farm(db, user, body.farmId)
        saved = {**advice.irrigation_request(farm, own_planting(farm, body.cropPlantingId)), "lat": farm.lat, "lon": farm.lon}
        if body.cropKey:  # values typed by hand: an empty optional field was left empty on purpose
            saved = {k: saved[k] for k in ("sowingDate", "soilType", "areaAcres", "method", "lat", "lon")}
        req.update({k: v for k, v in saved.items() if req[k] is None})
    for k in ("cropKey", "sowingDate", "soilType", "lat", "lon"):
        if req[k] is None:
            raise ApiError("VALIDATION", f"{k} is required", 422, k)
    weather = body.weather
    if not weather or not weather.get("daily"):
        weather = weather_svc.get_weather(req["lat"], req["lon"])
    req["weather"] = weather
    try:
        result = engine.recommend(req)
    except engine.EngineError as e:
        raise ApiError("VALIDATION", e.message, 422, e.field)
    return ok(result, is_sample=True, source=result["weatherSource"])
