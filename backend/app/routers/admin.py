from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ok
from ..models import CropPlanting, Farm, User
from ..routers.auth import user_out
from ..security import require_admin

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/stats")
def stats(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.scalar(select(func.count()).select_from(User)) or 0
    farms = db.scalar(select(func.count()).select_from(Farm)) or 0
    crops = db.scalar(select(func.count()).select_from(CropPlanting)) or 0
    languages = {lang: n for lang, n in db.execute(select(User.preferred_lang, func.count()).group_by(User.preferred_lang))}
    by_area = [{"cropKey": k, "areaAcres": round(a or 0, 2), "plantings": n} for k, a, n in db.execute(
        select(CropPlanting.crop_key, func.sum(CropPlanting.area_acres), func.count())
        .group_by(CropPlanting.crop_key).order_by(func.sum(CropPlanting.area_acres).desc()))]
    # Prediction history is not aggregated server-side yet, so these stay empty (real data, not samples).
    return ok({"users": users, "farms": farms, "crops": crops, "predictionsByDay": [], "topDiseases": [],
               "cropsByArea": by_area, "languages": languages, "sampleOnly": False})


@router.get("/users")
def list_users(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(User).order_by(User.created_at)).all()
    return ok([user_out(u) for u in rows])
