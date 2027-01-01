# Dhiru Art – Art Gallery, Grid Drawing Learning & Custom Portrait Platform

A full-stack artistic portfolio, interactive grid drawing learning studio, and custom portrait commission platform built for **Dhiru Art** (`@dhiru_art_03` • `9881736179`).

## Architecture & Tech Stack

- **Frontend**: Pure HTML5, CSS3 (Grid & Flexbox), Vanilla ES6+ JavaScript, Fetch API, and HTML5 Canvas API (`frontend/`).
- **Backend**: Python 3.11+, FastAPI, SQLAlchemy ORM, Pydantic v2, Argon2 password hashing, HMAC-SHA256 JWT authentication, Pillow (`PIL`) image & printable grid processing (`backend/`).
- **Database**: SQLite (`dhiru_art.db`) for local development; PostgreSQL-compatible SQLAlchemy schema (`DATABASE_URL`) for production.
- **Payments**: Razorpay-ready backend order creation & HMAC signature verification with an explicit **Sandbox / Demo Mode** when live keys are omitted.

## Local Setup & Running

### 1. Backend (FastAPI + Uvicorn)

```powershell
cd "e:\Dhiraj ART\backend"
# Optional: create & activate virtual env, then install dependencies:
# pip install -r requirements.txt
# Copy .env.example to .env if you want custom settings
uvicorn app.main:app --reload --port 8000
```

- API Base URL: `http://127.0.0.1:8000`
- Swagger UI Docs: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

### 2. Frontend (Local HTTP Server)

Open a second terminal:

```powershell
cd "e:\Dhiraj ART\frontend"
python -m http.server 5500
```

Open `http://127.0.0.1:5500/index.html` in your browser.

## Default Seeded Accounts (Development)

- **Artist / Admin Studio**: `artist@dhiruart.com` / `DhiruArt@2026`
- **Demo Customer**: `customer@dhiruart.com` / `Customer@2026`

## Key Features

1. **Responsive Editorial Portfolio**: White, cream, beige, and charcoal aesthetic with featured sketches, categories, testimonials, Instagram `@dhiru_art_03` feed, and WhatsApp (`9881736179`) integration.
2. **My Sketch Gallery & Artwork Details**: Dynamic search, category/difficulty filters, sorting, pagination, view tracking, likes, favourites, and a prominent **"LEARN THIS DRAWING USING GRID"** entry point.
3. **Interactive Grid Drawing Studio**: HTML5 Canvas proportional overlay (`4x4`–`12x12` or custom rows/cols), line thickness, opacity, color swatches, coordinate labels (`A1`, `B2`, `C3`...), individual cell highlighting/focus dim mode, mouse & touch support, zoom, fullscreen, and **ISO A0–A4 Printable Reference** generator via both Canvas and backend Pillow rendering.
4. **Drawing Tutorials**: Category/difficulty filters, embedded video & step-by-step illustrated guides.
5. **Custom Portrait Commissions & Tracking**: Single, Couple, and Group portrait booking with dynamic price estimator, reference photo upload, 11-stage order status timeline, and Razorpay / Sandbox checkout with receipts.
6. **Artist Admin Dashboard**: Analytics KPIs & Canvas revenue chart, artwork multi-image upload & editing, default grid config preview, tutorial builder, order status & final price management, review moderation, and profile/pricing configuration.

## Running Automated Tests

```powershell
cd "e:\Dhiraj ART\backend"
pytest -v
```
