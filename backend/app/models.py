import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def _id() -> str:
    return uuid.uuid4().hex[:12]


def _now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(20), default="farmer")
    village: Mapped[str] = mapped_column(String(120), default="")
    district: Mapped[str] = mapped_column(String(120), default="")
    state: Mapped[str] = mapped_column(String(120), default="")
    preferred_lang: Mapped[str] = mapped_column(String(5), default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    farms: Mapped[list["Farm"]] = relationship(back_populates="owner", cascade="all, delete-orphan")


class Farm(Base):
    __tablename__ = "farms"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    village: Mapped[str] = mapped_column(String(120), default="")
    district: Mapped[str] = mapped_column(String(120), default="")
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    area_acres: Mapped[float] = mapped_column(Float)
    soil_type: Mapped[str] = mapped_column(String(20), default="loam")
    irrigation_method: Mapped[str] = mapped_column(String(20), default="flood")
    water_source: Mapped[str] = mapped_column(String(60), default="")
    soil_test: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    owner: Mapped[User] = relationship(back_populates="farms")
    crops: Mapped[list["CropPlanting"]] = relationship(back_populates="farm", cascade="all, delete-orphan")


class CropPlanting(Base):
    __tablename__ = "farm_crops"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), index=True)
    crop_key: Mapped[str] = mapped_column(String(40))
    variety: Mapped[str | None] = mapped_column(String(80), nullable=True)
    area_acres: Mapped[float] = mapped_column(Float)
    sowing_date: Mapped[str] = mapped_column(String(10))  # ISO date
    status: Mapped[str] = mapped_column(String(12), default="growing")
    last_irrigation_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    soil_moisture_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    farm: Mapped[Farm] = relationship(back_populates="crops")
    done_tasks: Mapped[list["CalendarDone"]] = relationship(cascade="all, delete-orphan")


class CalendarDone(Base):
    """A crop-calendar task the farmer marked as done. The tasks themselves are computed, not stored."""
    __tablename__ = "calendar_done"
    planting_id: Mapped[str] = mapped_column(ForeignKey("farm_crops.id"), primary_key=True)
    task_id: Mapped[str] = mapped_column(String(80), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class DiseaseRecord(Base):
    __tablename__ = "disease_records"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    farm_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    payload: Mapped[dict] = mapped_column(JSON)  # full DiseasePrediction


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (Index("uq_notification_dedupe", "user_id", "dedupe_key", unique=True),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    dedupe_key: Mapped[str | None] = mapped_column(String(160), nullable=True)  # one notification per event
    payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # {titleKey, bodyKey, params, link}: translated by the website
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    action: Mapped[str] = mapped_column(String(80))
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class PriceSnapshot(Base):
    """The middle, lowest and highest market price of one day, kept because the government feed only has the latest day."""
    __tablename__ = "price_snapshots"
    commodity: Mapped[str] = mapped_column(String(40), primary_key=True)
    state: Mapped[str] = mapped_column(String(60), primary_key=True)
    date: Mapped[str] = mapped_column(String(10), primary_key=True)
    modal: Mapped[float] = mapped_column(Float)
    low: Mapped[float] = mapped_column(Float)
    high: Mapped[float] = mapped_column(Float)
    markets: Mapped[int] = mapped_column(Integer)


class PriceAlert(Base):
    __tablename__ = "price_alerts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    commodity: Mapped[str] = mapped_column(String(40))
    state: Mapped[str] = mapped_column(String(60))
    market: Mapped[str] = mapped_column(String(120), default="")
    direction: Mapped[str] = mapped_column(String(5))
    price: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Listing(Base):
    __tablename__ = "listings"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    commodity: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[float] = mapped_column(Float)
    price: Mapped[float] = mapped_column(Float)
    village: Mapped[str] = mapped_column(String(80), default="")
    district: Mapped[str] = mapped_column(String(80), default="")
    state: Mapped[str] = mapped_column(String(60), default="")
    note: Mapped[str] = mapped_column(String(300), default="")
    show_phone: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(10), default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    seller: Mapped[User] = relationship()
    interests: Mapped[list["ListingInterest"]] = relationship(cascade="all, delete-orphan")


class ListingInterest(Base):
    __tablename__ = "listing_interests"
    listing_id: Mapped[str] = mapped_column(ForeignKey("listings.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    buyer: Mapped[User] = relationship()
