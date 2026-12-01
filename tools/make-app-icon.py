"""Komorebi app icon: one golden ginkgo leaf drifting down over raked sand,
# Re-create with:  python3 tools/make-app-icon.py Komorebi/Komorebi/Assets.xcassets/AppIcon.appiconset/AppIcon.png 0.579 0.425
on the splash screen's gradient from dark indigo to periwinkle."""
import sys
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1]
SS = 2            # supersample
N = 1024 * SS
rng = np.random.default_rng(7)

def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], float) / 255

# Design-system colours
TOP = hexc(0x1B1D33)        # splash top (dark indigo)
MID = hexc(0x2B2F4D)        # indigo
BOTTOM = hexc(0x63679E)     # splash bottom (periwinkle)
CREAM = hexc(0xFBEDD6)      # Palette.text
LIGHT_GOLD = hexc(0xFFE3A6)
GOLD = hexc(0xF6CE87)       # Palette.gold
DEEP_GOLD = hexc(0xE2B262)

y, x = np.mgrid[0:N, 0:N].astype(float) / N   # 0..1

# ---- Background gradient (slightly diagonal, like light settling toward the bottom)
t = np.clip(y * 0.9 + x * 0.1, 0, 1)
t = t ** 1.15
g1 = np.clip(t / 0.45, 0, 1)[..., None]
g2 = np.clip((t - 0.45) / 0.55, 0, 1)[..., None]
bg = TOP * (1 - g1) + MID * g1
bg = bg * (1 - g2) + BOTTOM * g2

# ---- Raked sand: two sets of concentric grooves, as in the splash and the garden
def grooves(cx, cy, spacing, fade_r):
    r = np.hypot(x - cx, y - cy)
    p = (r / spacing) % 1.0
    # valley (dark) with a lit ridge just after it, soft like the splash ripples
    valley = np.exp(-((p - 0.5) / 0.16) ** 2)
    ridge = np.exp(-((p - 0.78) / 0.10) ** 2)
    w = np.clip(1.25 - r / fade_r, 0, 1)
    return (-0.10 * valley + 0.06 * ridge) * w

shade = grooves(-0.18, 1.12, 0.042, 1.6) + 0.8 * grooves(1.22, -0.12, 0.042, 1.0)
# where the two sets meet, keep the stronger one (like raked rings crossing)
shade = np.clip(shade, -0.105, 0.07)
bg = bg * (1 + shade[..., None])

# ---- Soft shadow of the leaf on the sand (it floats above the ground)
def leaf_mask(cx, cy, R, rot, rough=0.0):
    """Ginkgo fan. (cx, cy) = stem base where it meets the blade. rot = direction the fan opens (radians, 0 = up)."""
    dx, dy = x - cx, y - cy
    # rotate into leaf space where the fan opens toward -y (up)
    c, s = np.cos(-rot), np.sin(-rot)
    lx = dx * c - dy * s
    ly = dx * s + dy * c
    r = np.hypot(lx, ly) / R
    th = np.arctan2(lx, -ly)                      # 0 = straight out from the stem
    # concave sides: the fan widens as it grows
    th_max = np.radians(58) * np.clip(r, 0, None) ** 0.55
    # outer edge: gently scalloped arc
    edge = 1.0 + 0.018 * np.cos(th * 11) - 0.06 * (th / np.radians(58)) ** 4
    # central notch: a V cut from the outer edge
    notch_start = 0.74
    notch = np.radians(4.5) * np.clip((r - notch_start) / (1 - notch_start), 0, None)
    inside_ang = np.radians(58) * 1.0
    m_side = (th_max - np.abs(th)) * r * R        # distance-ish to side, in px units of canvas fraction
    m_edge = (edge - r) * R
    m_notch = (np.abs(th) - notch) * r * R
    m = np.minimum(m_side, m_edge)
    m = np.where(r > notch_start, np.minimum(m, m_notch), m)
    m = np.where(-ly < 0, -1, m)                   # nothing behind the stem base
    return m, r, th

R = 0.36
rot = np.radians(205)          # fan opens down and slightly left; stem trails up and right: falling
# base positioned so the whole leaf is centred in the icon
bx, by = float(sys.argv[2]), float(sys.argv[3])
m, rr, th = leaf_mask(bx, by, R, rot)

# shadow: same shape, lower right, blurred
sm, _, _ = leaf_mask(bx + 0.06, by + 0.075, R * 0.97, rot + np.radians(-6))
shadow = (sm > 0).astype(float)
sh_img = Image.fromarray((shadow * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(28 * SS))
shadow = np.asarray(sh_img, float) / 255
bg = bg * (1 - 0.34 * shadow[..., None])

# ---- Leaf colour: deep gold at the stem, glowing gold mid-blade, cream at the outer edge
k = np.clip(rr, 0, 1)[..., None]
leaf = np.where(k < 0.5, DEEP_GOLD * (1 - k / 0.5) + GOLD * (k / 0.5),
                GOLD * (1 - (k - 0.5) / 0.5) + LIGHT_GOLD * ((k - 0.5) / 0.5))
# light from upper left: the side of the fan facing it is a touch brighter, toward cream
side = np.clip(0.5 + 0.5 * np.sin(th + np.radians(25)), 0, 1)[..., None]
leaf = leaf * (1 - 0.35 * side * k) + CREAM * (0.35 * side * k)
# fine veins fanning out from the stem
veins = 0.5 + 0.5 * np.cos(th * 70)
leaf = leaf * (1 - 0.035 * (veins ** 6)[..., None] * k)

# grainy, speckled edge like the splash leaves
px = 1.0 / N
noise = rng.random((N, N))
edge_soft = 5 * SS * px
alpha = np.clip((m + (noise - 0.5) * 2 * edge_soft) / (1.2 * px), 0, 1)
# a few loose specks just outside the edge
specks = (m < 0) & (m > -9 * SS * px) & (noise > 0.985 + (-m / (9 * SS * px)) * 0.012)
alpha = np.maximum(alpha, specks * 0.9)

# ---- Stem: a slender curve trailing up and to the right, dotted at its tip like the splash
stem = np.zeros((N, N))
L = 0.15
steps = 900
for i in range(steps):
    u = i / (steps - 1)
    ang = rot + np.pi + np.radians(-14) * u        # curves as the wind catches it
    sx = bx + np.sin(ang) * L * u * 1.0 + 0.012 * np.sin(u * np.pi)
    sy = by - np.cos(ang) * L * u * 1.0
    w = (0.0075 * (1 - 0.55 * u)) * N
    cxp, cyp = sx * N, sy * N
    x0, x1 = int(cxp - w - 2), int(cxp + w + 3)
    y0, y1 = int(cyp - w - 2), int(cyp + w + 3)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    d = np.hypot(xx - cxp, yy - cyp)
    keep = np.clip(w - d + 1, 0, 1)
    stem[y0:y1, x0:x1] = np.maximum(stem[y0:y1, x0:x1], keep)
# speckles drifting off the stem tip, like the splash leaves
tip_ang = rot + np.pi + np.radians(-14)
tx, ty = bx + np.sin(tip_ang) * L, by - np.cos(tip_ang) * L
for i in range(140):
    u = rng.random() ** 1.6
    d = 0.003 + u * 0.06
    a_ = tip_ang + np.radians(-16) * u + rng.normal(0, 0.012 + 0.06 * u)
    px_, py_ = (tx + np.sin(a_) * d) * N, (ty - np.cos(a_) * d) * N
    rad = (0.8 + 1.6 * rng.random() * (1 - u)) * SS
    if rng.random() < u * 0.7: continue
    x0, y0 = int(px_ - rad - 1), int(py_ - rad - 1)
    yy, xx = np.mgrid[y0:y0 + int(2 * rad + 3), x0:x0 + int(2 * rad + 3)]
    keep = np.clip(rad - np.hypot(xx - px_, yy - py_) + 0.5, 0, 1) * (0.95 - 0.5 * u)
    stem[y0:y0 + keep.shape[0], x0:x0 + keep.shape[1]] = np.maximum(stem[y0:y0 + keep.shape[0], x0:x0 + keep.shape[1]], keep)
stem_col = DEEP_GOLD * 0.75 + GOLD * 0.25

# ---- Composite
img = bg.copy()
a = alpha[..., None]
img = img * (1 - a) + leaf * a
sa = (stem * (alpha < 0.5))[..., None]
img = img * (1 - sa) + stem_col * sa

# ---- Downsample, then add sand / paper grain at final resolution
out = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
arr = np.asarray(out, float) / 255
g = rng.normal(0, 1, (1024, 1024))[..., None]
arr = arr * (1 + 0.035 * g)
# a scatter of sand specks (light and dark), as in the garden
sp = rng.random((1024, 1024))
leaf_small = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).resize((1024, 1024), Image.BILINEAR), float) / 255
on_sand = leaf_small < 0.1
arr = np.where(((sp > 0.9965) & on_sand)[..., None], arr * 0.6 + CREAM * 0.4 * 0.55, arr)
arr = np.where(((sp < 0.004) & on_sand)[..., None], arr * 0.78, arr)
Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGB").save(OUT, optimize=True)
ys, xs = np.nonzero((alpha > 0.5) | (stem > 0.5))
print("bbox centre", (xs.min() + xs.max()) / 2 / N, (ys.min() + ys.max()) / 2 / N, "size", (xs.max()-xs.min())/N, (ys.max()-ys.min())/N)
print("saved", OUT)
