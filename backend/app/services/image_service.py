import io
import uuid
from pathlib import Path
from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps
from ..config import settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


async def save_validated_image(upload: UploadFile, subfolder: str) -> str:
    if not upload or not upload.filename:
        raise HTTPException(status_code=400, detail="No image file provided")

    data = await upload.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(data) > settings.MAX_UPLOAD_BYTES:
        mb = settings.MAX_UPLOAD_BYTES // (1024 * 1024)
        raise HTTPException(status_code=413, detail=f"Image exceeds maximum size of {mb} MB")

    try:
        img = Image.open(io.BytesIO(data))
        img.verify()
        img = Image.open(io.BytesIO(data))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid or corrupted image file") from exc

    fmt = (img.format or "").upper()
    if fmt not in ALLOWED_FORMATS:
        raise HTTPException(status_code=400, detail="Unsupported image type. Allowed: JPG, PNG, WEBP")

    # Normalize EXIF orientation and strip metadata safely
    img = ImageOps.exif_transpose(img)
    if fmt == "JPEG" and img.mode in ("RGBA", "P"):
        img = img.convert("RGB")

    ext = "jpg" if fmt == "JPEG" else fmt.lower()
    target_dir = settings.UPLOAD_DIR / subfolder
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{ext}"
    dest: Path = target_dir / filename

    save_kwargs = {"quality": 90} if fmt in ("JPEG", "WEBP") else {"optimize": True}
    img.save(dest, format=fmt, **save_kwargs)

    return f"/uploads/{subfolder}/{filename}"


def resolve_local_upload_path(media_url: str) -> Path:
    if not media_url.startswith("/uploads/"):
        raise HTTPException(status_code=400, detail="Invalid artwork image path")
    rel = media_url.removeprefix("/uploads/")
    candidate = (settings.UPLOAD_DIR / rel).resolve()
    if not str(candidate).startswith(str(settings.UPLOAD_DIR.resolve())) or not candidate.exists():
        raise HTTPException(status_code=404, detail="Artwork image file not found")
    return candidate
