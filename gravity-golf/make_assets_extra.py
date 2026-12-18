"""Extra art for Gravity Golf: sector backgrounds, asteroids, beams, black hole. Usage: python3 make_assets_extra.py OUTDIR"""
import sys, os, math
import numpy as np, cv2, cairocffi as cairo

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)


def save_rgba(name, a):
    a = np.clip(a * 255, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(OUT, name), cv2.cvtColor(a, cv2.COLOR_RGBA2BGRA))


def fbm(h, w, octaves=6, base=4, persist=0.55, seed=0):
    r = np.random.default_rng(seed)
    acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0
    for o in range(octaves):
        n = base * 2 ** o
        g = r.random((n + 1, n + 1)).astype(np.float32)
        acc += amp * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
        tot += amp; amp *= persist
    acc /= tot
    return (acc - acc.min()) / (acc.max() - acc.min() + 1e-9)


def grad(t, stops):
    ps = np.array([s[0] for s in stops]); cs = np.array([s[1] for s in stops], np.float32) / 255
    out = np.zeros(t.shape + (3,), np.float32)
    for c in range(3): out[..., c] = np.interp(t, ps, cs[:, c])
    return out


# ---------------------------------------------------------------- sector backgrounds: same recipe as bg.jpg, new colours
def make_bg(name, base_stops, clouds, seed0):
    W, H = 1600, 1000
    rng = np.random.default_rng(seed0)
    yy = np.mgrid[0:H, 0:W][0].astype(np.float32)
    img = grad(yy / H, base_stops)
    for k, (col, strength) in enumerate(clouds):
        n = fbm(H, W, 6, 2, 0.6, seed0 + k + 1)
        m = np.clip((n - 0.45) * 2.4, 0, 1) ** 2
        m = cv2.GaussianBlur(m, (0, 0), 6)
        img += m[..., None] * np.array(col, np.float32)[None, None] / 255 * strength
    d = fbm(H, W, 5, 3, 0.6, seed0 + 9); img *= (0.75 + 0.25 * d)[..., None]
    for _ in range(1400):
        x, y = rng.integers(0, W), rng.integers(0, H); b = rng.random() ** 3 * 0.8 + 0.1
        tint = np.array([1, 1, 1]) if rng.random() < .7 else np.array([.7, .85, 1]) if rng.random() < .5 else np.array([1, .9, .7])
        img[y, x] = np.maximum(img[y, x], tint * b)
    glow = cv2.GaussianBlur(img, (0, 0), 1.2)
    img = np.maximum(img, glow * 1.3)
    cv2.imwrite(os.path.join(OUT, name), cv2.cvtColor(np.clip(img * 255, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])


make_bg("bg2.jpg", [(0, (3, 12, 22)), (0.6, (5, 24, 36)), (1, (8, 30, 40))],
        [((40, 170, 175), .4), ((40, 100, 215), .38), ((80, 210, 150), .14)], 100)
make_bg("bg3.jpg", [(0, (16, 5, 10)), (0.6, (34, 9, 18)), (1, (44, 12, 16))],
        [((240, 100, 45), .5), ((210, 45, 120), .4), ((255, 190, 80), .22)], 200)

# ---------------------------------------------------------------- asteroids: 3 variants, 160px; mean radius = 64px (collider r maps to 64)
S = 160
v, u = np.mgrid[0:S, 0:S].astype(np.float32)
x = (u + .5 - S / 2) / 64; y = (v + .5 - S / 2) / 64
ang = np.arctan2(y, x); rr = np.sqrt(x * x + y * y)
for k in range(3):
    rng = np.random.default_rng(300 + k)
    # bumpy outline from a few sine harmonics
    edge = np.ones_like(ang)
    for h in range(2, 7):
        edge += rng.uniform(-.05, .05) * np.cos(h * ang + rng.uniform(0, 6.28))
    inside = rr < edge
    aa = np.clip((edge - rr) * 64 + .5, 0, 1)
    # surface: noise + craters
    n = fbm(S, S, 5, 4, .55, 310 + k)
    col = grad(n, [(0, (70, 62, 66)), (.5, (120, 108, 104)), (1, (170, 158, 148))])
    for _ in range(7):
        cx, cy, cr = rng.uniform(-.6, .6), rng.uniform(-.6, .6), rng.uniform(.1, .25)
        dd = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / cr
        rim = np.exp(-((dd - 1) ** 2) * 18) * .25; bowl = np.clip(1 - dd, 0, 1) * .35
        col *= (1 - bowl + rim)[..., None]
    # lighting: fake normal from radial position + noise bumps
    z = np.sqrt(np.clip(1 - (rr / np.maximum(edge, 1e-3)) ** 2, 0, 1))
    gx = cv2.Sobel(n, cv2.CV_32F, 1, 0) * 2; gy = cv2.Sobel(n, cv2.CV_32F, 0, 1) * 2
    nx, ny, nz = x / np.maximum(edge, 1e-3) - gx * .3, y / np.maximum(edge, 1e-3) - gy * .3, z + .2
    ln = np.sqrt(nx * nx + ny * ny + nz * nz); nx, ny, nz = nx / ln, ny / ln, nz / ln
    L = np.array([-.55, -.6, .58]); L /= np.linalg.norm(L)
    shade = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1) * .95 + .12
    rgb = col * shade[..., None]
    rim = np.clip(1 - z, 0, 1) ** 4 * .25
    rgb += rim[..., None] * np.array([.5, .6, .9])
    save_rgba(f"rock{k}.png", np.dstack([rgb, aa]))


# ---------------------------------------------------------------- beam tile (64 x 16, tiles along x) + end cap
def surface(w, h):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); return s, cairo.Context(s)


s, c = surface(64, 16)
lg = cairo.LinearGradient(0, 0, 0, 16)
for t, g in [(0, .35), (.2, .85), (.45, .62), (.55, .5), (.8, .4), (1, .2)]:
    lg.add_color_stop_rgb(t, g * .9, g * .95, g * 1.05)
c.rectangle(0, 0, 64, 16); c.set_source(lg); c.fill()
c.rectangle(0, 7, 64, 2); c.set_source_rgba(.35, .95, 1, .9); c.fill()        # light strip
for xx in (8, 40):                                                                 # rivets
    for yy in (3.5, 12.5):
        c.arc(xx, yy, 1.4, 0, 2 * math.pi); c.set_source_rgba(.15, .17, .22, .8); c.fill()
        c.arc(xx - .4, yy - .4, .6, 0, 2 * math.pi); c.set_source_rgba(1, 1, 1, .6); c.fill()
c.rectangle(30, 0, 1.5, 16); c.set_source_rgba(0, 0, 0, .35); c.fill()          # panel seam
s.write_to_png(os.path.join(OUT, "beam.png"))

s, c = surface(32, 32)
rg = cairo.RadialGradient(13, 12, 1, 16, 16, 14)
rg.add_color_stop_rgb(0, .95, .97, 1); rg.add_color_stop_rgb(.6, .55, .58, .66); rg.add_color_stop_rgb(1, .25, .27, .33)
c.arc(16, 16, 13, 0, 2 * math.pi); c.set_source(rg); c.fill()
c.arc(16, 16, 5, 0, 2 * math.pi); c.set_source_rgba(.35, .95, 1, 1); c.fill()
s.write_to_png(os.path.join(OUT, "cap.png"))

# ---------------------------------------------------------------- black hole: accretion disk (rotates) + core (static), 256px
S = 256
v, u = np.mgrid[0:S, 0:S].astype(np.float32)
x = (u + .5) / S * 2 - 1; y = (v + .5) / S * 2 - 1
r = np.sqrt(x * x + y * y); a = np.arctan2(y, x)
# disk spans r 0.3..1.0 (core is r < 0.3 -> 12px collider = 0.3 * 40)
swirl = (a + r * 7) % (2 * math.pi)
streak = 0.5 + 0.5 * np.sin(swirl * 5 + fbm(S, S, 4, 4, .5, 400) * 6)
band = np.clip((r - .3) / .08, 0, 1) * np.clip((1 - r) / .5, 0, 1) ** 1.6
heat = np.clip(1 - (r - .3) / .7, 0, 1)
col = grad(heat, [(0, (120, 30, 60)), (.4, (240, 100, 40)), (.75, (255, 200, 110)), (1, (255, 250, 230))])
alpha = band * (.45 + .55 * streak)
save_rgba("bh_disk.png", np.dstack([col, alpha]))
core = np.zeros((S, S, 4), np.float32)
ring = np.exp(-((r - .31) / .025) ** 2)                     # photon ring
core[..., :3] = np.dstack([np.ones_like(r), .85 * np.ones_like(r), .6 * np.ones_like(r)]) * ring[..., None]
core[..., 3] = np.maximum(np.clip((.3 - r) / .01, 0, 1), ring * .9)
save_rgba("bh_core.png", core)
print("done")
