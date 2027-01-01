import {
  renderHeader, renderFooter, apiFetch, buildArtworkCard,
  resolveMediaUrl, escapeHtml, formatINR
} from "./api.js";

renderHeader("home");
renderFooter();

async function loadHomeData() {
  try {
    const [profileRes, featuredRes, popularRes, categoriesRes, reviewsRes] = await Promise.all([
      apiFetch("/api/artist/profile"),
      apiFetch("/api/artworks?featured=true&sort=recently_updated&limit=6"),
      apiFetch("/api/artworks?sort=most_liked&limit=3"),
      apiFetch("/api/categories"),
      apiFetch("/api/reviews?limit=3")
    ]);

    // Artist intro & stats
    if (profileRes) {
      document.getElementById("homeArtistName").textContent = profileRes.artist_name || "Dhiru Art";
      if (profileRes.bio) document.getElementById("homeArtistBio").textContent = profileRes.bio;
      if (profileRes.profile_photo_url) {
        document.getElementById("homeArtistPhoto").src = resolveMediaUrl(profileRes.profile_photo_url);
      }
      if (profileRes.stats) {
        document.getElementById("statArtworks").textContent = `${profileRes.stats.total_artworks}+`;
        document.getElementById("statViews").textContent = `${profileRes.stats.total_views}`;
        if (profileRes.stats.average_rating) {
          document.getElementById("statRating").textContent = `${profileRes.stats.average_rating}★`;
        }
      }
      const specsWrap = document.getElementById("homeArtistSpecs");
      const specs = (profileRes.specializations || "Graphite Portraits, Charcoal Realism, Couple Art, Grid Method").split(",");
      specsWrap.innerHTML = specs.map(s => `<span class="badge badge-bronze">${escapeHtml(s.trim())}</span>`).join("");

      if (profileRes.pricing_config?.base_prices) {
        const bp = profileRes.pricing_config.base_prices;
        if (bp.single) document.getElementById("priceSingle").textContent = `From ${formatINR(bp.single)}`;
        if (bp.couple) document.getElementById("priceCouple").textContent = `From ${formatINR(bp.couple)}`;
        if (bp.group) document.getElementById("priceGroup").textContent = `From ${formatINR(bp.group)}`;
      }
    }

    // Featured & Hero Showcase
    const featured = featuredRes.items || [];
    const popular = popularRes.items || [];
    const featuredGrid = document.getElementById("featuredGrid");
    featuredGrid.innerHTML = "";
    const heroFallback = featured[0]?.image_url || popular[0]?.image_url || profileRes?.profile_photo_url;
    if (heroFallback) {
      document.getElementById("heroShowcaseImg").src = resolveMediaUrl(heroFallback);
    }
    if (featured.length > 0) {
      featured.forEach(art => featuredGrid.appendChild(buildArtworkCard(art)));
    } else {
      featuredGrid.innerHTML = `<p class="muted">No featured sketches yet.</p>`;
    }

    // Popular Artwork + Instagram grid
    const popularGrid = document.getElementById("popularGrid");
    popularGrid.innerHTML = "";
    popular.forEach(art => popularGrid.appendChild(buildArtworkCard(art)));

    const instaGrid = document.getElementById("instagramGrid");
    const instaItems = [...featured, ...popular].slice(0, 4);
    instaGrid.innerHTML = instaItems.map(art => `
      <a href="https://instagram.com/dhiru_art_03" target="_blank" rel="noopener" class="card" style="display:block;">
        <div class="art-card-media" style="aspect-ratio:1/1;">
          <img src="${escapeHtml(resolveMediaUrl(art.image_url))}" alt="${escapeHtml(art.title)}" loading="lazy" />
          <div class="art-badges">
            <span class="badge badge-dark">@dhiru_art_03</span>
          </div>
        </div>
      </a>
    `).join("");

    // Categories
    const cats = categoriesRes || [];
    const catGrid = document.getElementById("categoriesGrid");
    catGrid.innerHTML = cats.map(c => `
      <a href="gallery.html?category=${encodeURIComponent(c.slug)}" class="card">
        <div class="card-body">
          <span class="eyebrow" style="margin-bottom:6px;">Category</span>
          <h3 style="font-size:1.3rem;">${escapeHtml(c.name)}</h3>
          <p class="muted" style="font-size:0.85rem;margin:6px 0 0;">${escapeHtml(c.description || "")}</p>
        </div>
      </a>
    `).join("");

    // Testimonials
    const reviews = reviewsRes.items || [];
    const tGrid = document.getElementById("testimonialsGrid");
    if (reviews.length === 0) {
      tGrid.innerHTML = `<p class="muted">Verified client testimonials will appear here soon.</p>`;
    } else {
      tGrid.innerHTML = reviews.map(r => `
        <article class="card">
          <div class="card-body">
            <div class="stars" aria-label="${r.rating} out of 5 stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</div>
            <p class="mt-2" style="font-style:italic;color:var(--charcoal-800);">"${escapeHtml(r.comment)}"</p>
            <div class="mt-2" style="display:flex;align-items:center;gap:12px;">
              ${r.completed_photo_url ? `<img src="${escapeHtml(resolveMediaUrl(r.completed_photo_url))}" alt="Completed Portrait" style="width:44px;height:44px;border-radius:8px;object-fit:cover;" />` : ""}
              <div>
                <strong style="font-size:0.92rem;">${escapeHtml(r.customer_name)}</strong>
                <div class="muted" style="font-size:0.78rem;">Verified Portrait Client</div>
              </div>
            </div>
          </div>
        </article>
      `).join("");
    }
  } catch (err) {
    console.error("Failed loading home data:", err);
  }
}

loadHomeData();
