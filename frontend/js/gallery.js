import { renderHeader, renderFooter, apiFetch, buildArtworkCard, escapeHtml } from "./api.js";

renderHeader("gallery");
renderFooter();

const params = new URLSearchParams(window.location.search);
let state = {
  search: params.get("search") || "",
  category: params.get("category") || "",
  difficulty: params.get("difficulty") || "",
  sort: params.get("sort") || "newest",
  page: Number(params.get("page") || 1),
  limit: 9
};

const searchInput = document.getElementById("searchInput");
const difficultySelect = document.getElementById("difficultySelect");
const sortSelect = document.getElementById("sortSelect");
const categoryChips = document.getElementById("categoryChips");
const galleryGrid = document.getElementById("galleryGrid");
const paginationWrap = document.getElementById("paginationWrap");
const galleryStatus = document.getElementById("galleryStatus");

searchInput.value = state.search;
difficultySelect.value = state.difficulty;
sortSelect.value = state.sort;

async function loadCategories() {
  try {
    const cats = await apiFetch("/api/categories");
    const allChip = `<button type="button" class="chip ${!state.category ? "active" : ""}" data-cat="">All Categories</button>`;
    const catBtns = cats.map(c =>
      `<button type="button" class="chip ${state.category === c.slug ? "active" : ""}" data-cat="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</button>`
    ).join("");
    categoryChips.innerHTML = allChip + catBtns;

    categoryChips.querySelectorAll(".chip").forEach(btn => {
      btn.addEventListener("click", () => {
        state.category = btn.dataset.cat;
        state.page = 1;
        categoryChips.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
        btn.classList.add("active");
        loadArtworks();
      });
    });
  } catch (err) {
    console.error(err);
  }
}

async function loadArtworks() {
  galleryGrid.innerHTML = `<div class="loader"></div>`;
  const qs = new URLSearchParams({
    page: String(state.page),
    limit: String(state.limit),
    sort: state.sort
  });
  if (state.search.trim()) qs.set("search", state.search.trim());
  if (state.category) qs.set("category", state.category);
  if (state.difficulty) qs.set("difficulty", state.difficulty);

  try {
    const res = await apiFetch(`/api/artworks?${qs.toString()}`);
    const items = res.items || [];
    galleryStatus.textContent = `Showing ${items.length} of ${res.total || 0} sketches`;
    galleryGrid.innerHTML = "";

    if (items.length === 0) {
      galleryGrid.innerHTML = `
        <div class="card" style="grid-column:1/-1;padding:36px;text-align:center;">
          <h3>No matching sketches found</h3>
          <p class="muted">Try clearing your search or switching category filters.</p>
        </div>
      `;
    } else {
      items.forEach(art => galleryGrid.appendChild(buildArtworkCard(art)));
    }
    renderPagination(res.total || 0, res.pages || 1);
  } catch (err) {
    galleryGrid.innerHTML = `<p class="muted">Unable to load artworks: ${escapeHtml(err.message)}</p>`;
  }
}

function renderPagination(total, pages) {
  paginationWrap.innerHTML = "";
  if (pages <= 1) return;

  const prev = document.createElement("button");
  prev.className = "btn btn-outline btn-sm";
  prev.textContent = "Previous";
  prev.disabled = state.page <= 1;
  prev.onclick = () => { state.page--; loadArtworks(); window.scrollTo({ top: 0, behavior: "smooth" }); };
  paginationWrap.appendChild(prev);

  for (let p = 1; p <= pages; p++) {
    const btn = document.createElement("button");
    btn.className = `btn btn-sm ${p === state.page ? "btn-primary" : "btn-outline"}`;
    btn.textContent = String(p);
    btn.onclick = () => { state.page = p; loadArtworks(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    paginationWrap.appendChild(btn);
  }

  const next = document.createElement("button");
  next.className = "btn btn-outline btn-sm";
  next.textContent = "Next";
  next.disabled = state.page >= pages;
  next.onclick = () => { state.page++; loadArtworks(); window.scrollTo({ top: 0, behavior: "smooth" }); };
  paginationWrap.appendChild(next);
}

let searchTimer;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.search = searchInput.value;
    state.page = 1;
    loadArtworks();
  }, 260);
});

difficultySelect.addEventListener("change", () => {
  state.difficulty = difficultySelect.value;
  state.page = 1;
  loadArtworks();
});

sortSelect.addEventListener("change", () => {
  state.sort = sortSelect.value;
  state.page = 1;
  loadArtworks();
});

document.getElementById("resetFiltersBtn").addEventListener("click", () => {
  state = { search: "", category: "", difficulty: "", sort: "newest", page: 1, limit: 9 };
  searchInput.value = "";
  difficultySelect.value = "";
  sortSelect.value = "newest";
  loadCategories();
  loadArtworks();
});

loadCategories();
loadArtworks();
