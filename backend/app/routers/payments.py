import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import OrderStatusHistory, Payment, PortraitOrder, User
from ..schemas.order import PaymentCreateOrderRequest, PaymentVerifyRequest
from ..services.payment_service import create_gateway_order, verify_gateway_signature
from ..utils.security import get_current_user

router = APIRouter(prefix="/api/payments", tags=["Payments"])


@router.post("/create-order")
async def create_payment_order(
    payload: PaymentCreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(PortraitOrder).filter(PortraitOrder.id == payload.order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Portrait order not found")
    if order.user_id != current_user.id and current_user.role not in ("artist", "admin"):
        raise HTTPException(status_code=403, detail="Not authorized for this order")
    if order.status == "Cancelled":
        raise HTTPException(status_code=400, detail="Cannot pay for a cancelled order")

    amount = float(order.final_price or order.estimated_price)
    gateway_data = await create_gateway_order(amount, receipt=order.order_code)

    payment = Payment(
        order_id=order.id,
        user_id=current_user.id,
        amount=amount,
        currency=gateway_data["currency"],
        gateway=gateway_data["gateway"],
        razorpay_order_id=gateway_data["razorpay_order_id"],
        transaction_id=f"TXN-{uuid.uuid4().hex[:10].upper()}",
        status="pending",
        is_sandbox=gateway_data["sandbox_mode"],
    )
    db.add(payment)
    db.commit()
    return gateway_data


@router.post("/verify")
def verify_payment(
    payload: PaymentVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(PortraitOrder).filter(PortraitOrder.id == payload.order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Portrait order not found")
    if order.user_id != current_user.id and current_user.role not in ("artist", "admin"):
        raise HTTPException(status_code=403, detail="Not authorized")

    payment = (
        db.query(Payment)
        .filter(Payment.order_id == order.id, Payment.razorpay_order_id == payload.razorpay_order_id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Payment session not found")

    if not verify_gateway_signature(payload.razorpay_order_id, payload.razorpay_payment_id, payload.razorpay_signature):
        payment.status = "failed"
        db.commit()
        raise HTTPException(status_code=400, detail="Payment signature verification failed")

    payment.razorpay_payment_id = payload.razorpay_payment_id
    payment.razorpay_signature = payload.razorpay_signature
    payment.status = "completed"
    payment.receipt_number = payment.receipt_number or f"RCPT-{uuid.uuid4().hex[:8].upper()}"

    order.status = "Payment Completed"
    db.add(OrderStatusHistory(
        order_id=order.id,
        status="Payment Completed",
        note=f"Payment verified ({'Sandbox Mode' if payment.is_sandbox else 'Razorpay Live'}). Receipt: {payment.receipt_number}",
        changed_by_user_id=current_user.id,
    ))
    db.commit()
    return {
        "status": "completed",
        "receipt_number": payment.receipt_number,
        "transaction_id": payment.transaction_id,
        "is_sandbox": payment.is_sandbox,
    }


@router.get("/history")
def get_payment_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Payment, PortraitOrder.order_code).join(PortraitOrder, Payment.order_id == PortraitOrder.id)
    if current_user.role not in ("artist", "admin"):
        q = q.filter(Payment.user_id == current_user.id)
    rows = q.order_by(desc(Payment.created_at)).all()
    return [
        {
            "id": p.id,
            "order_id": p.order_id,
            "order_code": order_code,
            "amount": p.amount,
            "currency": p.currency,
            "gateway": p.gateway,
            "transaction_id": p.transaction_id,
            "receipt_number": p.receipt_number,
            "status": p.status,
            "is_sandbox": p.is_sandbox,
            "created_at": p.created_at,
        }
        for p, order_code in rows
    ]
