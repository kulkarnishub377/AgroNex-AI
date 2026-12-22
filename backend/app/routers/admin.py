from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ok
from ..models import CropPlanting, DiseaseRecord, Farm, User
from ..routers.auth import user_out
from ..security import require_admin

router = APIRouter(prefix="/api/admin", tags=["admin"])

SCAN_DAYS = 14


def _scans_by_day(db: Session) -> list[dict]:
    """Leaf scans per day (UTC) for the last 14 days, zero days included; empty when there were none."""
    first = datetime.now(timezone.utc).date() - timedelta(days=SCAN_DAYS - 1)
    day = func.date(DiseaseRecord.created_at)
    counts = {str(d): n for d, n in db.execute(select(day, func.count()).where(day >= first.isoformat()).group_by(day))}
    days = [(first + timedelta(days=i)).isoformat() for i in range(SCAN_DAYS)]
    return [{"date": d, "count": counts.get(d, 0)} for d in days] if counts else []


def _top_diseases(db: Session) -> list[dict]:
    top = DiseaseRecord.payload[("topK", 0)]
    label = top["classLabel"].as_string()
    rows = db.execute(select(label, func.count()).where(top["isHealthy"].as_boolean().is_(False))
                      .group_by(label).order_by(func.count().desc(), label).limit(5))
    return [{"classLabel": k, "count": n} for k, n in rows]


@router.get("/stats")
def stats(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.scalar(select(func.count()).select_from(User)) or 0
    farms = db.scalar(select(func.count()).select_from(Farm)) or 0
    crops = db.scalar(select(func.count()).select_from(CropPlanting)) or 0
    languages = {lang: n for lang, n in db.execute(select(User.preferred_lang, func.count()).group_by(User.preferred_lang))}
    by_area = [{"cropKey": k, "areaAcres": round(a or 0, 2), "plantings": n} for k, a, n in db.execute(
        select(CropPlanting.crop_key, func.sum(CropPlanting.area_acres), func.count())
        .group_by(CropPlanting.crop_key).order_by(func.sum(CropPlanting.area_acres).desc()))]
    return ok({"users": users, "farms": farms, "crops": crops, "predictionsByDay": _scans_by_day(db), "topDiseases": _top_diseases(db),
               "cropsByArea": by_area, "languages": languages, "sampleOnly": False})


@router.get("/users")
def list_users(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(User).order_by(User.created_at)).all()
    return ok([user_out(u) for u in rows])
