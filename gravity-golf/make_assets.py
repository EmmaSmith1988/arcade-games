"""Generate original art + sound for Gravity Golf HD. Usage: python3 make_assets.py OUTDIR"""
import sys, os, math, wave
import numpy as np, cv2, cairocffi as cairo

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(42)


def save_rgba(name, a):  # a: float HxWx4 in 0..1, straight alpha, RGBA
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


def grad(t, stops):  # t HxW in 0..1 -> HxWx3 through colour stops [(pos,(r,g,b))]
    ps = np.array([s[0] for s in stops]); cs = np.array([s[1] for s in stops], np.float32) / 255
    out = np.zeros(t.shape + (3,), np.float32)
    for c in range(3): out[..., c] = np.interp(t, ps, cs[:, c])
    return out


# ---------------------------------------------------------------- background (2x: 1600x1000)
W, H = 1600, 1000
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
base = grad(yy / H, [(0, (6, 7, 26)), (0.6, (16, 10, 44)), (1, (26, 12, 52))])
img = base.copy()
for seed, col, strength in [(1, (120, 60, 200), .55), (2, (30, 140, 190), .45), (3, (220, 70, 140), .30)]:
    n = fbm(H, W, 6, 2, 0.6, seed)
    m = np.clip((n - 0.45) * 2.4, 0, 1) ** 2
    m = cv2.GaussianBlur(m, (0, 0), 6)
    img += m[..., None] * np.array(col, np.float32)[None, None] / 255 * strength
# dark dust lanes
d = fbm(H, W, 5, 3, 0.6, 9); img *= (0.75 + 0.25 * d)[..., None]
# baked faint stars
for _ in range(1400):
    x, y = rng.integers(0, W), rng.integers(0, H); b = rng.random() ** 3 * 0.8 + 0.1
    tint = np.array([1, 1, 1]) if rng.random() < .7 else np.array([.7, .85, 1]) if rng.random() < .5 else np.array([1, .9, .7])
    img[y, x] = np.maximum(img[y, x], tint * b)
glow = cv2.GaussianBlur(img, (0, 0), 1.2)
img = np.maximum(img, glow * 1.3)
cv2.imwrite(os.path.join(OUT, "bg.jpg"), cv2.cvtColor(np.clip(img * 255, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])

# ---------------------------------------------------------------- planets (256px, surface + shared shading)
S = 256
v, u = np.mgrid[0:S, 0:S].astype(np.float32)
x = (u + .5) / S * 2 - 1; y = (v + .5) / S * 2 - 1
r2 = x * x + y * y
inside = r2 <= 1
z = np.sqrt(np.clip(1 - r2, 0, 1))
aa = np.clip((1 - np.sqrt(r2)) * S / 2 + .5, 0, 1)  # antialiased edge
# sphere-ish texture coords
lon = np.arctan2(x, z + 1e-6); lat = np.arcsin(np.clip(y, -1, 1))
TU = ((lon / math.pi + 1) / 2 * (S - 1)).astype(np.float32); TV = ((lat / (math.pi / 2) + 1) / 2 * (S - 1)).astype(np.float32)


def sphere_sample(flat):
    return cv2.remap(flat.astype(np.float32), TU, TV, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def planet(name, colour_fn, seed):
    flat = colour_fn(seed)
    rgb = np.dstack([sphere_sample(flat[..., c]) for c in range(3)])
    save_rgba(name, np.dstack([rgb, aa]))


def lava(seed):
    n = fbm(S, S, 6, 3, .55, seed); c = fbm(S, S, 5, 6, .5, seed + 50)
    col = grad(n, [(0, (60, 18, 20)), (.45, (150, 40, 40)), (.7, (210, 90, 70)), (1, (255, 170, 120))])
    cracks = np.clip(1 - np.abs(c - .5) * 22, 0, 1)
    return col + cracks[..., None] * np.array([1, .55, .1]) * .9


def ocean(seed):
    n = fbm(S, S, 6, 3, .55, seed)
    col = grad(n, [(0, (10, 40, 110)), (.52, (30, 100, 190)), (.56, (220, 210, 150)), (.62, (60, 150, 80)), (.8, (40, 110, 60)), (1, (240, 250, 255))])
    cl = fbm(S, S, 6, 4, .6, seed + 7); cl = np.clip((cl - .55) * 3, 0, 1)
    return col * (1 - cl[..., None]) + cl[..., None] * .97


def gas(seed):
    n = fbm(S, S, 5, 3, .55, seed)
    bands = (np.mgrid[0:S, 0:S][0] / S * 9 + n * 2.2) % 1
    return grad(bands, [(0, (240, 210, 140)), (.3, (205, 150, 80)), (.55, (250, 230, 180)), (.8, (180, 110, 60)), (1, (240, 210, 140))])


def crystal(seed):
    n = fbm(S, S, 6, 4, .5, seed); m = fbm(S, S, 4, 8, .5, seed + 3)
    col = grad(n, [(0, (40, 20, 90)), (.5, (120, 70, 200)), (.75, (190, 140, 255)), (1, (240, 220, 255))])
    facets = (np.floor(m * 7) / 7)[..., None]
    return col * (.7 + .5 * facets)


for i, (fn, sd) in enumerate([(lava, 11), (ocean, 22), (gas, 33), (crystal, 44)]):
    planet(f"planet{i}.png", fn, sd)

# shading overlay: transparent where lit, dark terminator, specular, rim light
L = np.array([-.55, -.6, .58]); L /= np.linalg.norm(L)
ndl = x * L[0] + y * L[1] + z * L[2]
dark = np.clip(.95 - (ndl * .5 + .5) * 1.15, 0, .82)
spec = np.clip(ndl, 0, 1) ** 24 * .35
rim = np.clip(1 - z, 0, 1) ** 3 * .55
rgb = np.zeros((S, S, 3), np.float32)
alpha = np.clip(dark + spec + rim * .6, 0, 1)
tot = dark + spec + rim + 1e-6
rgb = (spec[..., None] * 1 + rim[..., None] * np.array([.6, .8, 1])) / tot[..., None]
save_rgba("shade.png", np.dstack([rgb, alpha * aa]))

# glow halo (additive) 256
d = np.sqrt(r2)
g = np.clip(1 - d, 0, 1) ** 2.2
save_rgba("glow.png", np.dstack([np.ones((S, S, 3)), g]))

# ---------------------------------------------------------------- cairo helpers
def surface(w, h):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); return s, cairo.Context(s)


def write(s, name):
    s.write_to_png(os.path.join(OUT, name))


# ball 64px (logical 14px)
s, c = surface(64, 64)
pat = cairo.RadialGradient(24, 22, 2, 32, 32, 30)
pat.add_color_stop_rgb(0, 1, 1, 1); pat.add_color_stop_rgb(.7, .9, .92, .97); pat.add_color_stop_rgb(1, .62, .66, .78)
c.arc(32, 32, 29, 0, 2 * math.pi); c.set_source(pat); c.fill_preserve(); c.set_source_rgba(.4, .45, .6, .6); c.set_line_width(1.5); c.stroke()
for ring, cnt in [(0, 1), (9, 6), (18, 12)]:  # dimples
    for k in range(cnt):
        a = k / cnt * 2 * math.pi + ring
        px, py = 32 + math.cos(a) * ring, 32 + math.sin(a) * ring
        c.arc(px + .6, py + .6, 2.4, 0, 2 * math.pi); c.set_source_rgba(.45, .5, .65, .28 * (1 - ring / 40)); c.fill()
c.arc(23, 21, 6, 0, 2 * math.pi); c.set_source_rgba(1, 1, 1, .7); c.fill()
write(s, "ball.png")

# soft particle 32px and star sparkle 32px
s, c = surface(32, 32)
p = cairo.RadialGradient(16, 16, 0, 16, 16, 16); p.add_color_stop_rgba(0, 1, 1, 1, 1); p.add_color_stop_rgba(.35, 1, 1, 1, .6); p.add_color_stop_rgba(1, 1, 1, 1, 0)
c.set_source(p); c.paint(); write(s, "spark.png")
s, c = surface(32, 32)
c.translate(16, 16)
c.move_to(0, -15); c.curve_to(1.5, -2, 2, -1.5, 15, 0); c.curve_to(2, 1.5, 1.5, 2, 0, 15); c.curve_to(-1.5, 2, -2, 1.5, -15, 0); c.curve_to(-2, -1.5, -1.5, -2, 0, -15)
c.set_source_rgba(1, 1, 1, 1); c.fill()
p = cairo.RadialGradient(0, 0, 0, 0, 0, 6); p.add_color_stop_rgba(0, 1, 1, 1, 1); p.add_color_stop_rgba(1, 1, 1, 1, 0); c.set_source(p); c.paint()
write(s, "sparkle.png")

# portal / hole 128px (logical 30px + swirl) : spiral arms, rotated in-game
s, c = surface(128, 128); c.translate(64, 64)
p = cairo.RadialGradient(0, 0, 0, 0, 0, 62); p.add_color_stop_rgba(0, 0, 0, 0, 1); p.add_color_stop_rgba(.42, .02, .0, .08, 1)
p.add_color_stop_rgba(.55, .55, .2, .9, .9); p.add_color_stop_rgba(.75, .3, .7, 1, .45); p.add_color_stop_rgba(1, .3, .7, 1, 0)
c.arc(0, 0, 62, 0, 2 * math.pi); c.set_source(p); c.fill()
for arm in range(5):
    c.save(); c.rotate(arm * 2 * math.pi / 5)
    c.move_to(26, 0)
    for t in np.linspace(0, 1, 40):
        rr = 26 + t * 34; a = t * 2.2
        c.line_to(rr * math.cos(a), rr * math.sin(a))
    c.set_source_rgba(.85, .75, 1, .55); c.set_line_width(3.5); c.set_line_cap(cairo.LINE_CAP_ROUND); c.stroke(); c.restore()
c.arc(0, 0, 25, 0, 2 * math.pi); c.set_source_rgba(.95, .9, .5, 1); c.set_line_width(3); c.stroke()
c.arc(0, 0, 23.5, 0, 2 * math.pi); c.set_source_rgba(0, 0, 0, 1); c.fill()
write(s, "portal.png")

# flag spritesheet: 8 frames of 64x96 (logical 32x48), pole bottom at (8, 94)
FW, FH, NF = 64, 96, 8
s, c = surface(FW * NF, FH)
for f in range(NF):
    c.save(); c.translate(f * FW, 0)
    ph = f / NF * 2 * math.pi
    # cloth
    def wav(t): return math.sin(t * 5 - ph) * 3 * t
    c.move_to(10, 8)
    for t in np.linspace(0, 1, 20): c.line_to(10 + t * 44, 8 + wav(t) + t * 3)
    for t in np.linspace(1, 0, 20): c.line_to(10 + t * 44, 34 + wav(t) - t * 3)
    c.close_path()
    lg = cairo.LinearGradient(10, 0, 54, 0)
    for k in range(9):
        t = k / 8; sh = .82 + .18 * math.cos(t * 5 - ph)
        lg.add_color_stop_rgb(t, 1 * sh, .27 * sh, .35 * sh)
    c.set_source(lg); c.fill_preserve(); c.set_source_rgba(.5, .05, .12, .8); c.set_line_width(1.2); c.stroke()
    # star on flag
    cx, cy = 28, 21 + wav(.4)
    c.move_to(cx, cy - 6)
    for k in range(1, 10):
        a = -math.pi / 2 + k * math.pi / 5; rr = 6 if k % 2 == 0 else 2.6
        c.line_to(cx + rr * math.cos(a), cy + rr * math.sin(a))
    c.close_path(); c.set_source_rgb(1, .93, .55); c.fill()
    # pole
    lg = cairo.LinearGradient(6, 0, 11, 0); lg.add_color_stop_rgb(0, .55, .58, .66); lg.add_color_stop_rgb(.4, .97, .97, 1); lg.add_color_stop_rgb(1, .45, .48, .56)
    c.rectangle(6.5, 6, 4, 88); c.set_source(lg); c.fill()
    c.arc(8.5, 6, 3.5, 0, 2 * math.pi); c.set_source_rgb(1, .85, .3); c.fill()
    c.restore()
write(s, "flag.png")

# asteroid-ish ring for heavy planets 512x160 (logical 256x80 at r=50 -> we scale to planet)
s, c = surface(512, 160); c.translate(256, 80); c.scale(1, .28)
for rr, a, wdt in [(150, .35, 14), (175, .55, 20), (200, .3, 10), (222, .2, 6)]:
    c.arc(0, 0, rr, 0, 2 * math.pi); c.set_source_rgba(.95, .85, .7, a); c.set_line_width(wdt); c.stroke()
write(s, "ring.png")


# UI: rounded panel 720x400 (logical 360x200) and buttons 300x96 (logical 150x48)
def rrect(c, x, y, w, h, r):
    c.new_sub_path(); c.arc(x + w - r, y + r, r, -math.pi / 2, 0); c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi); c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2); c.close_path()


s, c = surface(720, 400)
rrect(c, 8, 12, 704, 380, 40); c.set_source_rgba(0, 0, 0, .45); c.fill()
rrect(c, 8, 6, 704, 380, 40)
lg = cairo.LinearGradient(0, 6, 0, 386); lg.add_color_stop_rgba(0, .2, .19, .5, .97); lg.add_color_stop_rgba(1, .08, .07, .25, .97)
c.set_source(lg); c.fill_preserve()
lg = cairo.LinearGradient(0, 6, 0, 386); lg.add_color_stop_rgba(0, .7, .6, 1, 1); lg.add_color_stop_rgba(1, .3, .5, 1, .6)
c.set_source(lg); c.set_line_width(5); c.stroke()
rrect(c, 22, 18, 676, 70, 30); c.set_source_rgba(1, 1, 1, .06); c.fill()
write(s, "panel.png")

for name, top, bot, edge in [("btn.png", (1, .86, .4), (.98, .55, .15), (.65, .3, .05)), ("btn2.png", (.55, .62, 1), (.3, .32, .85), (.15, .15, .5))]:
    s, c = surface(300, 104)
    rrect(c, 4, 12, 292, 88, 40); c.set_source_rgb(*edge); c.fill()
    rrect(c, 4, 4, 292, 86, 40); lg = cairo.LinearGradient(0, 4, 0, 90); lg.add_color_stop_rgb(0, *top); lg.add_color_stop_rgb(1, *bot); c.set_source(lg); c.fill()
    rrect(c, 18, 10, 264, 30, 16); c.set_source_rgba(1, 1, 1, .28); c.fill()
    write(s, name)

# ---------------------------------------------------------------- sound effects (mono 22.05kHz -> mp3 via ffmpeg)
SR = 22050


def env(n, a=.005, r=.2):
    t = np.arange(n) / SR; e = np.minimum(1, t / a) * np.exp(-t / r); return e


def wav_out(name, sig):
    sig = sig / (np.abs(sig).max() + 1e-9) * .85
    tmp = os.path.join("/tmp", name + ".wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((sig * 32767).astype(np.int16).tobytes())
    os.system(f"ffmpeg -loglevel error -y -i {tmp} -b:a 64k {os.path.join(OUT, name)}.mp3")


def tone(freqs, dur):
    n = int(SR * dur); f = np.interp(np.arange(n), np.linspace(0, n, len(freqs)), freqs)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


n = int(SR * .45)
noise = rng.standard_normal(n)
wh = cv2.GaussianBlur(noise.reshape(1, -1).astype(np.float32), (0, 0), 3).ravel()
wav_out("launch", (tone([220, 900], .45) * .5 + wh * 2) * env(n, .02, .15))
n = int(SR * .6); nz = rng.standard_normal(n)
lp = cv2.GaussianBlur(nz.reshape(1, -1).astype(np.float32), (0, 0), 6).ravel() * 4
wav_out("crash", (lp + tone([180, 40], .6) * .8) * env(n, .002, .18))
n = int(SR * .12); wav_out("bounce", tone([660, 520], .12) * env(n, .001, .03))
seq = []
for k, fq in enumerate([523, 659, 784, 1047, 1319]):
    nn = int(SR * .5); t = np.arange(nn) / SR
    sg = (np.sin(2 * np.pi * fq * t) + .4 * np.sin(2 * np.pi * fq * 2 * t)) * env(nn, .003, .25)
    seq.append((k * int(SR * .08), sg))
tot = np.zeros(seq[-1][0] + len(seq[-1][1]))
for off, sg in seq: tot[off:off + len(sg)] += sg
wav_out("sink", tot)
n = int(SR * .08); wav_out("click", tone([900, 1200], .08) * env(n, .001, .02))
# ambient pad loop, 8s, seamless (integer cycles per loop)
dur = 8; n = SR * dur; t = np.arange(n) / SR
pad = np.zeros(n)
for fq, amp in [(110, .5), (164.8, .35), (220, .3), (277.2, .18), (329.6, .15)]:
    fq = round(fq * dur) / dur
    lfo = .6 + .4 * np.sin(2 * np.pi * t / dur + fq)
    pad += amp * lfo * np.sin(2 * np.pi * fq * t + .3 * np.sin(2 * np.pi * t / dur * 2))
wav_out("ambient", pad * .6)
print("done", sorted(os.listdir(OUT)))
