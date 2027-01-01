import { renderHeader, renderFooter, apiFetch, resolveMediaUrl, escapeHtml, buildArtworkCard } from "./api.js";

renderHeader("artist");
renderFooter();

async function loadArtistProfile() {
  try {
    const [profile, artworks] = await Promise.all([
      apiFetch("/api/artist/profile"),
      apiFetch("/api/artworks?limit=6&sort=most_liked")
    ]);

    document.getElementById("artistName").textContent = profile.artist_name || "Dhiru Art";
    document.getElementById("artistBio").textContent = profile.bio || "";
    document.getElementById("artistPortfolioDesc").textContent = profile.portfolio_description || "";
    if (profile.profile_photo_url) {
      document.getElementById("artistPhoto").src = resolveMediaUrl(profile.profile_photo_url);
    }

    document.getElementById("statExp").textContent = `${profile.experience_years || 6}+ yrs`;
    if (profile.stats) {
      document.getElementById("statSketches").textContent = profile.stats.total_artworks || 0;
      document.getElementById("statLikes").textContent = profile.stats.total_likes || 0;
    }

    const specs = (profile.specializations || "Graphite Realism, Charcoal Portraits, Couple Sketches, Grid Drawing").split(",");
    document.getElementById("artistSpecs").innerHTML = specs.map(s => `<span class="badge badge-bronze">${escapeHtml(s.trim())}</span>`).join("");

    if (profile.instagram_url) {
      const ig = document.getElementById("artistIgLink");
      ig.href = profile.instagram_url;
      ig.textContent = `Instagram ${profile.instagram_handle || "@dhiru_art_03"}`;
    }
    if (profile.contact_number) {
      document.getElementById("artistPhoneLink").href = `tel:${profile.contact_number}`;
      document.getElementById("artistPhoneLink").textContent = `Call ${profile.contact_number}`;
      document.getElementById("artistWaLink").href = `https://wa.me/91${profile.contact_number.replace(/\D/g, "")}?text=Hello%20Dhiru%20Art!`;
    }

    const grid = document.getElementById("artistWorksGrid");
    grid.innerHTML = "";
    (artworks.items || []).forEach(art => grid.appendChild(buildArtworkCard(art)));
  } catch (err) {
    console.error(err);
  }
}

loadArtistProfile();
