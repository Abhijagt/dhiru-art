/* ==========================================================================
   DHIRU ART – Shared API Client, Auth Store & UI Components
   ========================================================================== */

import { I18n } from "./i18n.js";

export { I18n };

const API_BASE = (() => {
  if (window.DHIRU_API_BASE) return window.DHIRU_API_BASE;
  const host = window.location.hostname || "127.0.0.1";
  const protocol = window.location.protocol.startsWith("http") ? window.location.protocol : "http:";
  // If running a separate local frontend server (5500/3000) or file://, call local backend on :8000
  if (window.location.protocol === "file:" || window.location.port === "5500" || window.location.port === "3000") {
    return `${protocol}//${host}:8000`;
  }
  // On FastAPI (:8000) or production hosts (e.g. Vercel), use same origin
  return "";
})();

const TOKEN_KEY = "dhiru_art_token";
const USER_KEY = "dhiru_art_user";

export const Auth = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY);
  },
  getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
  isArtistOrAdmin() {
    const u = this.getUser();
    return u && (u.role === "artist" || u.role === "admin");
  }
};

export function resolveMediaUrl(path) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:") || path.startsWith("blob:")) {
    return path;
  }
  if (path.startsWith("/")) return `${API_BASE}${path}`;
  return `${API_BASE}/${path}`;
}

export async function apiFetch(endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = Auth.getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && typeof options.body === "object" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  if (res.status === 401) {
    // Only clear if token existed and failed auth
    if (token && !endpoint.includes("/api/auth/login")) {
      Auth.clearSession();
    }
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || data.message || `Request failed (${res.status})`);
    }
    return data;
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res;
}

export function showToast(message, type = "info") {
  let container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    toast.style.transition = "0.2s ease";
    setTimeout(() => toast.remove(), 220);
  }, 3600);
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(num);
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function statusBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (["completed", "delivered", "payment completed", "approved"].includes(s)) return "badge-success";
  if (["cancelled", "rejected", "failed"].includes(s)) return "badge-danger";
  if (["payment pending", "awaiting artist approval", "pending"].includes(s)) return "badge-warning";
  return "badge-bronze";
}

export const BRAND_LOGO_SVG = `
<svg class="brand-logo" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="4" y="4" width="56" height="56" rx="14" fill="#1E1C1A"/>
  <rect x="10" y="10" width="44" height="44" rx="9" stroke="#C6A477" stroke-width="1.2" stroke-dasharray="4 3"/>
  <path d="M22 44L41 19L45 22L26 47L19 49L22 44Z" fill="#FAF7F2"/>
  <path d="M38 23L42 26" stroke="#8B6B43" stroke-width="2" stroke-linecap="round"/>
  <circle cx="24" cy="23" r="4.5" stroke="#C6A477" stroke-width="1.5"/>
</svg>`;

let _currentActivePage = "";

export function renderHeader(activePage = "") {
  _currentActivePage = activePage;
  const header = document.getElementById("siteHeader");
  if (!header) return;
  const user = Auth.getUser();
  const isArtist = Auth.isArtistOrAdmin();
  const lang = I18n.getLang();

  const links = [
    { href: "index.html", label: I18n.t("nav_home"), id: "home" },
    { href: "gallery.html", label: I18n.t("nav_gallery"), id: "gallery" },
    { href: "grid-studio.html", label: I18n.t("nav_grid"), id: "grid" },
    { href: "tutorials.html", label: I18n.t("nav_tutorials"), id: "tutorials" },
    { href: "booking.html", label: I18n.t("nav_booking"), id: "booking" },
    { href: "artist.html", label: I18n.t("nav_artist"), id: "artist" }
  ];

  header.className = "navbar";
  header.innerHTML = `
    <div class="container nav-inner">
      <a href="index.html" class="brand">
        ${BRAND_LOGO_SVG}
        <span class="brand-text">
          <span class="brand-name">Dhiru Art</span>
          <span class="brand-tag">${escapeHtml(I18n.t("brand_tag"))}</span>
        </span>
      </a>

      <nav class="nav-links" id="mainNavLinks">
        ${links.map(l => `<a href="${l.href}" class="${activePage === l.id ? "active" : ""}">${escapeHtml(l.label)}</a>`).join("")}
        ${isArtist ? `<a href="admin.html" class="${activePage === "admin" ? "active" : ""}">${escapeHtml(I18n.t("nav_admin"))}</a>` : ""}
        <div class="nav-mobile-lang">
          <label for="mobileLangSelect" style="font-size:0.8rem;color:var(--charcoal-400);">Language</label>
          <select id="mobileLangSelect" class="lang-select" aria-label="Language">
            <option value="en" ${lang === "en" ? "selected" : ""}>English</option>
            <option value="hi" ${lang === "hi" ? "selected" : ""}>हिन्दी (Hindi)</option>
            <option value="mr" ${lang === "mr" ? "selected" : ""}>मराठी (Marathi)</option>
          </select>
        </div>
      </nav>

      <div class="nav-actions">
        <select id="headerLangSelect" class="lang-select lang-desktop" aria-label="Select Language" title="Language">
          <option value="en" ${lang === "en" ? "selected" : ""}>EN</option>
          <option value="hi" ${lang === "hi" ? "selected" : ""}>हिन्दी</option>
          <option value="mr" ${lang === "mr" ? "selected" : ""}>मराठी</option>
        </select>
        ${user
          ? `<a href="account.html" class="btn btn-outline btn-sm">${escapeHtml(user.full_name.split(" ")[0])} &bull; ${escapeHtml(I18n.t("btn_account"))}</a>`
          : `<a href="account.html" class="btn btn-outline btn-sm">${escapeHtml(I18n.t("btn_signin"))}</a>`
        }
        <a href="booking.html" class="btn btn-primary btn-sm hide-xs">${escapeHtml(I18n.t("btn_book_portrait"))}</a>
        <button class="nav-toggle" id="navToggleBtn" aria-label="Toggle Menu">&#9776;</button>
      </div>
    </div>
  `;

  const toggle = document.getElementById("navToggleBtn");
  const nav = document.getElementById("mainNavLinks");
  if (toggle && nav) {
    toggle.addEventListener("click", () => nav.classList.toggle("open"));
  }

  ["headerLangSelect", "mobileLangSelect"].forEach(selId => {
    const sel = document.getElementById(selId);
    if (sel) {
      sel.addEventListener("change", (e) => I18n.setLang(e.target.value));
    }
  });

  I18n.applyTranslations();
}

export function renderFooter() {
  const footer = document.getElementById("siteFooter");
  if (!footer) return;
  footer.className = "footer";
  footer.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="brand" style="margin-bottom: 14px;">
            ${BRAND_LOGO_SVG}
            <span class="brand-text">
              <span class="brand-name" style="color:#fff;">Dhiru Art</span>
              <span class="brand-tag">${escapeHtml(I18n.t("brand_tag"))}</span>
            </span>
          </div>
          <p style="font-size:0.9rem;max-width:34ch;">
            Handcrafted graphite, charcoal, and realistic portraits alongside an interactive grid drawing studio for aspiring artists.
          </p>
        </div>

        <div>
          <h4>${escapeHtml(I18n.t("footer_explore"))}</h4>
          <ul>
            <li><a href="gallery.html">${escapeHtml(I18n.t("nav_gallery"))}</a></li>
            <li><a href="grid-studio.html">${escapeHtml(I18n.t("nav_grid"))}</a></li>
            <li><a href="tutorials.html">${escapeHtml(I18n.t("nav_tutorials"))}</a></li>
            <li><a href="artist.html">${escapeHtml(I18n.t("nav_artist"))}</a></li>
          </ul>
        </div>

        <div>
          <h4>${escapeHtml(I18n.t("footer_commissions"))}</h4>
          <ul>
            <li><a href="booking.html?type=single">${escapeHtml(I18n.t("tier_single"))}</a></li>
            <li><a href="booking.html?type=couple">${escapeHtml(I18n.t("tier_couple"))}</a></li>
            <li><a href="booking.html?type=group">${escapeHtml(I18n.t("tier_group"))}</a></li>
            <li><a href="account.html">Track Your Order</a></li>
          </ul>
        </div>

        <div>
          <h4>${escapeHtml(I18n.t("footer_connect"))}</h4>
          <ul>
            <li>Instagram: <a href="https://instagram.com/dhiru_art_03" target="_blank" rel="noopener">@dhiru_art_03</a></li>
            <li>Phone: <a href="tel:9881736179">+91 9881736179</a></li>
            <li><a href="https://wa.me/919881736179?text=Hello%20Dhiru%20Art%2C%20I%20would%20like%20to%20inquire%20about%20a%20custom%20portrait." target="_blank" rel="noopener">Chat on WhatsApp</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>&copy; ${new Date().getFullYear()} Dhiru Art. All sketches &amp; portraits crafted with care.</span>
        <span>Instagram: @dhiru_art_03 &bull; Contact: 9881736179</span>
      </div>
    </div>
  `;
}

if (!window.__dhiruLangListenerAttached) {
  window.__dhiruLangListenerAttached = true;
  window.addEventListener("dhiru:langchange", () => {
    renderHeader(_currentActivePage);
    renderFooter();
  });

  // Register PWA manifest & Service Worker on every page for mobile/desktop app installation
  if (!document.querySelector('link[rel="manifest"]')) {
    const manifestLink = document.createElement("link");
    manifestLink.rel = "manifest";
    manifestLink.href = "/manifest.webmanifest";
    document.head.appendChild(manifestLink);
  }
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}

export function buildArtworkCard(art, onAction) {
  const card = document.createElement("article");
  card.className = "card";
  const imgUrl = resolveMediaUrl(art.image_url);
  const created = art.creation_date ? new Date(art.creation_date).toLocaleDateString("en-IN", { year: "numeric", month: "short" }) : "";

  card.innerHTML = `
    <a href="artwork.html?id=${art.id}" class="art-card-media">
      <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(art.title)}" loading="lazy" />
      <div class="art-badges">
        <span class="badge">${escapeHtml(art.category_name || "Sketch")}</span>
        ${art.grid_enabled ? `<span class="badge badge-dark">Grid Ready</span>` : ""}
      </div>
    </a>
    <div class="card-body">
      <h3 style="font-size:1.3rem;margin-bottom:4px;">
        <a href="artwork.html?id=${art.id}">${escapeHtml(art.title)}</a>
      </h3>
      <p class="muted" style="font-size:0.86rem;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
        ${escapeHtml(art.description)}
      </p>
      <div class="art-meta">
        <span>${escapeHtml(art.difficulty || "Intermediate")}</span>
        <span>&bull; ${escapeHtml(art.estimated_time || "6 hrs")}</span>
        ${created ? `<span>&bull; ${escapeHtml(created)}</span>` : ""}
      </div>
      <div class="art-actions">
        <a href="artwork.html?id=${art.id}" class="btn btn-outline btn-sm">View Details</a>
        <div class="art-action-icons">
          <button type="button" class="btn-icon ${art.is_liked ? "liked" : ""}" data-like="${art.id}" title="Like artwork" aria-label="Like artwork">
            &#9829; <span style="font-size:0.72rem;margin-left:2px;">${art.likes_count || 0}</span>
          </button>
          <button type="button" class="btn-icon ${art.is_favourited ? "active" : ""}" data-fav="${art.id}" title="Save to favourites" aria-label="Favourite artwork">
            &#9733;
          </button>
        </div>
      </div>
    </div>
  `;

  const likeBtn = card.querySelector("[data-like]");
  const favBtn = card.querySelector("[data-fav]");
  if (likeBtn) {
    likeBtn.addEventListener("click", () => handleArtworkToggle(art.id, "like", likeBtn, onAction));
  }
  if (favBtn) {
    favBtn.addEventListener("click", () => handleArtworkToggle(art.id, "favourite", favBtn, onAction));
  }
  return card;
}

export async function handleArtworkToggle(artworkId, action, btn, callback) {
  if (!Auth.getToken()) {
    showToast("Please sign in from Account to like or save drawings.", "info");
    return;
  }
  try {
    const res = await apiFetch(`/api/artworks/${artworkId}/${action}`, { method: "POST" });
    if (action === "like") {
      btn.classList.toggle("liked", res.liked);
      btn.innerHTML = `&#9829; <span style="font-size:0.72rem;margin-left:2px;">${res.likes_count}</span>`;
    } else {
      btn.classList.toggle("active", res.favourited);
      showToast(res.favourited ? "Saved to your favourites." : "Removed from favourites.", "success");
    }
    if (callback) callback(res);
  } catch (err) {
    showToast(err.message, "error");
  }
}
