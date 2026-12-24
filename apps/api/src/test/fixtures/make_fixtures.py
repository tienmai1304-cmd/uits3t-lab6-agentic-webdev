"""Writes the image fixtures next to this file, with a real encoder (Pillow 11.3 or newer).

The images are committed, so this only runs to change them:  python make_fixtures.py
"""
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent


def picture() -> Image.Image:
    """A small gradient, so the encoders have something to compress."""
    img = Image.new("RGB", (32, 32))
    img.putdata([(x * 8, y * 8, (x * y) % 256) for y in range(32) for x in range(32)])
    return img


img = picture()
img.save(HERE / "plain.jpg", quality=85)
img.save(HERE / "progressive.jpg", quality=85, progressive=True)
img.save(HERE / "plain.png")
img.save(HERE / "lossy.webp", quality=80)
img.save(HERE / "lossless.webp", lossless=True)
img.save(HERE / "plain.gif")
img.save(HERE / "plain.avif", quality=60)
