from sqlalchemy import String, Integer, ForeignKey, DateTime, Boolean, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(30), default="ADMIN")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

class District(Base):
    __tablename__ = "districts"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    stations = relationship("PoliceStation", back_populates="district")

class PoliceStation(Base):
    __tablename__ = "police_stations"
    id: Mapped[int] = mapped_column(primary_key=True)
    station_code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(150))
    district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"))
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    record_type: Mapped[str] = mapped_column(String(20), default="DEMO")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    district = relationship("District", back_populates="stations")

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(80))
    action: Mapped[str] = mapped_column(String(120))
    entity_type: Mapped[str] = mapped_column(String(80))
    entity_id: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), server_default=func.now())
