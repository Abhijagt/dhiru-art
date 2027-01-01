import {
  renderHeader, renderFooter, apiFetch, Auth, showToast,
  escapeHtml, formatINR, statusBadgeClass, resolveMediaUrl
} from "./api.js";

renderHeader("admin");
renderFooter();

const ORDER_STATUSES = [
  "Order Submitted",
  "Awaiting Artist Approval",
  "Approved",
  "Payment Pending",
  "Payment Completed",
  "Drawing in Progress",
  "Quality Checking",
  "Completed",
  "Shipped",
  "Delivered",
  "Cancelled"
];

let categories = [];
let artworksCache = [];
let tutorialsCache = [];

document.querySelectorAll("[data-atab]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".admin-tab").forEach(t => t.classList.add("hidden"));
    document.querySelectorAll("[data-atab]").forEach(b => b.classList.remove("active"));
    document.getElementById(`atab-${btn.dataset.atab}`).classList.remove("hidden");
    btn.classList.add("active");
  });
});

async function checkAdminAccess() {
  if (!Auth.getToken()) {
    document.getElementById("adminGate").style.display = "block";
    return false;
  }
  try {
    const me = await apiFetch("/api/auth/me");
    Auth.setSession(Auth.getToken(), me);
    if (me.role !== "artist" && me.role !== "admin") {
      document.getElementById("adminGate").style.display = "block";
      return false;
    }
    document.getElementById("adminApp").style.display = "block";
    return true;
  } catch {
    document.getElementById("adminGate").style.display = "block";
    return false;
  }
}

function drawRevenueChart(monthlyData) {
  const canvas = document.getElementById("revenueChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.clientWidth || 440;
  const h = 220;
  canvas.width = w;
  canvas.height = h;
  ctx.clearRect(0, 0, w, h);

  const items = monthlyData && monthlyData.length ? monthlyData : [{ month: "Current", revenue: 0 }];
  const maxVal = Math.max(1000, ...items.map(d => d.revenue));
  const pad = 34;
  const barW = Math.min(48, Math.max(18, (w - pad * 2) / items.length - 14));

  items.forEach((d, idx) => {
    const barH = Math.max(4, ((h - pad * 2) * d.revenue) / maxVal);
    const x = pad + idx * ((w - pad * 2) / items.length) + 8;
    const y = h - pad - barH;
    ctx.fillStyle = "#8b6b43";
    ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = "#1e1c1a";
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.fillText(d.month, x, h - 12);
    ctx.fillText(`₹${Math.round(d.revenue)}`, x, Math.max(14, y - 6));
  });
}

async function loadAnalytics() {
  try {
    const data = await apiFetch("/api/admin/analytics");
    const kpi = document.getElementById("kpiCards");
    kpi.innerHTML = `
      <div class="kpi-card"><span>Total Artworks</span><strong>${data.total_artworks}</strong></div>
      <div class="kpi-card"><span>Gallery Views</span><strong>${data.total_views}</strong></div>
      <div class="kpi-card"><span>Registered Users</span><strong>${data.total_users}</strong></div>
      <div class="kpi-card"><span>Total Revenue</span><strong>${formatINR(data.total_revenue)}</strong></div>
      <div class="kpi-card"><span>Total Orders</span><strong>${data.total_orders}</strong></div>
      <div class="kpi-card"><span>Pending Orders</span><strong>${data.pending_orders}</strong></div>
      <div class="kpi-card"><span>Completed Orders</span><strong>${data.completed_orders}</strong></div>
      <div class="kpi-card"><span>Approved Reviews</span><strong>${data.approved_reviews}</strong></div>
    `;

    drawRevenueChart(data.monthly_revenue || []);

    document.getElementById("popularCategoriesList").innerHTML = (data.popular_categories || []).map(c => `
      <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-soft);">
        <span>${escapeHtml(c.name)}</span>
        <strong class="mono">${c.artworks_count} works • ${c.views} views</strong>
      </div>
    `).join("") || `<p class="muted">No category stats yet.</p>`;

    document.getElementById("topArtworksList").innerHTML = (data.top_artworks || []).map(a => `
      <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-soft);">
        <span>${escapeHtml(a.title)}</span>
        <span class="mono muted">${a.views_count} views • ♥ ${a.likes_count}</span>
      </div>
    `).join("");

    document.getElementById("recentActivityList").innerHTML = (data.recent_activity || []).map(ev => `
      <div style="padding:7px 0;border-bottom:1px solid var(--border-soft);font-size:0.88rem;">
        <strong>${escapeHtml(ev.type)}</strong>: ${escapeHtml(ev.detail)}
        <div class="muted" style="font-size:0.76rem;">${new Date(ev.created_at).toLocaleString("en-IN")}</div>
      </div>
    `).join("") || `<p class="muted">No recent activity.</p>`;
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function loadCategoriesAndArtworks() {
  categories = await apiFetch("/api/categories");
  const artCat = document.getElementById("artCategory");
  const tutCat = document.getElementById("tutCategory");
  const opts = categories.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  artCat.innerHTML = opts;
  tutCat.innerHTML = opts;

  const res = await apiFetch("/api/artworks?limit=100&include_unpublished=true");
  artworksCache = res.items || [];

  const tbody = document.getElementById("adminArtworksBody");
  tbody.innerHTML = artworksCache.map(a => `
    <tr>
      <td>
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="${escapeHtml(resolveMediaUrl(a.image_url))}" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:6px;" />
          <div>
            <strong>${escapeHtml(a.title)}</strong>
            <div class="muted" style="font-size:0.78rem;">${escapeHtml(a.difficulty)} • ${escapeHtml(a.estimated_time)}</div>
          </div>
        </div>
      </td>
      <td>${escapeHtml(a.category_name || "")}</td>
      <td class="mono" style="font-size:0.82rem;">${a.views_count} views<br/>♥ ${a.likes_count}</td>
      <td>
        <span class="badge ${a.is_published ? "badge-success" : "badge-warning"}">${a.is_published ? "Published" : "Draft"}</span>
        ${a.is_featured ? `<span class="badge badge-bronze">Featured</span>` : ""}
      </td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" data-edit-art="${a.id}">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-del-art="${a.id}">Delete</button>
        </div>
      </td>
    </tr>
  `).join("");

  tbody.querySelectorAll("[data-edit-art]").forEach(b => b.addEventListener("click", () => editArtwork(Number(b.dataset.editArt))));
  tbody.querySelectorAll("[data-del-art]").forEach(b => b.addEventListener("click", () => deleteArtwork(Number(b.dataset.delArt))));

  // Populate selects for Grid Config and Tutorials
  const cfgSelect = document.getElementById("cfgArtworkSelect");
  const tutArtSelect = document.getElementById("tutArtworkId");
  cfgSelect.innerHTML = artworksCache.map(a => `<option value="${a.id}">${escapeHtml(a.title)}</option>`).join("");
  tutArtSelect.innerHTML = `<option value="">None</option>` + artworksCache.map(a => `<option value="${a.id}">${escapeHtml(a.title)}</option>`).join("");
  if (artworksCache.length > 0) loadGridConfigForArtwork(artworksCache[0].id);
}

const artForm = document.getElementById("artworkForm");
document.getElementById("newArtworkBtn").addEventListener("click", () => {
  artForm.reset();
  document.getElementById("artEditId").value = "";
  document.getElementById("artFormHeading").textContent = "Upload New Artwork";
  artForm.classList.remove("hidden");
});
document.getElementById("cancelArtworkForm").addEventListener("click", () => artForm.classList.add("hidden"));

function editArtwork(id) {
  const a = artworksCache.find(x => x.id === id);
  if (!a) return;
  document.getElementById("artEditId").value = a.id;
  document.getElementById("artFormHeading").textContent = `Edit: ${a.title}`;
  document.getElementById("artTitle").value = a.title;
  document.getElementById("artCategory").value = a.category_id;
  document.getElementById("artDifficulty").value = a.difficulty;
  document.getElementById("artTime").value = a.estimated_time;
  document.getElementById("artDesc").value = a.description;
  document.getElementById("artPublished").checked = a.is_published;
  document.getElementById("artFeatured").checked = a.is_featured;
  document.getElementById("artGridEnabled").checked = a.grid_enabled;
  artForm.classList.remove("hidden");
  artForm.scrollIntoView({ behavior: "smooth" });
}

async function deleteArtwork(id) {
  if (!confirm("Delete this artwork permanently?")) return;
  try {
    await apiFetch(`/api/artworks/${id}`, { method: "DELETE" });
    showToast("Artwork deleted.", "success");
    await loadCategoriesAndArtworks();
  } catch (err) {
    showToast(err.message, "error");
  }
}

artForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("artEditId").value;
  const fd = new FormData();
  fd.append("title", document.getElementById("artTitle").value);
  fd.append("category_id", document.getElementById("artCategory").value);
  fd.append("difficulty", document.getElementById("artDifficulty").value);
  fd.append("estimated_time", document.getElementById("artTime").value);
  fd.append("description", document.getElementById("artDesc").value);
  fd.append("is_published", document.getElementById("artPublished").checked ? "true" : "false");
  fd.append("is_featured", document.getElementById("artFeatured").checked ? "true" : "false");
  fd.append("grid_enabled", document.getElementById("artGridEnabled").checked ? "true" : "false");

  const mainFile = document.getElementById("artMainImage").files[0];
  if (mainFile) fd.append("image", mainFile);
  for (const f of document.getElementById("artExtraImages").files) {
    fd.append("extra_images", f);
  }

  try {
    if (editId) {
      await apiFetch(`/api/artworks/${editId}`, { method: "PUT", body: fd });
      showToast("Artwork updated!", "success");
    } else {
      if (!mainFile) { showToast("Please select a primary sketch image.", "error"); return; }
      await apiFetch("/api/artworks", { method: "POST", body: fd });
      showToast("Artwork uploaded!", "success");
    }
    artForm.classList.add("hidden");
    await loadCategoriesAndArtworks();
    await loadAnalytics();
  } catch (err) {
    showToast(err.message, "error");
  }
});

// Grid Configuration Preview & Save
async function loadGridConfigForArtwork(artworkId) {
  const art = artworksCache.find(a => a.id === Number(artworkId));
  if (!art) return;
  try {
    const cfg = await apiFetch(`/api/grid/settings/${artworkId}`);
    document.getElementById("cfgRows").value = cfg.rows || 8;
    document.getElementById("cfgCols").value = cfg.cols || 8;
    document.getElementById("cfgColor").value = cfg.grid_color || "#a83c32";
    document.getElementById("cfgOpacity").value = cfg.opacity ?? 0.75;
    document.getElementById("cfgThickness").value = cfg.line_thickness || 1.5;
    document.getElementById("cfgPaper").value = cfg.paper_size || "A4";
    document.getElementById("cfgGridEnabled").checked = art.grid_enabled !== false;
    document.getElementById("cfgDownloadable").checked = art.downloadable_reference !== false;
  } catch { /* ignore */ }
  renderGridConfigPreview(art.image_url);
}

function renderGridConfigPreview(imgUrl) {
  const canvas = document.getElementById("cfgPreviewCanvas");
  const ctx = canvas.getContext("2d");
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const w = 480;
    const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);

    const rows = Number(document.getElementById("cfgRows").value) || 8;
    const cols = Number(document.getElementById("cfgCols").value) || 8;
    ctx.strokeStyle = document.getElementById("cfgColor").value;
    ctx.globalAlpha = Number(document.getElementById("cfgOpacity").value) || 0.75;
    ctx.lineWidth = Number(document.getElementById("cfgThickness").value) || 1.5;
    for (let c = 1; c < cols; c++) {
      ctx.beginPath(); ctx.moveTo((w / cols) * c, 0); ctx.lineTo((w / cols) * c, h); ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, (h / rows) * r); ctx.lineTo(w, (h / rows) * r); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  img.src = resolveMediaUrl(imgUrl);
}

document.getElementById("cfgArtworkSelect").addEventListener("change", (e) => loadGridConfigForArtwork(e.target.value));
["cfgRows", "cfgCols", "cfgColor", "cfgOpacity", "cfgThickness"].forEach(id => {
  document.getElementById(id).addEventListener("input", () => {
    const art = artworksCache.find(a => a.id === Number(document.getElementById("cfgArtworkSelect").value));
    if (art) renderGridConfigPreview(art.image_url);
  });
});

document.getElementById("gridConfigForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = Number(document.getElementById("cfgArtworkSelect").value);
  try {
    await apiFetch(`/api/grid/settings/${id}?as_default=true`, {
      method: "PUT",
      body: {
        rows: Number(document.getElementById("cfgRows").value),
        cols: Number(document.getElementById("cfgCols").value),
        grid_color: document.getElementById("cfgColor").value,
        opacity: Number(document.getElementById("cfgOpacity").value),
        line_thickness: Number(document.getElementById("cfgThickness").value),
        paper_size: document.getElementById("cfgPaper").value,
        grid_enabled: document.getElementById("cfgGridEnabled").checked,
        downloadable_reference: document.getElementById("cfgDownloadable").checked
      }
    });
    showToast("Default grid configuration saved!", "success");
    await loadCategoriesAndArtworks();
  } catch (err) {
    showToast(err.message, "error");
  }
});

// Tutorials Management
async function loadTutorialsAdmin() {
  const res = await apiFetch("/api/tutorials?include_unpublished=true");
  tutorialsCache = res.items || res || [];
  const tbody = document.getElementById("adminTutorialsBody");
  tbody.innerHTML = tutorialsCache.map(t => `
    <tr>
      <td><strong>${escapeHtml(t.title)}</strong></td>
      <td>${escapeHtml(t.category_name || "")}</td>
      <td>${escapeHtml(t.difficulty)}</td>
      <td><span class="badge ${t.is_published ? "badge-success" : "badge-warning"}">${t.is_published ? "Published" : "Draft"}</span></td>
      <td>
        <button type="button" class="btn btn-outline btn-sm" data-edit-tut="${t.id}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" data-del-tut="${t.id}">Delete</button>
      </td>
    </tr>
  `).join("");
  tbody.querySelectorAll("[data-edit-tut]").forEach(b => b.addEventListener("click", () => editTutorial(Number(b.dataset.editTut))));
  tbody.querySelectorAll("[data-del-tut]").forEach(b => b.addEventListener("click", () => deleteTutorial(Number(b.dataset.delTut))));
}

const tutForm = document.getElementById("tutorialForm");
document.getElementById("newTutBtn").addEventListener("click", () => {
  tutForm.reset();
  document.getElementById("tutEditId").value = "";
  tutForm.classList.remove("hidden");
});
document.getElementById("cancelTutForm").addEventListener("click", () => tutForm.classList.add("hidden"));

function editTutorial(id) {
  const t = tutorialsCache.find(x => x.id === id);
  if (!t) return;
  document.getElementById("tutEditId").value = t.id;
  document.getElementById("tutTitle").value = t.title;
  document.getElementById("tutCategory").value = t.category_id || "";
  document.getElementById("tutDifficulty").value = t.difficulty || "Beginner";
  document.getElementById("tutArtworkId").value = t.artwork_id || "";
  document.getElementById("tutVideoUrl").value = t.video_url || "";
  document.getElementById("tutDesc").value = t.description || "";
  document.getElementById("tutPublished").checked = t.is_published;
  document.getElementById("tutGridBased").checked = t.grid_based;
  document.getElementById("tutStepsText").value = (t.steps || []).map(s => `${s.title} | ${s.instruction}`).join("\n");
  tutForm.classList.remove("hidden");
}

async function deleteTutorial(id) {
  if (!confirm("Delete this tutorial?")) return;
  await apiFetch(`/api/tutorials/${id}`, { method: "DELETE" });
  showToast("Tutorial deleted.", "success");
  await loadTutorialsAdmin();
}

tutForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("tutEditId").value;
  const rawSteps = document.getElementById("tutStepsText").value.trim();
  let steps = [];
  if (rawSteps.startsWith("[")) {
    try { steps = JSON.parse(rawSteps); } catch { steps = []; }
  } else if (rawSteps) {
    steps = rawSteps.split("\n").filter(Boolean).map((line, i) => {
      const [title, ...rest] = line.split("|");
      return { step_number: i + 1, title: (title || `Step ${i + 1}`).trim(), instruction: (rest.join("|") || title || "").trim() };
    });
  }

  const fd = new FormData();
  fd.append("title", document.getElementById("tutTitle").value);
  const tutCatVal = document.getElementById("tutCategory").value;
  if (tutCatVal) fd.append("category_id", tutCatVal);
  fd.append("difficulty", document.getElementById("tutDifficulty").value);
  const artId = document.getElementById("tutArtworkId").value;
  if (artId) fd.append("artwork_id", artId);
  const videoUrlVal = document.getElementById("tutVideoUrl").value.trim();
  if (videoUrlVal) fd.append("video_url", videoUrlVal);
  fd.append("description", document.getElementById("tutDesc").value);
  fd.append("is_published", document.getElementById("tutPublished").checked ? "true" : "false");
  fd.append("grid_based", document.getElementById("tutGridBased").checked ? "true" : "false");
  fd.append("steps_json", JSON.stringify(steps));
  const thumb = document.getElementById("tutThumb").files[0];
  if (thumb) fd.append("thumbnail", thumb);

  try {
    if (editId) {
      await apiFetch(`/api/tutorials/${editId}`, { method: "PUT", body: fd });
      showToast("Tutorial updated!", "success");
    } else {
      await apiFetch("/api/tutorials", { method: "POST", body: fd });
      showToast("Tutorial published!", "success");
    }
    tutForm.classList.add("hidden");
    await loadTutorialsAdmin();
  } catch (err) {
    showToast(err.message, "error");
  }
});

// Orders Management
async function loadOrdersAdmin() {
  const wrap = document.getElementById("adminOrdersList");
  const orders = await apiFetch("/api/admin/orders");
  if (orders.length === 0) {
    wrap.innerHTML = `<div class="card card-body"><p class="muted">No portrait orders yet.</p></div>`;
    return;
  }
  wrap.innerHTML = orders.map(o => `
    <div class="card card-body">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div>
          <span class="mono" style="color:var(--accent-bronze);">${escapeHtml(o.order_code)}</span>
          <h3 style="margin:4px 0;">${escapeHtml(o.customer_name)} &bull; ${escapeHtml(o.portrait_type.toUpperCase())} (${o.num_people}p, ${escapeHtml(o.paper_size)})</h3>
          <div class="muted" style="font-size:0.86rem;">
            ${escapeHtml(o.email)} • ${escapeHtml(o.phone)} • Style: ${escapeHtml(o.drawing_style)}
          </div>
          ${o.special_instructions ? `<div class="muted mt-1" style="font-size:0.85rem;">Notes: ${escapeHtml(o.special_instructions)}</div>` : ""}
        </div>
        <div style="text-align:right;">
          <span class="badge ${statusBadgeClass(o.status)}">${escapeHtml(o.status)}</span>
          <div class="muted mt-1" style="font-size:0.82rem;">Payment: ${escapeHtml(o.payment_status || "unpaid")}</div>
        </div>
      </div>

      <div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap;margin-top:14px;">
        ${o.reference_image_url ? `<a href="${escapeHtml(resolveMediaUrl(o.reference_image_url))}" target="_blank"><img src="${escapeHtml(resolveMediaUrl(o.reference_image_url))}" alt="Ref" style="width:70px;height:70px;object-fit:cover;border-radius:8px;border:1px solid var(--border-soft);" /></a>` : ""}
        <div class="form-group" style="margin:0;min-width:200px;">
          <label>Order Status</label>
          <select class="form-control" id="ordStatus-${o.id}">
            ${ORDER_STATUSES.map(s => `<option value="${escapeHtml(s)}" ${o.status === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group" style="margin:0;width:130px;">
          <label>Final Price (₹)</label>
          <input type="number" class="form-control" id="ordPrice-${o.id}" value="${o.final_price || o.estimated_price}" />
        </div>
        <div class="form-group" style="margin:0;flex:1;min-width:180px;">
          <label>Artist Note</label>
          <input type="text" class="form-control" id="ordNote-${o.id}" value="${escapeHtml(o.artist_notes || "")}" placeholder="Update note for customer..." />
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-save-order="${o.id}">Update Order</button>
      </div>
    </div>
  `).join("");

  wrap.querySelectorAll("[data-save-order]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.saveOrder);
      try {
        await apiFetch(`/api/admin/orders/${id}/status`, {
          method: "PUT",
          body: {
            status: document.getElementById(`ordStatus-${id}`).value,
            final_price: Number(document.getElementById(`ordPrice-${id}`).value),
            artist_notes: document.getElementById(`ordNote-${id}`).value
          }
        });
        showToast("Order updated!", "success");
        await Promise.all([loadOrdersAdmin(), loadAnalytics()]);
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

// Reviews Moderation
async function loadReviewsAdmin() {
  const res = await apiFetch("/api/reviews?include_all=true");
  const list = res.items || [];
  const tbody = document.getElementById("adminReviewsBody");
  tbody.innerHTML = list.map(r => `
    <tr>
      <td><strong>${escapeHtml(r.customer_name)}</strong></td>
      <td class="stars">${"★".repeat(r.rating)}</td>
      <td style="max-width:340px;">${escapeHtml(r.comment)}</td>
      <td>
        <span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span>
        ${r.is_featured ? `<span class="badge badge-bronze">Featured</span>` : ""}
      </td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" data-rev-act="approved" data-rev-id="${r.id}">Approve</button>
          <button type="button" class="btn btn-danger btn-sm" data-rev-act="rejected" data-rev-id="${r.id}">Reject</button>
          <button type="button" class="btn btn-accent btn-sm" data-rev-feat="${r.id}" data-cur="${r.is_featured ? 1 : 0}">${r.is_featured ? "Unfeature" : "Feature"}</button>
        </div>
      </td>
    </tr>
  `).join("");

  tbody.querySelectorAll("[data-rev-act]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await apiFetch(`/api/admin/reviews/${btn.dataset.revId}/approve`, {
        method: "PUT",
        body: { status: btn.dataset.revAct }
      });
      showToast(`Review ${btn.dataset.revAct}.`, "success");
      await loadReviewsAdmin();
    });
  });

  tbody.querySelectorAll("[data-rev-feat]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const nextFeat = btn.dataset.cur !== "1";
      await apiFetch(`/api/admin/reviews/${btn.dataset.revFeat}/approve`, {
        method: "PUT",
        body: { status: "approved", is_featured: nextFeat }
      });
      await loadReviewsAdmin();
    });
  });
}

// Artist Profile & Pricing
async function loadArtistProfileAdmin() {
  const p = await apiFetch("/api/artist/profile");
  document.getElementById("apName").value = p.artist_name || "Dhiru Art";
  document.getElementById("apExp").value = p.experience_years || 6;
  document.getElementById("apPhone").value = p.contact_number || "9881736179";
  document.getElementById("apEmail").value = p.email || "";
  document.getElementById("apIgHandle").value = p.instagram_handle || "@dhiru_art_03";
  document.getElementById("apIgUrl").value = p.instagram_url || "https://instagram.com/dhiru_art_03";
  document.getElementById("apSpecs").value = p.specializations || "";
  document.getElementById("apBio").value = p.bio || "";
  document.getElementById("apPortfolio").value = p.portfolio_description || "";

  if (p.pricing_config?.base_prices) {
    document.getElementById("priceSingleCfg").value = p.pricing_config.base_prices.single || 1499;
    document.getElementById("priceCoupleCfg").value = p.pricing_config.base_prices.couple || 2499;
    document.getElementById("priceGroupCfg").value = p.pricing_config.base_prices.group || 3499;
    document.getElementById("priceExtraPersonCfg").value = p.pricing_config.extra_person_fee || 700;
  }
}

document.getElementById("artistProfileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData();
  fd.append("artist_name", document.getElementById("apName").value);
  fd.append("experience_years", document.getElementById("apExp").value || "6");
  fd.append("contact_number", document.getElementById("apPhone").value);
  fd.append("email", document.getElementById("apEmail").value);
  fd.append("instagram_handle", document.getElementById("apIgHandle").value);
  fd.append("instagram_url", document.getElementById("apIgUrl").value);
  fd.append("specializations", document.getElementById("apSpecs").value);
  fd.append("bio", document.getElementById("apBio").value);
  fd.append("portfolio_description", document.getElementById("apPortfolio").value);
  fd.append("pricing_config_json", JSON.stringify({
    base_prices: {
      single: Number(document.getElementById("priceSingleCfg").value),
      couple: Number(document.getElementById("priceCoupleCfg").value),
      group: Number(document.getElementById("priceGroupCfg").value)
    },
    extra_person_fee: Number(document.getElementById("priceExtraPersonCfg").value),
    paper_multipliers: { A4: 1.0, A3: 1.35, A2: 1.8, A1: 2.4, A0: 3.1 }
  }));
  const photo = document.getElementById("apPhoto").files[0];
  if (photo) fd.append("profile_photo", photo);

  try {
    await apiFetch("/api/admin/profile", { method: "PUT", body: fd });
    showToast("Artist profile & portrait pricing saved!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
});

document.getElementById("refreshAnalyticsBtn").addEventListener("click", loadAnalytics);

async function init() {
  const ok = await checkAdminAccess();
  if (!ok) return;
  await Promise.all([
    loadAnalytics(),
    loadCategoriesAndArtworks(),
    loadTutorialsAdmin(),
    loadOrdersAdmin(),
    loadReviewsAdmin(),
    loadArtistProfileAdmin()
  ]);
}

init();
