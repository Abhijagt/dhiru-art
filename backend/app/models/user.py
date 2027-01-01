from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    phone = Column(String(30), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="customer")  # customer, artist, admin
    avatar_url = Column(String(500), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    artist_profile = relationship("ArtistProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    orders = relationship("PortraitOrder", back_populates="user", foreign_keys="PortraitOrder.user_id")
    payments = relationship("Payment", back_populates="user")
    reviews = relationship("Review", back_populates="user")
    favourites = relationship("Favourite", back_populates="user", cascade="all, delete-orphan")
    grid_settings = relationship("GridSetting", back_populates="user", cascade="all, delete-orphan")
    progress_records = relationship("UserProgress", back_populates="user", cascade="all, delete-orphan")


class ArtistProfile(Base):
    __tablename__ = "artist_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    artist_name = Column(String(120), nullable=False, default="Dhiru Art")
    profile_photo_url = Column(String(500), nullable=True)
    bio = Column(Text, nullable=True)
    experience_years = Column(Integer, default=6, nullable=False)
    specializations = Column(String(500), nullable=True)
    portfolio_description = Column(Text, nullable=True)
    instagram_handle = Column(String(100), default="@dhiru_art_03")
    instagram_url = Column(String(300), default="https://instagram.com/dhiru_art_03")
    contact_number = Column(String(30), default="9881736179")
    email = Column(String(180), nullable=True)
    pricing_config = Column(JSON, nullable=False, default=dict)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="artist_profile")


class UserProgress(Base):
    __tablename__ = "user_progress"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    artwork_id = Column(Integer, ForeignKey("artworks.id", ondelete="CASCADE"), nullable=True)
    tutorial_id = Column(Integer, ForeignKey("tutorials.id", ondelete="CASCADE"), nullable=True)
    completed_cells = Column(JSON, default=list, nullable=False)
    notes = Column(Text, nullable=True)
    progress_percent = Column(Integer, default=0, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="progress_records")
