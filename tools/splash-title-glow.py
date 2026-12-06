"""Add a soft dark glow behind the KOMOREBI title on the splash so it reads against the leaf (WCAG 1.4.3)."""
# Usage: python3 tools/splash-title-glow.py <original splash.png> <out.png> 0.75   (run on the original Figma export, once)
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out, strength = sys.argv[1], sys.argv[2], float(sys.argv[3])
im = np.asarray(Image.open(src).convert("RGB"), float)
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

# The title: bluish-white letters in the middle band of the screen (the leaf is warm, never bluer than red).
box = np.zeros((H, W), bool); box[630:705, 170:445] = True
core = box & (b > r + 4) & (lum > 185)

def lum_rel(c):
    c = c / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]

NAVY = np.array([0x14, 0x17, 0x26], float)
m = Image.fromarray((core * 255).astype(np.uint8))
near = np.asarray(m.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(6)), float) / 255
wide = np.asarray(m.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(18)), float) / 255
glow = np.clip(np.maximum(near * 1.4, wide * 0.9), 0, 1) * strength
glow = glow * (1 - core)                     # never darken the letters themselves
outim = im * (1 - glow[..., None]) + NAVY * glow[..., None]
Image.fromarray(np.clip(outim, 0, 255).round().astype(np.uint8)).save(out, optimize=True)

# Contrast check: letter colour vs every background pixel 2–4 px outside the letters.
L_text = lum_rel(np.array([[[232, 243, 254]]], float))[0, 0]
ring = (np.asarray(m.filter(ImageFilter.MaxFilter(9)), bool)) & ~np.asarray(m.filter(ImageFilter.MaxFilter(5)), bool)
Lb = lum_rel(outim[ring])
cr = (L_text + 0.05) / (Lb + 0.05)
Lb0 = lum_rel(im[ring]); cr0 = (L_text + 0.05) / (Lb0 + 0.05)
print(f"letters found: {core.sum()} px | before: min {cr0.min():.2f}:1  | after: min {cr.min():.2f}:1, 1st pct {np.percentile(cr,1):.2f}:1, median {np.median(cr):.2f}:1")
