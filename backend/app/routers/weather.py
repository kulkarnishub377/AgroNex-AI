from fastapi import APIRouter, Query
from starlette.concurrency import run_in_threadpool

from ..envelope import ok
from ..services import weather as svc

router = APIRouter(prefix="/api/weather", tags=["weather"])


@router.get("/forecast")
async def forecast(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    w = await run_in_threadpool(svc.get_weather, lat, lon)
    src = w["source"]
    return ok(w, source=src, is_sample=(src == "fallback"))
