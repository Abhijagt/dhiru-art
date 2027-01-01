from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class PortraitOrder(Base):
    __tablename__ = "portrait_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_code = Column(String(30), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    customer_name = Column(String(140), nullable=False)
    email = Column(String(180), nullable=False)
    phone = Column(String(40), nullable=False)
    portrait_type = Column(String(30), nullable=False)  # single, couple, group
    num_people = Column(Integer, default=1, nullable=False)
    paper_size = Column(String(10), default="A3", nullable=False)
    drawing_style = Column(String(120), nullable=False)
    reference_image_url = Column(String(500), nullable=False)
    special_instructions = Column(Text, nullable=True)
    preferred_delivery_date = Column(String(40), nullable=True)
    delivery_address = Column(Text, nullable=True)
    estimated_price = Column(Float, nullable=False)
    final_price = Column(Float, nullable=True)
    status = Column(String(50), default="Order Submitted", nullable=False)
    artist_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="orders", foreign_keys=[user_id])
    history = relationship("OrderStatusHistory", back_populates="order", order_by="OrderStatusHistory.created_at", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="order", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="order")


class OrderStatusHistory(Base):
    __tablename__ = "order_status_history"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("portrait_orders.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(50), nullable=False)
    note = Column(Text, nullable=True)
    changed_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    order = relationship("PortraitOrder", back_populates="history")
