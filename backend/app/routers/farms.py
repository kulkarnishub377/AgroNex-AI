from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import AfterValidator, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import CropPlanting, Farm, User
from ..security import current_user
from ..services import agronomy
from ..services.views import crop_out, farm_out

router = APIRouter(prefix="/api/farms", tags=["farms"])

SoilType = Literal["black", "red", "alluvial", "sandy", "loam", "clay_loam"]
Method = Literal["drip", "sprinkler", "flood"]


def _iso(v: str) -> str:
    return date.fromisoformat(v).isoformat()  # ValueError -> 422


def _known_crop(v: str) -> str:
    if v not in agronomy.crops():
        raise ValueError("Unknown crop")
    return v


IsoDate = Annotated[str, AfterValidator(_iso)]
CropKey = Annotated[str, AfterValidator(_known_crop)]


class SoilTest(BaseModel):
    N: float = Field(ge=0, le=500)
    P: float = Field(ge=0, le=500)
    K: float = Field(ge=0, le=500)
    ph: float = Field(ge=0, le=14)
    testedOn: IsoDate | None = None


class FarmIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    village: str = Field(default="", max_length=120)
    district: str = Field(default="", max_length=120)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    areaAcres: float = Field(gt=0, le=100000)
    soilType: SoilType = "loam"
    irrigationMethod: Method = "flood"
    waterSource: str = Field(default="", max_length=60)
    soilTest: SoilTest | None = None


# In the patch models only the sent fields change. A field typed without "| None" cannot be cleared: sending null is a 422.
class FarmPatch(BaseModel):
    name: str = Field(default=None, min_length=1, max_length=120)
    village: str = Field(default=None, max_length=120)
    district: str = Field(default=None, max_length=120)
    lat: float = Field(default=None, ge=-90, le=90)
    lon: float = Field(default=None, ge=-180, le=180)
    areaAcres: float = Field(default=None, gt=0, le=100000)
    soilType: SoilType = None
    irrigationMethod: Method = None
    waterSource: str = Field(default=None, max_length=60)
    soilTest: SoilTest | None = None


class CropIn(BaseModel):
    cropKey: CropKey
    variety: str | None = Field(default=None, max_length=80)
    areaAcres: float = Field(gt=0, le=100000)
    sowingDate: IsoDate
    status: Literal["growing", "harvested", "planned"] = "growing"
    lastIrrigationDate: IsoDate | None = None
    soilMoisturePct: float | None = Field(default=None, ge=0, le=100)


class CropPatch(BaseModel):
    cropKey: CropKey = None
    variety: str | None = Field(default=None, max_length=80)
    areaAcres: float = Field(default=None, gt=0, le=100000)
    sowingDate: IsoDate = None
    status: Literal["growing", "harvested", "planned"] = None
    lastIrrigationDate: IsoDate | None = None
    soilMoisturePct: float | None = Field(default=None, ge=0, le=100)


def own_farm(db: Session, user: User, farm_id: str) -> Farm:
    f = db.get(Farm, farm_id)
    # Same 404 for "missing" and "someone else's" so ids can't be probed.
    if not f or f.owner_id != user.id:
        raise ApiError("NOT_FOUND", "Farm not found", 404)
    return f


def own_planting(f: Farm, crop_id: str | None) -> CropPlanting:
    """The planting with this id, or the first growing one when no id is given."""
    for c in f.crops:
        if c.id == crop_id or (crop_id is None and c.status == "growing"):
            return c
    raise ApiError("NOT_FOUND", "Crop not found", 404)


@router.get("")
def list_farms(user: User = Depends(current_user), db: Session = Depends(get_db)):
    farms = db.scalars(select(Farm).where(Farm.owner_id == user.id)).all()
    return ok([farm_out(f) for f in farms])


@router.post("")
def create_farm(body: FarmIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = Farm(owner_id=user.id, name=body.name, village=body.village, district=body.district, lat=body.lat,
             lon=body.lon, area_acres=body.areaAcres, soil_type=body.soilType,
             irrigation_method=body.irrigationMethod, water_source=body.waterSource,
             soil_test=body.soilTest.model_dump() if body.soilTest else None)
    db.add(f)
    db.commit()
    return ok(farm_out(f), status=201)


@router.get("/{farm_id}")
def get_farm(farm_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return ok(farm_out(own_farm(db, user, farm_id)))


@router.patch("/{farm_id}")
def update_farm(farm_id: str, body: FarmPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = own_farm(db, user, farm_id)
    p = body.model_dump(exclude_unset=True)
    mapping = {"areaAcres": "area_acres", "soilType": "soil_type", "irrigationMethod": "irrigation_method",
               "waterSource": "water_source", "soilTest": "soil_test"}
    for k, v in p.items():
        setattr(f, mapping.get(k, k), v)
    db.commit()
    return ok(farm_out(f))


@router.delete("/{farm_id}")
def delete_farm(farm_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(own_farm(db, user, farm_id))
    db.commit()
    return ok({})


@router.post("/{farm_id}/crops")
def add_crop(farm_id: str, body: CropIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = own_farm(db, user, farm_id)
    c = CropPlanting(farm_id=f.id, crop_key=body.cropKey, variety=body.variety, area_acres=body.areaAcres,
                     sowing_date=body.sowingDate, status=body.status,
                     last_irrigation_date=body.lastIrrigationDate, soil_moisture_pct=body.soilMoisturePct)
    db.add(c)
    db.commit()
    return ok(crop_out(c), status=201)


@router.patch("/{farm_id}/crops/{crop_id}")
def update_crop(farm_id: str, crop_id: str, body: CropPatch, user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    c = own_planting(own_farm(db, user, farm_id), crop_id)
    mapping = {"cropKey": "crop_key", "areaAcres": "area_acres", "sowingDate": "sowing_date",
               "lastIrrigationDate": "last_irrigation_date", "soilMoisturePct": "soil_moisture_pct"}
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, mapping.get(k, k), v)
    db.commit()
    return ok(crop_out(c))


@router.delete("/{farm_id}/crops/{crop_id}")
def remove_crop(farm_id: str, crop_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = own_planting(own_farm(db, user, farm_id), crop_id)
    db.delete(c)
    db.commit()
    return ok({})
