from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    order_id = Column(Integer, ForeignKey("portrait_orders.id", ondelete="SET NULL"), nullable=True)
    customer_name = Column(String(140), nullable=False)
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=False)
    completed_photo_url = Column(String(500), nullable=True)
    status = Column(String(20), default="pending", nullable=False)  # pending, approved, rejected
    is_featured = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="reviews")
    order = relationship("PortraitOrder", back_populates="reviews")
