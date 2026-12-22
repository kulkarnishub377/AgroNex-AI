"""Builds the advice for one crop planting from what the server knows: farm record, weather, calendar, latest scan."""
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import CalendarDone, CropPlanting, DiseaseRecord, Farm
from . import agronomy, calendar, decision, irrigation
from .predictions import prediction_out
from .views import crop_out, farm_out


def crop_calendar(db: Session, planting: CropPlanting, today: str | None = None) -> dict:
    """Crop calendar with the farmer's done tasks. Tasks more than 3 days late are assumed done (same rule as the website)."""
    done = db.scalars(select(CalendarDone.task_id).where(CalendarDone.planting_id == planting.id)).all()
    cal = calendar.generate(planting.crop_key, planting.sowing_date, completed_ids=done, today=today, assume_past_done=True)
    return {**cal, "farmId": planting.farm_id, "cropPlantingId": planting.id, "assumedPastDone": True}


def latest_scan(db: Session, farm: Farm) -> dict | None:
    rec = db.scalar(select(DiseaseRecord).where(DiseaseRecord.farm_id == farm.id, DiseaseRecord.user_id == farm.owner_id)
                    .order_by(DiseaseRecord.created_at.desc()).limit(1))
    return prediction_out(rec.payload) if rec else None


def irrigation_request(farm: Farm, planting: CropPlanting) -> dict:
    return {"cropKey": planting.crop_key, "sowingDate": planting.sowing_date, "soilType": farm.soil_type,
            "areaAcres": planting.area_acres, "method": farm.irrigation_method, "soilMoisturePct": planting.soil_moisture_pct,
            "lastIrrigationDate": planting.last_irrigation_date}


def report(db: Session, farm: Farm, planting: CropPlanting, weather: dict) -> dict:
    """Decision report (services/decision.py) for a planting. Parts that cannot be computed are reported as missing info."""
    today = weather["daily"][0]["date"] if weather.get("daily") else date.today().isoformat()
    ctx = {"today": today, "farm": farm_out(farm), "planting": crop_out(planting), "weather": weather,
           "cropDef": agronomy.crops().get(planting.crop_key), "latestDisease": latest_scan(db, farm)}
    try:
        ctx["irrigation"] = irrigation.recommend({**irrigation_request(farm, planting), "weather": weather})
        ctx["calendar"] = crop_calendar(db, planting, today)
    except (irrigation.EngineError, calendar.CalendarError):
        pass  # e.g. a crop that is no longer in the catalog; the rules that need it list it as missing
    return decision.evaluate(ctx)
