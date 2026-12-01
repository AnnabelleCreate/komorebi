"""Komorebi app icon.

The leaf is the sand garden's ginkgo leaf exactly as GardenView draws it (leafPath + drawLeaf in
Komorebi/Features/Garden/GardenView.swift, angle from GardenEngine): a flat #F6CE87 fan with a notch,
a #C9A262 stem, and the same soft drop shadow, scaled up. The background is the splash gradient (dark
indigo to periwinkle) with a single set of concentric rake rings, so no rake lines cross.

Usage: python3 tools/make-app-icon.py <out.png>
"""
import math
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
SIZE = 1024
SS = 4                      # supersampling for smooth edges
N = SIZE * SS
rng = np.random.default_rng(7)


def hexc(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], float) / 255


TOP, MID, BOTTOM = hexc(0x1B1D33), hexc(0x2B2F4D), hexc(0x63679E)
CREAM = hexc(0xFBEDD6)
LEAF = (0xF6, 0xCE, 0x87)        # GardenPalette.leaf
LEAF_LINE = (0xC9, 0xA2, 0x62)   # GardenPalette.night.leafLine
SHADOW_RGB, SHADOW_A = hexc(0x080912), 0.5   # GardenPalette.night.shadow

# ---------------- Background (computed at final size) ----------------
y, x = np.mgrid[0:SIZE, 0:SIZE].astype(float) / SIZE
t = np.clip(y * 0.9 + x * 0.1, 0, 1) ** 1.15
g1 = np.clip(t / 0.45, 0, 1)[..., None]
g2 = np.clip((t - 0.45) / 0.55, 0, 1)[..., None]
bg = (TOP * (1 - g1) + MID * g1) * (1 - g2) + BOTTOM * g2

# One set of concentric rake rings, centred off the lower-left corner: every groove is a full,
# evenly spaced circle around the same point, so no two lines ever meet or cross.
r = np.hypot(x + 0.18, y - 1.12)
p = (r / 0.042) % 1.0
valley = np.exp(-((p - 0.5) / 0.16) ** 2)
ridge = np.exp(-((p - 0.78) / 0.10) ** 2)
shade = -0.10 * valley + 0.06 * ridge
bg = bg * (1 + shade[..., None])

# Sand grain and specks, as in the garden
bg = bg * (1 + 0.035 * rng.normal(0, 1, (SIZE, SIZE))[..., None])
sp = rng.random((SIZE, SIZE))
bg = np.where((sp > 0.9965)[..., None], bg * 0.6 + CREAM * 0.22, bg)
bg = np.where((sp < 0.004)[..., None], bg * 0.78, bg)

# ---------------- The garden leaf ----------------
R = 0.30 * N                 # leaf radius in the icon
ANGLE = -0.55                # GardenEngine: GardenLeaf(..., angle: -0.55)
k = R / 15.0                 # the garden draws it at r = 15; everything else scales with it


def arc(a0, a1, steps=200):
    return [(R * math.cos(a), R * math.sin(a)) for a in np.linspace(a0, a1, steps)]


# leafPath(r): move to the stem base, arc 1.12pi -> 1.47pi, line to the notch, arc 1.53pi -> 1.88pi, close.
pts = [(0.0, 0.0)] + arc(math.pi * 1.12, math.pi * 1.47) + [(0.0, -R * 0.62)] + arc(math.pi * 1.53, math.pi * 1.88)
stem = [(0.0, 0.0), (0.0, R * 0.9)]          # stem line, width 1.2 at r = 15


def place(points, cx, cy, dx=0.0, dy=0.0):
    # layer.rotate(by: angle) in SwiftUI's y-down space, then translate
    c, s = math.cos(ANGLE), math.sin(ANGLE)
    out = []
    for px, py in points:
        out.append((cx + px * c - py * s + dx, cy + px * s + py * c + dy))
    return out


# centre the leaf (fan + stem) in the icon
probe = place(pts + stem, 0, 0)
xs, ys = [q[0] for q in probe], [q[1] for q in probe]
cx = N / 2 - (min(xs) + max(xs)) / 2
cy = N / 2 - (min(ys) + max(ys)) / 2

# Shadow: same shape, offset (2, 3) and blurred 2 at garden scale
sh = Image.new("L", (N, N), 0)
ImageDraw.Draw(sh).polygon(place(pts, cx, cy, 2 * k, 3 * k), fill=255)
sh = sh.filter(ImageFilter.GaussianBlur(2 * k)).resize((SIZE, SIZE), Image.LANCZOS)
sha = (np.asarray(sh, float) / 255 * SHADOW_A)[..., None]
img = bg * (1 - sha) + SHADOW_RGB * sha

# Leaf fill, then the stem stroked on top (butt caps, as SwiftUI's default stroke)
leaf = Image.new("RGBA", (N, N), (0, 0, 0, 0))
d = ImageDraw.Draw(leaf)
d.polygon(place(pts, cx, cy), fill=LEAF + (255,))
s0, s1 = place(stem, cx, cy)
w = 1.2 * k / 2
ux, uy = s1[0] - s0[0], s1[1] - s0[1]
ln = math.hypot(ux, uy)
nx, ny = -uy / ln * w, ux / ln * w
d.polygon([(s0[0] + nx, s0[1] + ny), (s1[0] + nx, s1[1] + ny), (s1[0] - nx, s1[1] - ny), (s0[0] - nx, s0[1] - ny)],
          fill=LEAF_LINE + (255,))
leaf = leaf.resize((SIZE, SIZE), Image.LANCZOS)
la = np.asarray(leaf, float) / 255
a = la[..., 3:4]
img = img * (1 - a) + la[..., :3] * a

Image.fromarray((np.clip(img, 0, 1) * 255).round().astype(np.uint8), "RGB").save(OUT, optimize=True)
print("saved", OUT)
