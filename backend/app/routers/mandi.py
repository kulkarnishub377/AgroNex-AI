"""Digital mandi: market prices, price alerts and produce listings. No payments are handled."""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import Listing, ListingInterest, Notification, PriceAlert, PriceSnapshot, User
from ..security import current_user
from ..services import mandi as svc

router = APIRouter(prefix="/api/mandi", tags=["mandi"])
MAX_OWN = 20
Amount = Field(gt=0, le=1e7)


def _check(key: str, state: str) -> None:
    if not svc.commodity(key):
        raise ApiError("VALIDATION", "Choose a crop from the list", 422, "commodity")
    if state not in svc.catalog()["states"]:
        raise ApiError("VALIDATION", "Choose a state from the list", 422, "state")


@router.get("/prices")
def prices(commodity: str, state: str = "Maharashtra", user: User = Depends(current_user), db: Session = Depends(get_db)):
    _check(commodity, state)
    data = svc.get_prices(db, commodity, state)
    return ok(data, is_sample=data["source"] != "live")


@router.get("/trend")
def trend(commodity: str, state: str = "Maharashtra", user: User = Depends(current_user), db: Session = Depends(get_db)):
    _check(commodity, state)
    rows = db.scalars(select(PriceSnapshot).where(PriceSnapshot.commodity == commodity, PriceSnapshot.state == state)
                      .order_by(PriceSnapshot.date.desc()).limit(90)).all()
    return ok([{"date": r.date, "modal": r.modal, "low": r.low, "high": r.high, "markets": r.markets} for r in reversed(rows)])


# ---------------- price alerts ----------------
class AlertIn(BaseModel):
    commodity: str
    state: str = "Maharashtra"
    market: str = Field("", max_length=120)
    direction: Literal["above", "below"]
    price: float = Amount


def alert_out(a: PriceAlert) -> dict:
    return {"id": a.id, "commodity": a.commodity, "state": a.state, "market": a.market, "direction": a.direction, "price": a.price}


@router.get("/alerts")
def list_alerts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(PriceAlert).where(PriceAlert.user_id == user.id).order_by(PriceAlert.created_at))
    return ok([alert_out(a) for a in rows])


@router.post("/alerts")
def add_alert(body: AlertIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _check(body.commodity, body.state)
    if db.scalar(select(func.count()).select_from(PriceAlert).where(PriceAlert.user_id == user.id)) >= MAX_OWN:
        raise ApiError("VALIDATION", f"You can keep up to {MAX_OWN} alerts", 422, "price")
    a = PriceAlert(user_id=user.id, **body.model_dump())
    db.add(a)
    db.commit()
    return ok(alert_out(a))


@router.delete("/alerts/{alert_id}")
def remove_alert(alert_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = db.get(PriceAlert, alert_id)
    if not a or a.user_id != user.id:
        raise ApiError("NOT_FOUND", "Alert not found", 404)
    db.delete(a)
    db.commit()
    return ok({"removed": alert_id})


# ---------------- produce listings ----------------
class ListingIn(BaseModel):
    commodity: str
    state: str = "Maharashtra"
    quantity: float = Amount
    price: float = Amount
    village: str = Field("", max_length=80)
    district: str = Field("", max_length=80)
    note: str = Field("", max_length=300)
    showPhone: bool = False


def listing_out(x: Listing, user: User) -> dict:
    own = x.user_id == user.id
    out = {"id": x.id, "sellerName": x.seller.name, "commodity": x.commodity, "quantity": x.quantity, "price": x.price,
           "village": x.village, "district": x.district, "state": x.state, "note": x.note, "status": x.status,
           "phone": x.seller.phone if x.show_phone else "", "createdAt": x.created_at.isoformat(), "mine": own, "sample": False,
           "interested": any(i.user_id == user.id for i in x.interests)}
    if own:  # only the seller sees who is interested
        out["interests"] = [{"name": i.buyer.name, "phone": i.buyer.phone, "at": i.created_at.isoformat()} for i in x.interests]
    return out


@router.get("/listings")
def list_listings(commodity: str | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)):
    q = select(Listing).where(or_(Listing.status == "open", Listing.user_id == user.id))
    if commodity:
        q = q.where(Listing.commodity == commodity)
    return ok([listing_out(x, user) for x in db.scalars(q.order_by(Listing.created_at.desc()).limit(200))])


@router.post("/listings")
def add_listing(body: ListingIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _check(body.commodity, body.state)
    mine = select(func.count()).select_from(Listing).where(Listing.user_id == user.id, Listing.status == "open")
    if db.scalar(mine) >= MAX_OWN:
        raise ApiError("VALIDATION", f"You can keep up to {MAX_OWN} open listings", 422, "quantity")
    data = body.model_dump()
    x = Listing(user_id=user.id, show_phone=data.pop("showPhone"), **data)
    db.add(x)
    db.commit()
    return ok(listing_out(x, user))


@router.post("/listings/{listing_id}/close")
def close_listing(listing_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    x = db.get(Listing, listing_id)
    if not x or x.user_id != user.id:
        raise ApiError("NOT_FOUND", "Listing not found", 404)
    x.status = "closed"
    db.commit()
    return ok(listing_out(x, user))


@router.post("/listings/{listing_id}/interest")
def show_interest(listing_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Sends the buyer's name and phone to the seller, once."""
    x = db.get(Listing, listing_id)
    if not x:
        raise ApiError("NOT_FOUND", "Listing not found", 404)
    if x.user_id == user.id or x.status != "open":
        raise ApiError("VALIDATION", "This listing cannot take interest", 422)
    if not db.get(ListingInterest, (x.id, user.id)):
        x.interests.append(ListingInterest(listing_id=x.id, user_id=user.id))
        crop = svc.commodity(x.commodity)["name"]["en"]
        db.add(Notification(user_id=x.user_id, type="market", dedupe_key=f"interest:{x.id}:{user.id}",
                            title=f"A buyer is interested in your {crop}"[:200], body=f"{user.name}, phone {user.phone}.",
                            payload={"kind": "interest", "commodity": x.commodity, "buyer": user.name, "phone": user.phone,
                                     "link": "#/mandi?tab=sell"}))
        db.commit()
    return ok(listing_out(x, user))
