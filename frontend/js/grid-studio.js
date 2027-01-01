import {
  renderHeader, renderFooter, apiFetch, Auth, resolveMediaUrl,
  showToast, escapeHtml
} from "./api.js";

renderHeader("grid");
renderFooter();

const ISO_SIZES_MM = {
  A0: { w: 841, h: 1189 },
  A1: { w: 594, h: 841 },
  A2: { w: 420, h: 594 },
  A3: { w: 297, h: 420 },
  A4: { w: 210, h: 297 }
};

const params = new URLSearchParams(window.location.search);
let currentArtworkId = params.get("artwork_id") ? Number(params.get("artwork_id")) : null;
let artworksList = [];
let loadedImage = null;
let customLocalFile = null;

const gridState = {
  rows: 8,
  cols: 8,
  thickness: 1.5,
  opacity: 0.75,
  color: "#a83c32",
  showGrid: true,
  showLabels: true,
  focusDim: false,
  zoom: 1,
  highlightedCells: new Set() // e.g., "A1", "B3"
};

// DOM Elements
const canvas = document.getElementById("gridCanvas");
const ctx = canvas.getContext("2d");
const viewport = document.getElementById("canvasViewport");
const workspace = document.getElementById("studioWorkspace");
const artworkSelect = document.getElementById("artworkSelect");
const rowsInput = document.getElementById("rowsInput");
const colsInput = document.getElementById("colsInput");
const thicknessRange = document.getElementById("thicknessRange");
const thicknessVal = document.getElementById("thicknessVal");
const opacityRange = document.getElementById("opacityRange");
const opacityVal = document.getElementById("opacityVal");
const colorPicker = document.getElementById("colorPicker");
const showGridCheck = document.getElementById("showGridCheck");
const showLabelsCheck = document.getElementById("showLabelsCheck");
const focusDimCheck = document.getElementById("focusDimCheck");
const highlightedList = document.getElementById("highlightedList");
const cellCoordBadge = document.getElementById("cellCoordBadge");
const zoomLabel = document.getElementById("zoomLabel");
const activeArtworkTitle = document.getElementById("activeArtworkTitle");
const imageDimsLabel = document.getElementById("imageDimsLabel");
const paperSizeSelect = document.getElementById("paperSizeSelect");

function rowLabel(rIndex) {
  return String.fromCharCode(65 + (rIndex % 26));
}

function cellCode(rIndex, cIndex) {
  return `${rowLabel(rIndex)}${cIndex + 1}`;
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const bigint = parseInt(clean.length === 3
    ? clean.split("").map(c => c + c).join("")
    : clean, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getBaseDrawSize() {
  if (!loadedImage) return { width: 640, height: 800 };
  const maxW = Math.max(320, viewport.clientWidth - 40);
  const maxH = Math.max(420, viewport.clientHeight - 40);
  // Strictly proportional scaling — never stretches or distorts image
  const scale = Math.min(maxW / loadedImage.naturalWidth, maxH / loadedImage.naturalHeight, 1.4);
  return {
    width: Math.round(loadedImage.naturalWidth * scale),
    height: Math.round(loadedImage.naturalHeight * scale)
  };
}

function drawGridOnContext(targetCtx, drawX, drawY, drawW, drawH, state, scaleFactor = 1) {
  if (!state.showGrid && !state.showLabels && state.highlightedCells.size === 0) return;

  const cellW = drawW / state.cols;
  const cellH = drawH / state.rows;

  // Focus Dimming Mode if highlights exist
  if (state.focusDim && state.highlightedCells.size > 0) {
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const code = cellCode(r, c);
        if (!state.highlightedCells.has(code)) {
          targetCtx.fillStyle = "rgba(18, 16, 14, 0.58)";
          targetCtx.fillRect(drawX + c * cellW, drawY + r * cellH, cellW, cellH);
        }
      }
    }
  }

  // Highlight selected cells
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const code = cellCode(r, c);
      if (state.highlightedCells.has(code)) {
        targetCtx.fillStyle = "rgba(198, 164, 119, 0.28)";
        targetCtx.fillRect(drawX + c * cellW, drawY + r * cellH, cellW, cellH);
        targetCtx.strokeStyle = "#d99b26";
        targetCtx.lineWidth = Math.max(2, state.thickness * 1.6) * scaleFactor;
        targetCtx.strokeRect(
          drawX + c * cellW + 1,
          drawY + r * cellH + 1,
          Math.max(1, cellW - 2),
          Math.max(1, cellH - 2)
        );
      }
    }
  }

  if (state.showGrid) {
    targetCtx.save();
    targetCtx.strokeStyle = hexToRgba(state.color, state.opacity);
    targetCtx.lineWidth = state.thickness * scaleFactor;

    // Outer border
    targetCtx.strokeRect(drawX, drawY, drawW, drawH);

    // Vertical lines
    for (let c = 1; c < state.cols; c++) {
      const x = drawX + c * cellW;
      targetCtx.beginPath();
      targetCtx.moveTo(x, drawY);
      targetCtx.lineTo(x, drawY + drawH);
      targetCtx.stroke();
    }

    // Horizontal lines
    for (let r = 1; r < state.rows; r++) {
      const y = drawY + r * cellH;
      targetCtx.beginPath();
      targetCtx.moveTo(drawX, y);
      targetCtx.lineTo(drawX + drawW, y);
      targetCtx.stroke();
    }
    targetCtx.restore();
  }

  if (state.showLabels) {
    targetCtx.save();
    const fontSize = Math.max(9, Math.min(cellW, cellH) * 0.24);
    targetCtx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
    targetCtx.textBaseline = "top";

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const code = cellCode(r, c);
        const x = drawX + c * cellW + 4 * scaleFactor;
        const y = drawY + r * cellH + 3 * scaleFactor;
        const textW = targetCtx.measureText(code).width;
        targetCtx.fillStyle = "rgba(255, 255, 255, 0.72)";
        targetCtx.fillRect(x - 2 * scaleFactor, y - 1 * scaleFactor, textW + 4 * scaleFactor, fontSize + 3 * scaleFactor);
        targetCtx.fillStyle = state.highlightedCells.has(code) ? "#8b251c" : "#1e1c1a";
        targetCtx.fillText(code, x, y);
      }
    }
    targetCtx.restore();
  }
}

function renderCanvas() {
  const base = getBaseDrawSize();
  const displayW = Math.round(base.width * gridState.zoom);
  const displayH = Math.round(base.height * gridState.zoom);
  const dpr = window.devicePixelRatio || 1;

  canvas.width = Math.round(displayW * dpr);
  canvas.height = Math.round(displayH * dpr);
  canvas.style.width = `${displayW}px`;
  canvas.style.height = `${displayH}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, displayW, displayH);

  if (loadedImage) {
    ctx.drawImage(loadedImage, 0, 0, displayW, displayH);
    drawGridOnContext(ctx, 0, 0, displayW, displayH, gridState, gridState.zoom);
    imageDimsLabel.textContent = `Original: ${loadedImage.naturalWidth}×${loadedImage.naturalHeight}px`;
  } else {
    ctx.fillStyle = "#262320";
    ctx.fillRect(0, 0, displayW, displayH);
    ctx.fillStyle = "#c6a477";
    ctx.font = "500 18px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Select an artwork or upload a photo to begin", displayW / 2, displayH / 2);
  }
  updateHighlightSummary();
}

function updateHighlightSummary() {
  const list = Array.from(gridState.highlightedCells);
  if (list.length === 0) {
    highlightedList.textContent = "Tap or click any square on canvas";
  } else {
    highlightedList.textContent = list.join(", ");
  }
}

function getCellFromClientXY(clientX, clientY) {
  if (!loadedImage) return null;
  const rect = canvas.getBoundingClientRect();
  const relX = (clientX - rect.left) / rect.width;
  const relY = (clientY - rect.top) / rect.height;
  if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;
  const c = Math.min(gridState.cols - 1, Math.floor(relX * gridState.cols));
  const r = Math.min(gridState.rows - 1, Math.floor(relY * gridState.rows));
  return { r, c, code: cellCode(r, c) };
}

// Mouse + Touch unified pointer support
canvas.addEventListener("pointerdown", (e) => {
  const cell = getCellFromClientXY(e.clientX, e.clientY);
  if (!cell) return;
  if (gridState.highlightedCells.has(cell.code)) {
    gridState.highlightedCells.delete(cell.code);
  } else {
    gridState.highlightedCells.add(cell.code);
  }
  cellCoordBadge.textContent = `Cell: ${cell.code}`;
  renderCanvas();
});

canvas.addEventListener("pointermove", (e) => {
  const cell = getCellFromClientXY(e.clientX, e.clientY);
  if (cell) {
    cellCoordBadge.textContent = `Cell: ${cell.code}`;
  }
});

// Controls synchronization
function syncControlsToUI() {
  rowsInput.value = gridState.rows;
  colsInput.value = gridState.cols;
  thicknessRange.value = gridState.thickness;
  thicknessVal.textContent = `${gridState.thickness}px`;
  opacityRange.value = gridState.opacity;
  opacityVal.textContent = `${Math.round(gridState.opacity * 100)}%`;
  colorPicker.value = gridState.color;
  showGridCheck.checked = gridState.showGrid;
  showLabelsCheck.checked = gridState.showLabels;
  focusDimCheck.checked = gridState.focusDim;
  zoomLabel.textContent = `${Math.round(gridState.zoom * 100)}%`;

  document.querySelectorAll("[data-preset]").forEach(btn => {
    const val = Number(btn.dataset.preset);
    btn.classList.toggle("active", val === gridState.rows && val === gridState.cols);
  });
  document.querySelectorAll(".swatch").forEach(sw => {
    sw.classList.toggle("active", sw.dataset.color.toLowerCase() === gridState.color.toLowerCase());
  });
}

document.querySelectorAll("[data-preset]").forEach(btn => {
  btn.addEventListener("click", () => {
    const n = Number(btn.dataset.preset);
    gridState.rows = n;
    gridState.cols = n;
    gridState.highlightedCells.clear();
    syncControlsToUI();
    renderCanvas();
  });
});

rowsInput.addEventListener("input", () => {
  gridState.rows = Math.max(1, Math.min(26, Number(rowsInput.value) || 1));
  syncControlsToUI();
  renderCanvas();
});

colsInput.addEventListener("input", () => {
  gridState.cols = Math.max(1, Math.min(30, Number(colsInput.value) || 1));
  syncControlsToUI();
  renderCanvas();
});

thicknessRange.addEventListener("input", () => {
  gridState.thickness = Number(thicknessRange.value);
  thicknessVal.textContent = `${gridState.thickness}px`;
  renderCanvas();
});

opacityRange.addEventListener("input", () => {
  gridState.opacity = Number(opacityRange.value);
  opacityVal.textContent = `${Math.round(gridState.opacity * 100)}%`;
  renderCanvas();
});

document.querySelectorAll(".swatch").forEach(sw => {
  sw.addEventListener("click", () => {
    gridState.color = sw.dataset.color;
    syncControlsToUI();
    renderCanvas();
  });
});

colorPicker.addEventListener("input", () => {
  gridState.color = colorPicker.value;
  syncControlsToUI();
  renderCanvas();
});

showGridCheck.addEventListener("change", () => {
  gridState.showGrid = showGridCheck.checked;
  renderCanvas();
});
showLabelsCheck.addEventListener("change", () => {
  gridState.showLabels = showLabelsCheck.checked;
  renderCanvas();
});
focusDimCheck.addEventListener("change", () => {
  gridState.focusDim = focusDimCheck.checked;
  renderCanvas();
});

document.getElementById("clearHighlightsBtn").addEventListener("click", () => {
  gridState.highlightedCells.clear();
  renderCanvas();
});

document.getElementById("resetGridBtn").addEventListener("click", () => {
  gridState.rows = 8;
  gridState.cols = 8;
  gridState.thickness = 1.5;
  gridState.opacity = 0.75;
  gridState.color = "#a83c32";
  gridState.showGrid = true;
  gridState.showLabels = true;
  gridState.focusDim = false;
  gridState.zoom = 1;
  gridState.highlightedCells.clear();
  syncControlsToUI();
  renderCanvas();
  showToast("Grid reset to default 8×8 studio settings.", "info");
});

document.getElementById("zoomInBtn").addEventListener("click", () => {
  gridState.zoom = Math.min(3, +(gridState.zoom + 0.25).toFixed(2));
  zoomLabel.textContent = `${Math.round(gridState.zoom * 100)}%`;
  renderCanvas();
});
document.getElementById("zoomOutBtn").addEventListener("click", () => {
  gridState.zoom = Math.max(0.5, +(gridState.zoom - 0.25).toFixed(2));
  zoomLabel.textContent = `${Math.round(gridState.zoom * 100)}%`;
  renderCanvas();
});
document.getElementById("zoomResetBtn").addEventListener("click", () => {
  gridState.zoom = 1;
  zoomLabel.textContent = "100%";
  renderCanvas();
});

document.getElementById("fullscreenBtn").addEventListener("click", () => {
  workspace.classList.toggle("fullscreen");
  const isFs = workspace.classList.contains("fullscreen");
  document.getElementById("fullscreenBtn").textContent = isFs ? "Exit Fullscreen" : "Fullscreen";
  setTimeout(renderCanvas, 60);
});

// Download full-res grid overlay image directly from original image dimensions
document.getElementById("downloadGridBtn").addEventListener("click", () => {
  if (!loadedImage) {
    showToast("Please select or upload an image first.", "error");
    return;
  }
  const activeArt = currentArtworkId && !customLocalFile ? artworksList.find(a => a.id === currentArtworkId) : null;
  if (activeArt && activeArt.downloadable_reference === false) {
    showToast("Downloadable references are disabled by the artist for this artwork.", "error");
    return;
  }
  const off = document.createElement("canvas");
  off.width = loadedImage.naturalWidth;
  off.height = loadedImage.naturalHeight;
  const octx = off.getContext("2d");
  octx.drawImage(loadedImage, 0, 0, off.width, off.height);
  const scaleFactor = Math.max(1, off.width / 700);
  drawGridOnContext(octx, 0, 0, off.width, off.height, gridState, scaleFactor);

  const link = document.createElement("a");
  link.download = `dhiru-art-grid-${gridState.rows}x${gridState.cols}.png`;
  link.href = off.toDataURL("image/png");
  link.click();
  showToast("Grid reference image downloaded.", "success");
});

// Printable ISO Paper Reference (A0-A4) via backend Pillow if gallery artwork, or high-res client canvas if local file
document.getElementById("downloadPrintableBtn").addEventListener("click", async () => {
  if (!loadedImage) {
    showToast("Please select or upload an image first.", "error");
    return;
  }
  const paper = paperSizeSelect.value;

  if (currentArtworkId && !customLocalFile) {
    try {
      showToast(`Generating high-resolution ${paper} printable sheet...`, "info");
      const token = Auth.getToken();
      const res = await fetch(`${window.DHIRU_API_BASE || (window.location.port === "8000" ? "" : `${window.location.protocol}//${window.location.hostname || "127.0.0.1"}:8000`)}/api/grid/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          artwork_id: currentArtworkId,
          rows: gridState.rows,
          cols: gridState.cols,
          line_thickness: gridState.thickness,
          opacity: gridState.opacity,
          grid_color: gridState.color,
          show_grid: gridState.showGrid,
          show_labels: gridState.showLabels,
          paper_size: paper,
          highlighted_cells: Array.from(gridState.highlightedCells)
        })
      });
      if (!res.ok) {
        const errText = await res.text();
        if (res.status === 403) {
          showToast("Printable reference download is disabled for this artwork.", "error");
          return;
        }
        throw new Error(errText || "Server export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dhiru-art-${paper}-grid-${gridState.rows}x${gridState.cols}.png`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`${paper} printable reference downloaded!`, "success");
      return;
    } catch (err) {
      console.warn("Server export fallback to client canvas:", err.message);
    }
  }

  // Client-side high-res ISO paper sheet generator (used for local uploaded photos or fallback)
  const mm = ISO_SIZES_MM[paper] || ISO_SIZES_MM.A4;
  // Auto-orient paper to match image orientation for best print fit while preserving exact ISO proportions
  const isLandscapeImg = loadedImage.naturalWidth > loadedImage.naturalHeight;
  const pageMmW = isLandscapeImg ? mm.h : mm.w;
  const pageMmH = isLandscapeImg ? mm.w : mm.h;
  const pxPerMm = 6; // High-res ~150+ DPI equivalent up to ~5000px
  const sheetW = Math.min(4200, Math.round(pageMmW * pxPerMm));
  const sheetH = Math.round(sheetW * (pageMmH / pageMmW));

  const sheet = document.createElement("canvas");
  sheet.width = sheetW;
  sheet.height = sheetH;
  const sctx = sheet.getContext("2d");

  sctx.fillStyle = "#ffffff";
  sctx.fillRect(0, 0, sheetW, sheetH);

  const margin = Math.round(sheetW * 0.055);
  const headerH = Math.round(sheetH * 0.055);
  const footerH = Math.round(sheetH * 0.04);

  // Header metadata
  sctx.fillStyle = "#1e1c1a";
  sctx.font = `700 ${Math.round(sheetW * 0.018)}px "Cormorant Garamond", serif`;
  sctx.fillText(`DHIRU ART – Printable Grid Reference`, margin, margin + Math.round(sheetW * 0.018));
  sctx.font = `500 ${Math.round(sheetW * 0.012)}px "JetBrains Mono", monospace`;
  sctx.fillStyle = "#55504a";
  sctx.fillText(`Paper: ${paper} (${mm.w}×${mm.h} mm)  |  Grid: ${gridState.rows}×${gridState.cols}  |  @dhiru_art_03`, margin, margin + Math.round(sheetW * 0.038));

  const availW = sheetW - margin * 2;
  const availH = sheetH - margin * 2 - headerH - footerH;
  const scale = Math.min(availW / loadedImage.naturalWidth, availH / loadedImage.naturalHeight);
  const imgW = Math.round(loadedImage.naturalWidth * scale);
  const imgH = Math.round(loadedImage.naturalHeight * scale);
  const imgX = Math.round((sheetW - imgW) / 2);
  const imgY = margin + headerH + Math.round((availH - imgH) / 2);

  sctx.drawImage(loadedImage, imgX, imgY, imgW, imgH);
  drawGridOnContext(sctx, imgX, imgY, imgW, imgH, gridState, Math.max(1.5, imgW / 700));

  // Print margin crop frame
  sctx.strokeStyle = "rgba(30,28,26,0.22)";
  sctx.lineWidth = 1.5;
  sctx.strokeRect(margin * 0.7, margin * 0.7, sheetW - margin * 1.4, sheetH - margin * 1.4);

  const a = document.createElement("a");
  a.download = `dhiru-art-${paper}-printable-${gridState.rows}x${gridState.cols}.png`;
  a.href = sheet.toDataURL("image/png");
  a.click();
  showToast(`${paper} printable reference generated!`, "success");
});

// Save grid settings for artwork
document.getElementById("saveGridSettingsBtn").addEventListener("click", async () => {
  if (!currentArtworkId || customLocalFile) {
    showToast("Select a gallery artwork to save its grid settings.", "info");
    return;
  }
  if (!Auth.getToken()) {
    showToast("Please sign in from Account to save your personal grid settings.", "info");
    return;
  }
  try {
    await apiFetch(`/api/grid/settings/${currentArtworkId}`, {
      method: "PUT",
      body: {
        rows: gridState.rows,
        cols: gridState.cols,
        line_thickness: gridState.thickness,
        opacity: gridState.opacity,
        grid_color: gridState.color,
        show_grid: gridState.showGrid,
        show_labels: gridState.showLabels,
        paper_size: paperSizeSelect.value,
        highlighted_cells: Array.from(gridState.highlightedCells)
      }
    });
    showToast("Grid settings saved to your account!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
});

function loadImageSrc(src, title) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    loadedImage = img;
    activeArtworkTitle.textContent = title;
    renderCanvas();
  };
  img.onerror = () => {
    showToast("Could not load artwork image for canvas.", "error");
  };
  img.src = src;
}

async function selectArtwork(id) {
  currentArtworkId = id;
  customLocalFile = null;
  const art = artworksList.find(a => a.id === id);
  if (!art) return;

  try {
    const saved = await apiFetch(`/api/grid/settings/${id}`);
    if (saved) {
      gridState.rows = saved.rows || 8;
      gridState.cols = saved.cols || 8;
      gridState.thickness = saved.line_thickness || 1.5;
      gridState.opacity = saved.opacity ?? 0.75;
      gridState.color = saved.grid_color || "#a83c32";
      gridState.showGrid = saved.show_grid ?? true;
      gridState.showLabels = saved.show_labels ?? true;
      gridState.highlightedCells = new Set(saved.highlighted_cells || []);
      if (saved.paper_size) paperSizeSelect.value = saved.paper_size;
      syncControlsToUI();
    }
  } catch {
    // Use defaults if no saved settings
  }

  loadImageSrc(resolveMediaUrl(art.image_url), art.title);
}

document.getElementById("customImageInput").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  customLocalFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    gridState.highlightedCells.clear();
    loadImageSrc(reader.result, `Practice Photo: ${file.name}`);
  };
  reader.readAsDataURL(file);
});

artworkSelect.addEventListener("change", () => {
  const id = Number(artworkSelect.value);
  if (id) selectArtwork(id);
});

window.addEventListener("resize", () => renderCanvas());

async function init() {
  syncControlsToUI();
  try {
    const res = await apiFetch("/api/artworks?limit=50");
    artworksList = (res.items || []).filter(a => a.grid_enabled !== false);
    if (artworksList.length === 0) {
      artworkSelect.innerHTML = `<option value="">No grid-enabled artworks yet</option>`;
      renderCanvas();
      return;
    }
    artworkSelect.innerHTML = artworksList
      .map(a => `<option value="${a.id}">${escapeHtml(a.title)} (${escapeHtml(a.category_name || "Sketch")})</option>`)
      .join("");

    const initialId = currentArtworkId && artworksList.some(a => a.id === currentArtworkId)
      ? currentArtworkId
      : artworksList[0].id;
    artworkSelect.value = String(initialId);
    await selectArtwork(initialId);
  } catch (err) {
    showToast("Could not load artworks from server.", "error");
    renderCanvas();
  }
}

init();
