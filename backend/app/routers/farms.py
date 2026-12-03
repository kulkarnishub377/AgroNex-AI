from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import CropPlanting, Farm, User
from ..security import current_user

router = APIRouter(prefix="/api/farms", tags=["farms"])

SoilType = Literal["black", "red", "alluvial", "sandy", "loam", "clay_loam"]
Method = Literal["drip", "sprinkler", "flood"]


class SoilTest(BaseModel):
    N: float = Field(ge=0, le=500)
    P: float = Field(ge=0, le=500)
    K: float = Field(ge=0, le=500)
    ph: float = Field(ge=0, le=14)
    testedOn: str | None = None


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


class FarmPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    village: str | None = None
    district: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    areaAcres: float | None = Field(default=None, gt=0, le=100000)
    soilType: SoilType | None = None
    irrigationMethod: Method | None = None
    waterSource: str | None = None
    soilTest: SoilTest | None = None


class CropIn(BaseModel):
    cropKey: str = Field(min_length=1, max_length=40)
    variety: str | None = Field(default=None, max_length=80)
    areaAcres: float = Field(gt=0, le=100000)
    sowingDate: str
    status: Literal["growing", "harvested", "planned"] = "growing"
    lastIrrigationDate: str | None = None
    soilMoisturePct: float | None = Field(default=None, ge=0, le=100)

    @field_validator("sowingDate", "lastIrrigationDate")
    @classmethod
    def _iso(cls, v):
        if v is not None:
            date.fromisoformat(v)  # raises ValueError -> 422
        return v


class CropPatch(BaseModel):
    cropKey: str | None = Field(default=None, min_length=1, max_length=40)
    variety: str | None = None
    areaAcres: float | None = Field(default=None, gt=0)
    sowingDate: str | None = None
    status: Literal["growing", "harvested", "planned"] | None = None
    lastIrrigationDate: str | None = None
    soilMoisturePct: float | None = Field(default=None, ge=0, le=100)

    @field_validator("sowingDate", "lastIrrigationDate")
    @classmethod
    def _iso(cls, v):
        if v is not None:
            date.fromisoformat(v)
        return v


def crop_out(c: CropPlanting) -> dict:
    return {
        "id": c.id, "farmId": c.farm_id, "cropKey": c.crop_key, "variety": c.variety,
        "areaAcres": c.area_acres, "sowingDate": c.sowing_date, "status": c.status,
        "lastIrrigationDate": c.last_irrigation_date, "soilMoisturePct": c.soil_moisture_pct,
    }


def farm_out(f: Farm) -> dict:
    return {
        "id": f.id, "ownerId": f.owner_id, "name": f.name, "village": f.village, "district": f.district,
        "lat": f.lat, "lon": f.lon, "areaAcres": f.area_acres, "soilType": f.soil_type,
        "irrigationMethod": f.irrigation_method, "waterSource": f.water_source, "soilTest": f.soil_test,
        "crops": [crop_out(c) for c in f.crops],
    }


def _own_farm(db: Session, user: User, farm_id: str) -> Farm:
    f = db.get(Farm, farm_id)
    # Same 404 for "missing" and "someone else's" so ids can't be probed.
    if not f or f.owner_id != user.id:
        raise ApiError("NOT_FOUND", "Farm not found", 404)
    return f


def _own_crop(f: Farm, crop_id: str) -> CropPlanting:
    for c in f.crops:
        if c.id == crop_id:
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
    return ok(farm_out(_own_farm(db, user, farm_id)))


@router.patch("/{farm_id}")
def update_farm(farm_id: str, body: FarmPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = _own_farm(db, user, farm_id)
    p = body.model_dump(exclude_unset=True)
    mapping = {"areaAcres": "area_acres", "soilType": "soil_type", "irrigationMethod": "irrigation_method",
               "waterSource": "water_source", "soilTest": "soil_test"}
    for k, v in p.items():
        setattr(f, mapping.get(k, k), v)
    db.commit()
    return ok(farm_out(f))


@router.delete("/{farm_id}")
def delete_farm(farm_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(_own_farm(db, user, farm_id))
    db.commit()
    return ok({})


@router.post("/{farm_id}/crops")
def add_crop(farm_id: str, body: CropIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = _own_farm(db, user, farm_id)
    c = CropPlanting(farm_id=f.id, crop_key=body.cropKey, variety=body.variety, area_acres=body.areaAcres,
                     sowing_date=body.sowingDate, status=body.status,
                     last_irrigation_date=body.lastIrrigationDate, soil_moisture_pct=body.soilMoisturePct)
    db.add(c)
    db.commit()
    return ok(crop_out(c), status=201)


@router.patch("/{farm_id}/crops/{crop_id}")
def update_crop(farm_id: str, crop_id: str, body: CropPatch, user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    c = _own_crop(_own_farm(db, user, farm_id), crop_id)
    mapping = {"cropKey": "crop_key", "areaAcres": "area_acres", "sowingDate": "sowing_date",
               "lastIrrigationDate": "last_irrigation_date", "soilMoisturePct": "soil_moisture_pct"}
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, mapping.get(k, k), v)
    db.commit()
    return ok(crop_out(c))


@router.delete("/{farm_id}/crops/{crop_id}")
def remove_crop(farm_id: str, crop_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = _own_crop(_own_farm(db, user, farm_id), crop_id)
    db.delete(c)
    db.commit()
    return ok({})
