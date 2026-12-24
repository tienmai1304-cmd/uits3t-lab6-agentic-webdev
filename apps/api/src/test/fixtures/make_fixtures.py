"""Writes the image fixtures next to this file, with a real encoder (Pillow 11.3 or newer).

The images are committed, so this only runs to change them:  python make_fixtures.py
"""
from pathlib import Path

from PIL import Image
from PIL.PngImagePlugin import PngInfo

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

# The metadata a camera and a photo editor leave behind. XMP is XML inside the image, so it
# starts with "<?xpacket": the scanner for hidden content must not take that for code.
XMP = """<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="XMP Core 6.0.0">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmp:CreatorTool="Example Photo Editor 1.0" xmp:CreateDate="2026-01-02T03:04:05">
   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">Fans &lt;3 the club &amp; its script</rdf:li></rdf:Alt></dc:description>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
""" + " " * 200 + """
<?xpacket end="w"?>"""

exif = Image.Exif()
exif[0x010F] = "Example Camera"  # Make
exif[0x0110] = "Model MZ-1"  # Model: "MZ" in plain text is not an executable
exif[0x0131] = "Example Photo Editor 1.0"  # Software
exif[0x0132] = "2026:01:02 03:04:05"  # DateTime

img.save(HERE / "metadata.jpg", quality=85, exif=exif, xmp=XMP.encode())
img.save(HERE / "metadata.webp", quality=80, exif=exif, xmp=XMP.encode())
info = PngInfo()
info.add_itxt("XML:com.adobe.xmp", XMP)
img.save(HERE / "metadata.png", exif=exif, pnginfo=info)
