"""JSON shapes of the stored farm records, shared by the routers and services."""
from ..models import CropPlanting, Farm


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
