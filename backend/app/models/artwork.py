from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Artwork(Base):
    __tablename__ = "artworks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False, index=True)
    slug = Column(String(200), unique=True, index=True, nullable=False)
    description = Column(Text, nullable=False)
    category_id = Column(Integer, ForeignKey("artwork_categories.id", ondelete="SET NULL"), nullable=True, index=True)
    image_url = Column(String(500), nullable=False)
    extra_images = Column(JSON, default=list, nullable=False)
    difficulty = Column(String(40), default="Intermediate", nullable=False)
    estimated_time = Column(String(60), default="8 hours", nullable=False)
    creation_date = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    grid_enabled = Column(Boolean, default=True, nullable=False)
    downloadable_reference = Column(Boolean, default=True, nullable=False)
    is_featured = Column(Boolean, default=False, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    views_count = Column(Integer, default=0, nullable=False)
    likes_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    category = relationship("ArtworkCategory", back_populates="artworks")
    grid_settings = relationship("GridSetting", back_populates="artwork", cascade="all, delete-orphan")
    favourites = relationship("Favourite", back_populates="artwork", cascade="all, delete-orphan")
    tutorials = relationship("Tutorial", back_populates="artwork")


class GridSetting(Base):
    __tablename__ = "grid_settings"
    __table_args__ = (
        UniqueConstraint("artwork_id", "user_id", name="uq_grid_artwork_user"),
    )

    id = Column(Integer, primary_key=True, index=True)
    artwork_id = Column(Integer, ForeignKey("artworks.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    rows = Column(Integer, default=8, nullable=False)
    cols = Column(Integer, default=8, nullable=False)
    line_thickness = Column(Float, default=1.5, nullable=False)
    opacity = Column(Float, default=0.75, nullable=False)
    grid_color = Column(String(30), default="#a83c32", nullable=False)
    show_grid = Column(Boolean, default=True, nullable=False)
    show_labels = Column(Boolean, default=True, nullable=False)
    paper_size = Column(String(10), default="A4", nullable=False)
    highlighted_cells = Column(JSON, default=list, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    artwork = relationship("Artwork", back_populates="grid_settings")
    user = relationship("User", back_populates="grid_settings")


class Favourite(Base):
    __tablename__ = "favourites"
    __table_args__ = (
        UniqueConstraint("user_id", "artwork_id", name="uq_user_artwork_fav"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    artwork_id = Column(Integer, ForeignKey("artworks.id", ondelete="CASCADE"), nullable=False, index=True)
    liked = Column(Boolean, default=False, nullable=False)
    favourited = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="favourites")
    artwork = relationship("Artwork", back_populates="favourites")
