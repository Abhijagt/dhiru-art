import {
  renderHeader, renderFooter, apiFetch, Auth, showToast,
  escapeHtml, formatINR, statusBadgeClass, buildArtworkCard, resolveMediaUrl
} from "./api.js";

renderHeader("account");
renderFooter();

const authSection = document.getElementById("authSection");
const dashSection = document.getElementById("dashboardSection");
const acctPayModal = document.getElementById("acctPayModal");
let activePayTarget = null;

function showTab(tabName) {
  document.querySelectorAll(".dash-tab").forEach(t => t.classList.add("hidden"));
  document.querySelectorAll(".dash-nav-btn[data-tab]").forEach(b => b.classList.remove("active"));
  const target = document.getElementById(`tab-${tabName}`);
  const btn = document.querySelector(`.dash-nav-btn[data-tab="${tabName}"]`);
  if (target) target.classList.remove("hidden");
  if (btn) btn.classList.add("active");
}

document.querySelectorAll(".dash-nav-btn[data-tab]").forEach(btn => {
  btn.addEventListener("click", () => showTab(btn.dataset.tab));
});

// Login
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: document.getElementById("loginEmail").value,
        password: document.getElementById("loginPassword").value
      }
    });
    Auth.setSession(res.access_token, res.user);
    showToast(`Welcome back, ${res.user.full_name}!`, "success");
    const redirect = new URLSearchParams(window.location.search).get("redirect");
    const SAFE_REDIRECTS = new Set(["booking.html", "admin.html", "grid-studio.html", "gallery.html", "account.html", "index.html"]);
    if (redirect && SAFE_REDIRECTS.has(redirect)) { window.location.href = redirect; return; }
    renderHeader("account");
    await initDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
});

// Register
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/auth/register", {
      method: "POST",
      body: {
        full_name: document.getElementById("regName").value,
        email: document.getElementById("regEmail").value,
        phone: document.getElementById("regPhone").value,
        password: document.getElementById("regPassword").value
      }
    });
    Auth.setSession(res.access_token, res.user);
    showToast("Account created successfully!", "success");
    renderHeader("account");
    await initDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  Auth.clearSession();
  renderHeader("account");
  authSection.classList.remove("hidden");
  dashSection.classList.add("hidden");
  showToast("Signed out.", "info");
});

async function loadOrders() {
  const wrap = document.getElementById("myOrdersList");
  const revSelect = document.getElementById("revOrderId");
  try {
    const orders = await apiFetch("/api/orders/my-orders");
    revSelect.innerHTML = `<option value="">General Studio Review</option>` +
      orders.map(o => `<option value="${o.id}">${escapeHtml(o.order_code)} (${escapeHtml(o.portrait_type)})</option>`).join("");

    if (orders.length === 0) {
      wrap.innerHTML = `<div class="card card-body"><p class="muted">You haven't booked any custom portraits yet. <a href="booking.html" style="text-decoration:underline;">Book your first portrait</a>.</p></div>`;
      return;
    }

    wrap.innerHTML = orders.map(o => {
      const price = o.final_price || o.estimated_price;
      const isPaid = (o.payment_status === "completed") || ["Payment Completed", "Drawing in Progress", "Quality Checking", "Completed", "Shipped", "Delivered"].includes(o.status);
      const canPay = !isPaid && o.status !== "Cancelled";

      return `
        <article class="card card-body">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
            <div>
              <span class="mono" style="font-size:0.84rem;color:var(--accent-bronze);">${escapeHtml(o.order_code)}</span>
              <h3 style="margin:4px 0;">${escapeHtml(o.portrait_type.toUpperCase())} Portrait (${o.num_people} ${o.num_people > 1 ? "people" : "person"}) &bull; ${escapeHtml(o.paper_size)}</h3>
              <div class="muted" style="font-size:0.86rem;">Style: ${escapeHtml(o.drawing_style)} &bull; Created ${new Date(o.created_at).toLocaleDateString("en-IN")}</div>
            </div>
            <div style="text-align:right;">
              <span class="badge ${statusBadgeClass(o.status)}">${escapeHtml(o.status)}</span>
              <div class="serif" style="font-size:1.55rem;margin-top:6px;">${formatINR(price)}</div>
            </div>
          </div>

          <div style="display:flex;gap:16px;align-items:center;margin-top:14px;flex-wrap:wrap;">
            ${o.reference_image_url ? `<img src="${escapeHtml(resolveMediaUrl(o.reference_image_url))}" alt="Reference" style="width:72px;height:72px;object-fit:cover;border-radius:8px;" />` : ""}
            <div style="flex:1;min-width:220px;">
              ${o.artist_notes ? `<p class="muted" style="font-size:0.86rem;margin:0 0 6px;"><strong>Artist Note:</strong> ${escapeHtml(o.artist_notes)}</p>` : ""}
              ${canPay ? `<button type="button" class="btn btn-accent btn-sm" data-pay-order="${o.id}">Pay Online (${formatINR(price)})</button>` : `<span class="badge badge-success">Payment Settled</span>`}
            </div>
          </div>

          ${(o.history && o.history.length) ? `
            <details class="mt-2">
              <summary style="cursor:pointer;font-size:0.86rem;font-weight:600;color:var(--accent-bronze);">Order Status Timeline (${o.history.length} updates)</summary>
              <div class="timeline mt-2">
                ${o.history.map(h => `
                  <div class="timeline-item">
                    <strong style="font-size:0.88rem;">${escapeHtml(h.status)}</strong>
                    <span class="muted" style="font-size:0.78rem;margin-left:8px;">${new Date(h.created_at).toLocaleString("en-IN")}</span>
                    ${h.note ? `<div class="muted" style="font-size:0.82rem;">${escapeHtml(h.note)}</div>` : ""}
                  </div>
                `).join("")}
              </div>
            </details>
          ` : ""}
        </article>
      `;
    }).join("");

    wrap.querySelectorAll("[data-pay-order]").forEach(btn => {
      btn.addEventListener("click", () => startOrderPayment(Number(btn.dataset.payOrder)));
    });
  } catch (err) {
    wrap.innerHTML = `<p class="muted">Failed to load orders: ${escapeHtml(err.message)}</p>`;
  }
}

async function startOrderPayment(orderId) {
  try {
    const payOrder = await apiFetch("/api/payments/create-order", {
      method: "POST",
      body: { order_id: orderId }
    });
    activePayTarget = { orderId, payOrder };
    document.getElementById("acctPayBadge").textContent = payOrder.sandbox_mode ? "Sandbox / Demo Mode" : "Razorpay";
    document.getElementById("acctSandboxNote").classList.toggle("hidden", !payOrder.sandbox_mode);
    document.getElementById("acctPayAmount").textContent = formatINR(payOrder.amount);
    document.getElementById("acctPayRef").textContent = `Order Ref: ${payOrder.razorpay_order_id}`;
    acctPayModal.classList.add("open");
  } catch (err) {
    showToast(err.message, "error");
  }
}

document.getElementById("confirmAcctPayBtn").addEventListener("click", async () => {
  if (!activePayTarget) return;
  try {
    const res = await apiFetch("/api/payments/verify", {
      method: "POST",
      body: {
        order_id: activePayTarget.orderId,
        razorpay_order_id: activePayTarget.payOrder.razorpay_order_id,
        razorpay_payment_id: `pay_sandbox_${Date.now()}`,
        razorpay_signature: "sandbox_verified"
      }
    });
    acctPayModal.classList.remove("open");
    showToast(`Payment completed! Receipt ${res.receipt_number}`, "success");
    await Promise.all([loadOrders(), loadPayments()]);
  } catch (err) {
    showToast(err.message, "error");
  }
});

document.getElementById("closeAcctPayModal").addEventListener("click", () => acctPayModal.classList.remove("open"));

async function loadFavourites() {
  const grid = document.getElementById("favouritesGrid");
  try {
    const favs = await apiFetch("/api/users/me/favourites");
    grid.innerHTML = "";
    if (favs.length === 0) {
      grid.innerHTML = `<p class="muted">No favourite sketches yet. Click the star icon on any gallery sketch.</p>`;
      return;
    }
    favs.forEach(a => grid.appendChild(buildArtworkCard(a)));
  } catch (err) {
    grid.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

async function loadSavedGrids() {
  const wrap = document.getElementById("savedGridsList");
  try {
    const list = await apiFetch("/api/users/me/grid-settings");
    if (list.length === 0) {
      wrap.innerHTML = `<p class="muted">No saved grid setups yet. Customize a grid in the Grid Studio and click "Save My Grid Settings".</p>`;
      return;
    }
    wrap.innerHTML = list.map(g => `
      <div class="card card-body">
        <h4>${escapeHtml(g.artwork_title || `Artwork #${g.artwork_id}`)}</h4>
        <div class="muted mono" style="font-size:0.84rem;">Grid: ${g.rows}×${g.cols} • Paper: ${escapeHtml(g.paper_size)} • Opacity: ${Math.round(g.opacity * 100)}%</div>
        <a href="grid-studio.html?artwork_id=${g.artwork_id}" class="btn btn-outline btn-sm mt-2">Resume in Grid Studio</a>
      </div>
    `).join("");
  } catch (err) {
    wrap.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

async function loadPayments() {
  const tbody = document.getElementById("paymentsTableBody");
  try {
    const list = await apiFetch("/api/payments/history");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="muted">No payment records yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = list.map((p, idx) => `
      <tr>
        <td class="mono">${escapeHtml(p.receipt_number || p.transaction_id)}</td>
        <td class="mono">${escapeHtml(p.order_code || `#${p.order_id}`)}</td>
        <td><strong>${formatINR(p.amount)}</strong></td>
        <td>${p.is_sandbox ? "Razorpay Sandbox (Demo)" : "Razorpay Live"}</td>
        <td><span class="badge ${statusBadgeClass(p.status)}">${escapeHtml(p.status)}</span></td>
        <td>${new Date(p.created_at).toLocaleDateString("en-IN")}</td>
        <td>${p.status === "completed" ? `<button type="button" class="btn btn-outline btn-sm" data-view-receipt="${idx}">View</button>` : `<span class="muted">—</span>`}</td>
      </tr>
    `).join("");

    tbody.querySelectorAll("[data-view-receipt]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = list[Number(btn.dataset.viewReceipt)];
        if (!p) return;
        const user = Auth.getUser();
        document.getElementById("receiptContent").innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <strong class="serif" style="font-size:1.45rem;">Dhiru Art Studio</strong>
            <span class="mono" style="font-size:0.8rem;">@dhiru_art_03</span>
          </div>
          <div style="font-size:0.88rem;display:grid;gap:6px;">
            <div><strong>Receipt #:</strong> <span class="mono">${escapeHtml(p.receipt_number || "N/A")}</span></div>
            <div><strong>Transaction ID:</strong> <span class="mono">${escapeHtml(p.transaction_id || "N/A")}</span></div>
            <div><strong>Order Code:</strong> <span class="mono">${escapeHtml(p.order_code || `#${p.order_id}`)}</span></div>
            <div><strong>Customer:</strong> ${escapeHtml(user?.full_name || "")} (${escapeHtml(user?.email || "")})</div>
            <div><strong>Payment Mode:</strong> ${p.is_sandbox ? "Razorpay Sandbox (Demo Mode)" : "Razorpay Live"}</div>
            <div><strong>Amount Paid:</strong> <strong class="serif" style="font-size:1.3rem;">${formatINR(p.amount)}</strong></div>
            <div><strong>Date:</strong> ${new Date(p.created_at).toLocaleString("en-IN")}</div>
          </div>
        `;
        document.getElementById("receiptModal").classList.add("open");
      });
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted">${escapeHtml(err.message)}</td></tr>`;
  }
}

document.getElementById("closeReceiptModal")?.addEventListener("click", () => {
  document.getElementById("receiptModal").classList.remove("open");
});
document.getElementById("printReceiptBtn")?.addEventListener("click", () => window.print());

document.getElementById("reviewForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const fd = new FormData(e.target);
    if (!fd.get("order_id")) fd.delete("order_id");
    await apiFetch("/api/reviews", { method: "POST", body: fd });
    e.target.reset();
    showToast("Thank you! Your review has been submitted for artist approval.", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
});

document.getElementById("profileUpdateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const updated = await apiFetch("/api/users/me", {
      method: "PUT",
      body: {
        full_name: document.getElementById("profName").value,
        phone: document.getElementById("profPhone").value
      }
    });
    Auth.setSession(Auth.getToken(), updated);
    document.getElementById("userDisplayName").textContent = updated.full_name;
    renderHeader("account");
    showToast("Profile updated!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
});

async function initDashboard() {
  const token = Auth.getToken();
  if (!token) {
    authSection.classList.remove("hidden");
    dashSection.classList.add("hidden");
    return;
  }
  try {
    const me = await apiFetch("/api/auth/me");
    Auth.setSession(token, me);
    authSection.classList.add("hidden");
    dashSection.classList.remove("hidden");

    document.getElementById("userDisplayName").textContent = me.full_name;
    document.getElementById("userDisplayEmail").textContent = me.email;
    document.getElementById("userRoleBadge").textContent = me.role.toUpperCase();
    document.getElementById("profName").value = me.full_name || "";
    document.getElementById("profPhone").value = me.phone || "";
    document.getElementById("adminShortcutBtn").classList.toggle("hidden", !(me.role === "artist" || me.role === "admin"));

    await Promise.all([loadOrders(), loadFavourites(), loadSavedGrids(), loadPayments()]);

    const hash = window.location.hash.replace("#", "");
    if (hash) showTab(hash);
  } catch {
    Auth.clearSession();
    authSection.classList.remove("hidden");
    dashSection.classList.add("hidden");
  }
}

initDashboard();
