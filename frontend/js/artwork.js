import {
  renderHeader, renderFooter, apiFetch, resolveMediaUrl,
  escapeHtml, buildArtworkCard, handleArtworkToggle
} from "./api.js";

renderHeader("gallery");
renderFooter();

const params = new URLSearchParams(window.location.search);
const artworkId = params.get("id");
const container = document.getElementById("artworkContainer");
const relatedGrid = document.getElementById("relatedGrid");

async function loadArtworkDetails() {
  if (!artworkId) {
    container.innerHTML = `<div class="card card-body"><h2>Artwork not specified</h2><a href="gallery.html" class="btn btn-primary mt-2">Browse Gallery</a></div>`;
    return;
  }

  try {
    const art = await apiFetch(`/api/artworks/${artworkId}`);
    document.title = `${art.title} – Dhiru Art`;

    const allImages = [art.image_url, ...(art.extra_images || [])].filter(Boolean);
    const createdStr = art.creation_date ? new Date(art.creation_date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "Studio Archive";

    container.innerHTML = `
      <div class="grid-2" style="align-items:start;">
        <div>
          <div class="card" style="padding:14px;">
            <img id="mainPreviewImg" src="${escapeHtml(resolveMediaUrl(allImages[0]))}" alt="${escapeHtml(art.title)}" style="width:100%;border-radius:10px;max-height:640px;object-fit:contain;background:var(--bg-beige);" />
          </div>
          ${allImages.length > 1 ? `
            <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;">
              ${allImages.map((img, i) => `
                <img src="${escapeHtml(resolveMediaUrl(img))}" data-thumb="${escapeHtml(resolveMediaUrl(img))}" alt="View ${i + 1}"
                     style="width:76px;height:76px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid ${i === 0 ? "var(--charcoal-900)" : "transparent"};" />
              `).join("")}
            </div>
          ` : ""}
        </div>

        <div class="card">
          <div class="card-body" style="padding:30px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <span class="badge badge-bronze">${escapeHtml(art.category_name || "Sketch")}</span>
              <div style="display:flex;gap:8px;">
                <button type="button" id="detailLikeBtn" class="btn-icon ${art.is_liked ? "liked" : ""}" title="Like">
                  &#9829; <span style="font-size:0.74rem;margin-left:2px;">${art.likes_count || 0}</span>
                </button>
                <button type="button" id="detailFavBtn" class="btn-icon ${art.is_favourited ? "active" : ""}" title="Favourite">
                  &#9733;
                </button>
              </div>
            </div>

            <h1 style="font-size:clamp(2rem,3.5vw,2.8rem);margin-top:14px;">${escapeHtml(art.title)}</h1>
            <p class="lead" style="font-size:1rem;">${escapeHtml(art.description)}</p>

            <div class="grid-2 mt-3" style="gap:12px;">
              <div style="background:var(--bg-cream);padding:12px 14px;border-radius:10px;">
                <div class="muted" style="font-size:0.76rem;text-transform:uppercase;">Difficulty</div>
                <strong>${escapeHtml(art.difficulty || "Intermediate")}</strong>
              </div>
              <div style="background:var(--bg-cream);padding:12px 14px;border-radius:10px;">
                <div class="muted" style="font-size:0.76rem;text-transform:uppercase;">Estimated Time</div>
                <strong>${escapeHtml(art.estimated_time || "6 hours")}</strong>
              </div>
              <div style="background:var(--bg-cream);padding:12px 14px;border-radius:10px;">
                <div class="muted" style="font-size:0.76rem;text-transform:uppercase;">Created</div>
                <strong>${escapeHtml(createdStr)}</strong>
              </div>
              <div style="background:var(--bg-cream);padding:12px 14px;border-radius:10px;">
                <div class="muted" style="font-size:0.76rem;text-transform:uppercase;">Views &amp; Grid</div>
                <strong>${art.views_count || 0} views &bull; ${art.grid_enabled ? "Grid Available" : "View Only"}</strong>
              </div>
            </div>

            <div class="mt-3" style="display:flex;flex-direction:column;gap:12px;">
              ${art.grid_enabled
                ? `<a href="grid-studio.html?artwork_id=${art.id}" class="btn btn-accent" style="padding:15px 24px;font-size:0.98rem;">
                    LEARN THIS DRAWING USING GRID
                   </a>`
                : `<button class="btn btn-outline" disabled>Grid Learning Disabled for This Piece</button>`
              }

              ${art.tutorial
                ? `<a href="tutorials.html?id=${art.tutorial.id}" class="btn btn-primary">
                    Watch / Read Tutorial: ${escapeHtml(art.tutorial.title)}
                   </a>`
                : `<div class="muted" style="font-size:0.86rem;padding:10px 14px;background:var(--bg-cream);border-radius:8px;">
                    Step-by-step video tutorial: Coming soon — use the Grid Studio above to practice proportions immediately.
                   </div>`
              }

              <a href="booking.html" class="btn btn-outline">Commission a Similar Custom Portrait</a>
            </div>
          </div>
        </div>
      </div>
    `;

    document.querySelectorAll("[data-thumb]").forEach(thumb => {
      thumb.addEventListener("click", () => {
        document.getElementById("mainPreviewImg").src = thumb.dataset.thumb;
        document.querySelectorAll("[data-thumb]").forEach(t => t.style.borderColor = "transparent");
        thumb.style.borderColor = "var(--charcoal-900)";
      });
    });

    const likeBtn = document.getElementById("detailLikeBtn");
    const favBtn = document.getElementById("detailFavBtn");
    likeBtn.addEventListener("click", () => handleArtworkToggle(art.id, "like", likeBtn));
    favBtn.addEventListener("click", () => handleArtworkToggle(art.id, "favourite", favBtn));

    // Related artworks
    relatedGrid.innerHTML = "";
    const related = art.related || [];
    if (related.length === 0) {
      relatedGrid.innerHTML = `<p class="muted">No related artworks in this category yet.</p>`;
    } else {
      related.forEach(r => relatedGrid.appendChild(buildArtworkCard(r)));
    }
  } catch (err) {
    container.innerHTML = `<div class="card card-body"><h3>Could not load artwork</h3><p class="muted">${escapeHtml(err.message)}</p></div>`;
  }
}

loadArtworkDetails();
