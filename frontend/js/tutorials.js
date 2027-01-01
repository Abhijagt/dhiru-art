import { renderHeader, renderFooter, apiFetch, resolveMediaUrl, escapeHtml, showToast, Auth } from "./api.js";

renderHeader("tutorials");
renderFooter();

const grid = document.getElementById("tutorialsGrid");
const catFilter = document.getElementById("tutCategoryFilter");
const diffFilter = document.getElementById("tutDifficultyFilter");
const gridOnlyCheck = document.getElementById("tutGridOnly");
const modal = document.getElementById("tutorialModal");

let allTutorials = [];

function toEmbedVideo(url) {
  if (!url) return "";
  if (url.includes("youtube.com/watch?v=")) {
    const id = new URL(url).searchParams.get("v");
    return `<iframe width="100%" height="360" style="border-radius:12px;border:none;" src="https://www.youtube.com/embed/${escapeHtml(id)}" allowfullscreen></iframe>`;
  }
  if (url.includes("youtu.be/")) {
    const id = url.split("youtu.be/")[1].split("?")[0];
    return `<iframe width="100%" height="360" style="border-radius:12px;border:none;" src="https://www.youtube.com/embed/${escapeHtml(id)}" allowfullscreen></iframe>`;
  }
  if (url.match(/\.(mp4|webm|ogg)$/i) || url.startsWith("/uploads/")) {
    return `<video controls style="width:100%;max-height:380px;border-radius:12px;background:#000;" src="${escapeHtml(resolveMediaUrl(url))}"></video>`;
  }
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Open External Tutorial Video &rarr;</a>`;
}

async function openTutorialModal(tutId) {
  try {
    const t = await apiFetch(`/api/tutorials/${tutId}`);
    document.getElementById("modalTutMeta").textContent = `${t.category_name || "Technique"} • ${t.difficulty || "Beginner"}`;
    document.getElementById("modalTutTitle").textContent = t.title;
    document.getElementById("modalTutDesc").textContent = t.description || "";
    document.getElementById("modalTutVideo").innerHTML = toEmbedVideo(t.video_url);

    const artBtnWrap = document.getElementById("modalTutArtworkBtn");
    artBtnWrap.innerHTML = t.artwork_id
      ? `<a href="grid-studio.html?artwork_id=${t.artwork_id}" class="btn btn-accent btn-sm">Practice Linked Sketch in Grid Studio</a>`
      : "";

    const stepsWrap = document.getElementById("modalTutSteps");
    const steps = t.steps || [];
    if (steps.length === 0) {
      stepsWrap.innerHTML = `<p class="muted">No individual step cards added yet.</p>`;
    } else {
      stepsWrap.innerHTML = steps.map(s => `
        <div class="tutorial-step-card" style="${s.image_url ? "" : "grid-template-columns:1fr;"}">
          ${s.image_url ? `<img src="${escapeHtml(resolveMediaUrl(s.image_url))}" alt="Step ${s.step_number}" style="border-radius:8px;width:100%;aspect-ratio:4/3;object-fit:cover;" />` : ""}
          <div>
            <span class="mono" style="font-size:0.78rem;color:var(--accent-bronze);">STEP ${s.step_number}</span>
            <h4 style="margin:4px 0 6px;">${escapeHtml(s.title)}</h4>
            <p style="margin:0;font-size:0.92rem;color:var(--charcoal-600);">${escapeHtml(s.instruction)}</p>
          </div>
        </div>
      `).join("");
    }

    if (Auth.getToken()) {
      apiFetch("/api/users/me/progress", {
        method: "PUT",
        body: { tutorial_id: t.id, progress_percent: 100, notes: `Viewed tutorial: ${t.title}` }
      }).catch(() => {});
    }

    modal.classList.add("open");
  } catch (err) {
    showToast(err.message, "error");
  }
}

document.getElementById("closeTutModalBtn").addEventListener("click", () => modal.classList.remove("open"));
modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });

function renderTutorials() {
  const cat = catFilter.value;
  const diff = diffFilter.value;
  const gridOnly = gridOnlyCheck.checked;

  const filtered = allTutorials.filter(t => {
    if (cat && t.category_slug !== cat) return false;
    if (diff && t.difficulty !== diff) return false;
    if (gridOnly && !t.grid_based) return false;
    return true;
  });

  grid.innerHTML = "";
  if (filtered.length === 0) {
    grid.innerHTML = `<div class="card card-body" style="grid-column:1/-1;"><p class="muted">No tutorials match these filters.</p></div>`;
    return;
  }

  const FALLBACK_THUMB = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 400'%3E%3Crect width='640' height='400' fill='%23f2ebe0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%238b6b43' font-family='Georgia,serif' font-size='28'%3EDhiru Art Tutorial%3C/text%3E%3C/svg%3E";

  filtered.forEach(t => {
    const card = document.createElement("article");
    card.className = "card";
    const thumbSrc = t.thumbnail_url ? resolveMediaUrl(t.thumbnail_url) : FALLBACK_THUMB;
    card.innerHTML = `
      <div class="art-card-media" style="aspect-ratio:16/10;">
        <img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(t.title)}" />
        <div class="art-badges">
          <span class="badge">${escapeHtml(t.difficulty || "Beginner")}</span>
          ${t.grid_based ? `<span class="badge badge-dark">Grid Lesson</span>` : ""}
        </div>
      </div>
      <div class="card-body">
        <span class="eyebrow" style="margin-bottom:6px;">${escapeHtml(t.category_name || "Drawing Guide")}</span>
        <h3 style="font-size:1.3rem;">${escapeHtml(t.title)}</h3>
        <p class="muted" style="font-size:0.88rem;">${escapeHtml(t.description)}</p>
        <div class="art-actions">
          <span class="muted" style="font-size:0.8rem;">${(t.steps || []).length} steps</span>
          <button type="button" class="btn btn-primary btn-sm" data-open-tut="${t.id}">Open Lesson</button>
        </div>
      </div>
    `;
    card.querySelector("[data-open-tut]").addEventListener("click", () => openTutorialModal(t.id));
    grid.appendChild(card);
  });
}

async function init() {
  try {
    const [cats, tuts] = await Promise.all([
      apiFetch("/api/categories"),
      apiFetch("/api/tutorials")
    ]);
    cats.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.slug;
      opt.textContent = c.name;
      catFilter.appendChild(opt);
    });
    allTutorials = tuts.items || tuts || [];
    renderTutorials();

    const openId = new URLSearchParams(window.location.search).get("id");
    if (openId) openTutorialModal(Number(openId));
  } catch (err) {
    grid.innerHTML = `<p class="muted">Failed to load tutorials: ${escapeHtml(err.message)}</p>`;
  }
}

catFilter.addEventListener("change", renderTutorials);
diffFilter.addEventListener("change", renderTutorials);
gridOnlyCheck.addEventListener("change", renderTutorials);

init();
