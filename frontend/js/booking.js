import { renderHeader, renderFooter, apiFetch, Auth, showToast, formatINR } from "./api.js";

renderHeader("booking");
renderFooter();

const params = new URLSearchParams(window.location.search);
const portraitTypeEl = document.getElementById("portraitType");
const numPeopleEl = document.getElementById("numPeople");
const paperSizeEl = document.getElementById("paperSize");
const drawingStyleEl = document.getElementById("drawingStyle");
const estimateAmountEl = document.getElementById("estimateAmount");
const estimateBreakdownEl = document.getElementById("estimateBreakdown");
const refInput = document.getElementById("referencePhoto");
const refPreviewWrap = document.getElementById("refPreviewWrap");
const refPreviewImg = document.getElementById("refPreviewImg");
const bookingForm = document.getElementById("bookingForm");
const submitBtn = document.getElementById("submitBookingBtn");
const successCard = document.getElementById("bookingSuccessCard");
const payModal = document.getElementById("paymentModal");

let createdOrder = null;
let pendingPaymentOrder = null;

// Prefill user data if signed in
const user = Auth.getUser();
if (user) {
  document.getElementById("customerName").value = user.full_name || "";
  document.getElementById("customerEmail").value = user.email || "";
  document.getElementById("customerPhone").value = user.phone || "";
}

const typeParam = params.get("type");
if (typeParam && ["single", "couple", "group"].includes(typeParam)) {
  portraitTypeEl.value = typeParam;
  if (typeParam === "couple") numPeopleEl.value = "2";
  if (typeParam === "group") numPeopleEl.value = "4";
}

portraitTypeEl.addEventListener("change", () => {
  if (portraitTypeEl.value === "single") numPeopleEl.value = "1";
  else if (portraitTypeEl.value === "couple" && Number(numPeopleEl.value) < 2) numPeopleEl.value = "2";
  else if (portraitTypeEl.value === "group" && Number(numPeopleEl.value) < 3) numPeopleEl.value = "3";
  refreshEstimate();
});

async function refreshEstimate() {
  try {
    const qs = new URLSearchParams({
      portrait_type: portraitTypeEl.value,
      num_people: String(numPeopleEl.value || 1),
      paper_size: paperSizeEl.value,
      drawing_style: drawingStyleEl.value
    });
    const res = await apiFetch(`/api/orders/estimate?${qs.toString()}`);
    estimateAmountEl.textContent = formatINR(res.estimated_price);
    estimateBreakdownEl.textContent = res.breakdown || `${portraitTypeEl.value} portrait • ${numPeopleEl.value} person(s) • ${paperSizeEl.value}`;
  } catch (err) {
    console.error(err);
  }
}

[numPeopleEl, paperSizeEl, drawingStyleEl].forEach(el => el.addEventListener("change", refreshEstimate));
numPeopleEl.addEventListener("input", refreshEstimate);

refInput.addEventListener("change", () => {
  const file = refInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    refPreviewImg.src = reader.result;
    refPreviewWrap.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
});

bookingForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!Auth.getToken()) {
    showToast("Please sign in or register on the Account page first to book & track your order.", "info");
    setTimeout(() => { window.location.href = "account.html?redirect=booking.html"; }, 1200);
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Submitting Commission...";
  try {
    const formData = new FormData(bookingForm);
    const res = await apiFetch("/api/orders", {
      method: "POST",
      body: formData
    });
    createdOrder = res;
    document.getElementById("createdOrderCode").textContent = res.order_code;
    successCard.classList.remove("hidden");
    showToast("Custom portrait booking submitted!", "success");
    successCard.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Confirm Portrait Booking";
  }
});

document.getElementById("payNowBtn").addEventListener("click", async () => {
  if (!createdOrder) return;
  try {
    const payOrder = await apiFetch("/api/payments/create-order", {
      method: "POST",
      body: { order_id: createdOrder.id }
    });
    pendingPaymentOrder = payOrder;

    if (!payOrder.sandbox_mode && window.Razorpay && payOrder.razorpay_key_id) {
      const rzp = new window.Razorpay({
        key: payOrder.razorpay_key_id,
        amount: payOrder.amount_paise,
        currency: payOrder.currency || "INR",
        name: "Dhiru Art",
        description: `Custom Portrait ${createdOrder.order_code}`,
        order_id: payOrder.razorpay_order_id,
        handler: async (response) => {
          await verifyPayment({
            order_id: createdOrder.id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          });
        }
      });
      rzp.open();
      return;
    }

    // Clearly labeled Sandbox / Demo mode modal when Razorpay live credentials are not configured
    document.getElementById("paymentModeBadge").textContent = payOrder.sandbox_mode ? "Sandbox / Demo Mode" : "Razorpay Checkout";
    document.getElementById("sandboxNotice").classList.toggle("hidden", !payOrder.sandbox_mode);
    document.getElementById("paymentSummaryText").textContent = `Commission ${createdOrder.order_code} (${createdOrder.portrait_type}, ${createdOrder.paper_size})`;
    document.getElementById("payModalAmount").textContent = formatINR(payOrder.amount);
    document.getElementById("payModalOrderRef").textContent = `Gateway Ref: ${payOrder.razorpay_order_id}`;
    payModal.classList.add("open");
  } catch (err) {
    showToast(err.message, "error");
  }
});

async function verifyPayment(payload) {
  const verified = await apiFetch("/api/payments/verify", {
    method: "POST",
    body: payload
  });
  payModal.classList.remove("open");
  showToast(`Payment verified! Receipt: ${verified.receipt_number}`, "success");
  setTimeout(() => { window.location.href = "account.html#orders"; }, 1200);
}

document.getElementById("confirmSandboxPayBtn").addEventListener("click", async () => {
  if (!pendingPaymentOrder || !createdOrder) return;
  try {
    await verifyPayment({
      order_id: createdOrder.id,
      razorpay_order_id: pendingPaymentOrder.razorpay_order_id,
      razorpay_payment_id: `pay_sandbox_${Date.now()}`,
      razorpay_signature: "sandbox_verified"
    });
  } catch (err) {
    showToast(err.message, "error");
  }
});

document.getElementById("closePayModal").addEventListener("click", () => payModal.classList.remove("open"));

refreshEstimate();
