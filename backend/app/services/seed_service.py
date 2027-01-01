import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    ArtistProfile,
    Artwork,
    ArtworkCategory,
    GridSetting,
    Review,
    Tutorial,
    TutorialStep,
    User,
)
from ..utils.security import hash_password, slugify


def _create_sketch_image(dest: Path, motif: str, width: int = 900, height: int = 1125) -> None:
    if dest.exists():
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    rng = random.Random(motif)

    # Warm archival paper texture background
    base = Image.new("RGB", (width, height), (247, 242, 232))
    draw = ImageDraw.Draw(base)

    # Subtle paper grain hatching
    for _ in range(900):
        x = rng.randint(0, width)
        y = rng.randint(0, height)
        tone = rng.randint(222, 238)
        draw.line([(x, y), (x + rng.randint(6, 26), y + rng.randint(-4, 4))], fill=(tone, tone - 4, tone - 10), width=1)

    cx, cy = width // 2, int(height * 0.46)
    charcoal = (38, 35, 32)
    mid_graphite = (95, 89, 82)
    soft_shade = (175, 166, 154)

    if motif == "portrait":
        # Classic oval portrait construction & chiaroscuro shading
        draw.ellipse([cx - 180, cy - 240, cx + 180, cy + 220], fill=(235, 228, 215), outline=charcoal, width=4)
        # Hair volume hatching
        for a in range(-150, 150, 4):
            draw.arc([cx - 210, cy - 275, cx + 210, cy + 120], start=190, end=350, fill=charcoal, width=3)
            draw.line([(cx + a, cy - 240), (cx + int(a * 1.15), cy - 90 + abs(a) // 3)], fill=mid_graphite, width=2)
        # Eyes, nose, lips proportions
        draw.arc([cx - 110, cy - 65, cx - 35, cy - 25], 190, 350, fill=charcoal, width=4)
        draw.arc([cx + 35, cy - 65, cx + 110, cy - 25], 190, 350, fill=charcoal, width=4)
        draw.ellipse([cx - 86, cy - 52, cx - 58, cy - 26], fill=charcoal)
        draw.ellipse([cx + 58, cy - 52, cx + 86, cy - 26], fill=charcoal)
        draw.line([(cx, cy - 45), (cx - 12, cy + 48), (cx + 18, cy + 52)], fill=charcoal, width=3)
        draw.arc([cx - 58, cy + 92, cx + 58, cy + 132], 10, 170, fill=charcoal, width=4)
        # Neck & shoulders
        draw.line([(cx - 70, cy + 205), (cx - 95, cy + 330), (cx - 260, cy + 430)], fill=charcoal, width=4)
        draw.line([(cx + 70, cy + 205), (cx + 95, cy + 330), (cx + 260, cy + 430)], fill=charcoal, width=4)

    elif motif == "couple":
        for offset in (-125, 115):
            px = cx + offset
            py = cy + (20 if offset > 0 else -15)
            draw.ellipse([px - 115, py - 155, px + 115, py + 145], fill=(234, 226, 212), outline=charcoal, width=4)
            draw.arc([px - 125, py - 175, px + 125, py + 30], 185, 355, fill=charcoal, width=5)
            draw.arc([px - 65, py - 35, px - 20, py - 10], 190, 350, fill=charcoal, width=3)
            draw.arc([px + 20, py - 35, px + 65, py - 10], 190, 350, fill=charcoal, width=3)
            draw.arc([px - 35, py + 55, px + 35, py + 82], 10, 170, fill=charcoal, width=3)
        draw.arc([cx - 270, cy + 190, cx + 270, cy + 480], 185, 355, fill=charcoal, width=4)

    elif motif == "charcoal":
        # Dramatic high-contrast charcoal eye & brow study
        draw.rectangle([90, 160, width - 90, height - 160], fill=(228, 221, 209), outline=soft_shade, width=2)
        for i in range(65):
            y = 240 + i * 9
            draw.line([(120, y), (width - 120, y + rng.randint(-12, 12))], fill=(60, 56, 52), width=2)
        draw.ellipse([cx - 240, cy - 130, cx + 240, cy + 130], fill=(248, 244, 236), outline=charcoal, width=6)
        draw.ellipse([cx - 105, cy - 105, cx + 105, cy + 105], fill=(55, 51, 47), outline=charcoal, width=5)
        draw.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(18, 16, 14))
        draw.ellipse([cx - 65, cy - 62, cx - 25, cy - 22], fill=(255, 255, 255))

    elif motif == "landscape":
        # Layered graphite mountain range & river reflection
        peaks = [(60, 620), (240, 310), (420, 490), (590, 240), (840, 620)]
        draw.polygon(peaks, fill=(214, 207, 195), outline=charcoal)
        draw.line(peaks, fill=charcoal, width=4)
        draw.ellipse([640, 150, 740, 250], outline=mid_graphite, width=3)
        for y in range(640, 980, 14):
            w_span = 80 + (y - 640) // 2
            draw.line([(cx - w_span, y), (cx + w_span, y)], fill=mid_graphite, width=2)

    elif motif == "figure":
        # Expressive human gesture & drapery sketch
        draw.ellipse([cx - 55, 165, cx + 55, 290], outline=charcoal, width=4)
        pts = [(cx, 290), (cx - 140, 380), (cx - 170, 640), (cx - 120, 940), (cx + 130, 940), (cx + 165, 620), (cx + 135, 375)]
        draw.polygon(pts, fill=(235, 228, 214), outline=charcoal)
        for k in range(12):
            draw.line([(cx - 90 + k * 16, 360), (cx - 120 + k * 20, 920)], fill=mid_graphite, width=2)

    elif motif == "special":
        # Mandala & botanical graphite special artwork
        for r in range(60, 340, 45):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=mid_graphite, width=2)
        for deg in range(0, 360, 15):
            rad = math.radians(deg)
            x2 = cx + int(math.cos(rad) * 320)
            y2 = cy + int(math.sin(rad) * 320)
            draw.line([(cx, cy), (x2, y2)], fill=charcoal, width=2)
        draw.ellipse([cx - 70, cy - 70, cx + 70, cy + 70], fill=(247, 242, 232), outline=charcoal, width=4)

    else:  # artist avatar / studio portrait
        draw.ellipse([cx - 170, cy - 220, cx + 170, cy + 200], fill=(236, 229, 216), outline=charcoal, width=5)
        draw.arc([cx - 185, cy - 245, cx + 185, cy + 80], 185, 355, fill=charcoal, width=7)
        draw.ellipse([cx - 80, cy - 45, cx - 50, cy - 18], fill=charcoal)
        draw.ellipse([cx + 50, cy - 45, cx + 80, cy - 18], fill=charcoal)
        draw.arc([cx - 50, cy + 80, cx + 50, cy + 120], 10, 170, fill=charcoal, width=4)
        # Sketching pencil diagonal
        draw.line([(160, 880), (740, 290)], fill=(139, 107, 67), width=10)

    # Subtle matte paper frame border
    draw.rectangle([28, 28, width - 28, height - 28], outline=(198, 164, 119), width=3)
    base = base.filter(ImageFilter.SMOOTH_MORE)
    base.save(dest, format="JPEG", quality=92)


def seed_initial_data(db: Session) -> None:
    categories_spec = [
        ("Pencil Sketch", "Classic graphite studies focusing on clean contour lines and tonal gradients."),
        ("Realistic Portrait", "Hyper-detailed portraits capturing lifelike skin texture, eyes, and expression."),
        ("Couple Portrait", "Romantic duo compositions blended seamlessly on archival drawing sheets."),
        ("Charcoal Drawing", "Rich, velvety dark tones and dramatic chiaroscuro contrast studies."),
        ("Landscape Drawing", "Atmospheric vistas, mountains, and architectural pencil illustrations."),
        ("Human Sketch", "Expressive figure proportions, anatomy, and gesture studies."),
        ("Special Artwork", "Bespoke fine-art compositions, spiritual motifs, and collector editions."),
    ]

    cat_map: dict[str, ArtworkCategory] = {}
    for idx, (name, desc) in enumerate(categories_spec):
        slug = slugify(name)
        cat = db.query(ArtworkCategory).filter(ArtworkCategory.slug == slug).first()
        if not cat:
            cat = ArtworkCategory(name=name, slug=slug, description=desc, display_order=idx)
            db.add(cat)
            db.flush()
        cat_map[name] = cat

    # Seed Artist Admin account
    artist_user = db.query(User).filter(User.email == settings.SEED_ARTIST_EMAIL).first()
    if not artist_user:
        artist_user = User(
            full_name="Dhiru Art",
            email=settings.SEED_ARTIST_EMAIL,
            phone="9881736179",
            password_hash=hash_password(settings.SEED_ARTIST_PASSWORD),
            role="artist",
        )
        db.add(artist_user)
        db.flush()

    # Seed Demo Customer account
    demo_customer = db.query(User).filter(User.email == "customer@dhiruart.com").first()
    if not demo_customer:
        demo_customer = User(
            full_name="Aarav Sharma",
            email="customer@dhiruart.com",
            phone="9876543210",
            password_hash=hash_password("Customer@2026"),
            role="customer",
        )
        db.add(demo_customer)
        db.flush()

    # Seed Artist Profile
    profile_img_rel = "/uploads/profile/dhiru_art_avatar.jpg"
    _create_sketch_image(settings.UPLOAD_DIR / "profile" / "dhiru_art_avatar.jpg", "artist", 800, 1000)

    profile = db.query(ArtistProfile).filter(ArtistProfile.user_id == artist_user.id).first()
    if not profile:
        profile = ArtistProfile(
            user_id=artist_user.id,
            artist_name="Dhiru Art",
            profile_photo_url=profile_img_rel,
            bio="I am Dhiru, a passionate portrait & fine-art sketch artist dedicated to capturing timeless human emotions through graphite and charcoal.",
            experience_years=7,
            specializations="Realistic Portraits, Graphite Pencil Sketch, Couple Commissions, Charcoal Realism, Grid Method Teaching",
            portfolio_description="Every custom portrait is drawn by hand on acid-free archival cotton paper using Staedtler Lumograph and willow charcoal, ensuring lasting depth and heirloom clarity.",
            instagram_handle="@dhiru_art_03",
            instagram_url="https://instagram.com/dhiru_art_03",
            contact_number="9881736179",
            email=settings.SEED_ARTIST_EMAIL,
            pricing_config={
                "base_prices": {"single": 1499, "couple": 2499, "group": 3499},
                "extra_person_fee": 700,
                "paper_multipliers": {"A4": 1.0, "A3": 1.35, "A2": 1.8, "A1": 2.4, "A0": 3.1},
            },
        )
        db.add(profile)
        db.flush()

    # Seed Sample Artworks if empty
    if db.query(Artwork).count() == 0:
        sample_artworks = [
            ("Classical Graphite Portrait Study", "Realistic Portrait", "portrait", "Intermediate", "10 hours", True, 245, 42),
            ("Eternal Bond – Couple Sketch", "Couple Portrait", "couple", "Advanced", "14 hours", True, 318, 67),
            ("Velvet Charcoal Eye Study", "Charcoal Drawing", "charcoal", "Beginner", "4 hours", True, 410, 89),
            ("Misty Sahyadri Peaks", "Landscape Drawing", "landscape", "Intermediate", "7 hours", False, 165, 29),
            ("Dancer in Motion – Drapery Study", "Human Sketch", "figure", "Advanced", "9 hours", False, 194, 35),
            ("Luminous Pencil Contour Portrait", "Pencil Sketch", "portrait", "Beginner", "5 hours", False, 276, 51),
            ("Sacred Geometry & Botanical Study", "Special Artwork", "special", "Master", "16 hours", False, 142, 31),
        ]

        created_artworks: list[Artwork] = []
        for idx, (title, cat_name, motif, diff, est_time, featured, views, likes) in enumerate(sample_artworks):
            filename = f"seed_{idx + 1}_{motif}.jpg"
            _create_sketch_image(settings.UPLOAD_DIR / "artworks" / filename, motif)
            art = Artwork(
                title=title,
                slug=slugify(title),
                description=f"Hand-drawn {cat_name.lower()} created with graded graphite and charcoal pencils. Ideal for practicing proportional grid observation.",
                category_id=cat_map[cat_name].id,
                image_url=f"/uploads/artworks/{filename}",
                extra_images=[],
                difficulty=diff,
                estimated_time=est_time,
                grid_enabled=True,
                downloadable_reference=True,
                is_featured=featured,
                is_published=True,
                views_count=views,
                likes_count=likes,
            )
            db.add(art)
            db.flush()
            created_artworks.append(art)

            db.add(GridSetting(
                artwork_id=art.id,
                user_id=None,
                rows=8,
                cols=8,
                line_thickness=1.5,
                opacity=0.75,
                grid_color="#a83c32",
                show_grid=True,
                show_labels=True,
                paper_size="A4",
                highlighted_cells=[],
            ))

        # Seed Tutorials
        t1 = Tutorial(
            title="Mastering Portrait Proportions with an 8×8 Grid",
            slug="mastering-portrait-proportions-grid",
            description="Learn how to align eyes, nose bridge, and jawline accurately using coordinate squares A1–H8 before shading.",
            category_id=cat_map["Realistic Portrait"].id,
            difficulty="Beginner",
            thumbnail_url=created_artworks[0].image_url,
            is_published=True,
            grid_based=True,
            artwork_id=created_artworks[0].id,
        )
        t2 = Tutorial(
            title="Charcoal Depth & Eye Highlight Techniques",
            slug="charcoal-depth-eye-highlights",
            description="Build luminous iris reflections and velvety shadows using compressed charcoal, kneaded eraser, and blending stumps.",
            category_id=cat_map["Charcoal Drawing"].id,
            difficulty="Intermediate",
            thumbnail_url=created_artworks[2].image_url,
            is_published=True,
            grid_based=True,
            artwork_id=created_artworks[2].id,
        )
        t3 = Tutorial(
            title="Pencil Selection Guide (2H to 8B) & Smooth Shading",
            slug="pencil-selection-smooth-shading",
            description="Understand which graphite hardness to choose for crisp construction lines versus rich dark shadows.",
            category_id=cat_map["Pencil Sketch"].id,
            difficulty="Beginner",
            thumbnail_url=created_artworks[5].image_url,
            is_published=True,
            grid_based=False,
            artwork_id=created_artworks[5].id,
        )
        db.add_all([t1, t2, t3])
        db.flush()

        db.add_all([
            TutorialStep(tutorial_id=t1.id, step_number=1, title="Prepare Your Paper & Grid", instruction="Choose an A4 or A3 sheet and mark light 2H grid lines matching the 8×8 studio reference.", image_url=created_artworks[0].image_url),
            TutorialStep(tutorial_id=t1.id, step_number=2, title="Map Key Landmarks Square by Square", instruction="Focus on cells C3–C6 for eye placement, checking where contours cross grid intersections.", image_url=created_artworks[0].image_url),
            TutorialStep(tutorial_id=t1.id, step_number=3, title="Build Midtones & Erase Grid", instruction="Gently lift construction grid lines with a kneaded eraser before layering 2B and 4B shading.", image_url=created_artworks[0].image_url),
            TutorialStep(tutorial_id=t2.id, step_number=1, title="Establish Deep Iris Values", instruction="Block in the pupil with 6B charcoal while keeping the catchlight pure paper white.", image_url=created_artworks[2].image_url),
            TutorialStep(tutorial_id=t2.id, step_number=2, title="Feather Upper Eyelid Shadow", instruction="Use a soft blending stump to cast realistic curvature shadow across the eyeball.", image_url=created_artworks[2].image_url),
            TutorialStep(tutorial_id=t3.id, step_number=1, title="Light Construction with 2H & HB", instruction="Keep initial outlines whisper-light so indentations never show through finished shading.", image_url=created_artworks[5].image_url),
        ])

        # Seed Approved Testimonials
        db.add_all([
            Review(
                user_id=demo_customer.id,
                customer_name="Riya Kulkarni",
                rating=5,
                comment="Ordered an A3 couple portrait for my parents' anniversary. The likeness and graphite detailing left everyone speechless!",
                completed_photo_url=created_artworks[1].image_url,
                status="approved",
                is_featured=True,
            ),
            Review(
                customer_name="Siddharth Nair",
                rating=5,
                comment="The interactive grid tool helped me finish my very first realistic eye sketch cleanly on A4 paper.",
                completed_photo_url=created_artworks[2].image_url,
                status="approved",
                is_featured=True,
            ),
            Review(
                customer_name="Ananya Deshmukh",
                rating=5,
                comment="Super responsive artist on WhatsApp, smooth order tracking, and careful protective packaging.",
                completed_photo_url=created_artworks[0].image_url,
                status="approved",
                is_featured=True,
            ),
        ])

    db.commit()
