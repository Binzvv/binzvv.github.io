#!/usr/bin/env python3
"""
NO PARTICULAR ORDER — 001
A 15-second visual transmission. 1080x1920, 30fps, silent H.264.

Pillow composes every frame by hand (crops, scale, type, split screens,
photocopier flashes); FFmpeg adds analogue grain and encodes.

    python3 reel/build.py

Source images live in ../images. Two slots are optional:
    images/chatgpt.(png|jpg|webp)  - the ChatGPT screenshot
    images/blanko.(png|jpg|webp)   - the orange BLANKO character
If either is missing, a typographic stand-in is used (no generated imagery).
Set CHATGPT_FOCUS / BLANKO_FOCUS below to where the phrase / face sits
in those images (x, y as 0-1 of the image).
"""
import glob, os, random, shutil, subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "images")
OUT = os.path.join(ROOT, "output", "blanko-001.mp4")
TMP = os.environ.get("REEL_TMP", os.path.join(ROOT, "output", ".frames"))

W, H, FPS, TOTAL = 1080, 1920, 30, 450
FONT = "/usr/share/fonts/opentype/inter/Inter-Medium.otf"
ORANGE = (255, 88, 0)
BLACK, WHITE = (0, 0, 0), (242, 240, 234)

CHATGPT_FOCUS = (0.5, 0.5)   # where "No more Claude Code. No more Figma." sits
BLANKO_FOCUS = (0.5, 0.45)   # BLANKO's face

random.seed(1)


# ---------------------------------------------------------------- helpers
def load(name):
    hits = [p for p in glob.glob(os.path.join(IMG, name + ".*"))
            if p.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))]
    return Image.open(hits[0]).convert("RGB") if hits else None


def font(size):
    return ImageFont.truetype(FONT, size)


def crop(img, cx, cy, zoom=1.0, w=W, h=H):
    """Cover-fit img into w x h, zoomed by `zoom`, centred on (cx, cy) 0-1."""
    iw, ih = img.size
    s = max(w / iw, h / ih) * zoom
    rw, rh = w / s, h / s
    x0 = min(max(cx * iw - rw / 2, 0), max(iw - rw, 0))
    y0 = min(max(cy * ih - rh / 2, 0), max(ih - rh, 0))
    return img.resize((w, h), Image.LANCZOS, box=(x0, y0, x0 + rw, y0 + rh))


def contain(img, w=W, h=H, bg=BLACK, scale=1.0):
    iw, ih = img.size
    s = min(w / iw, h / ih) * scale
    r = img.resize((int(iw * s), int(ih * s)), Image.LANCZOS)
    c = Image.new("RGB", (w, h), bg)
    c.paste(r, ((w - r.width) // 2, (h - r.height) // 2))
    return c


def xerox(img, invert=False):
    """Photocopier flash: crushed black & white, toner speckle."""
    g = ImageOps.autocontrast(img.convert("L"), cutoff=4)
    g = g.point(lambda v: 0 if v < 96 else (255 if v > 150 else int((v - 96) * 4.7)))
    g = g.filter(ImageFilter.MedianFilter(3))
    if invert:
        g = ImageOps.invert(g)
    return g.convert("RGB")


def text(im, s, size, x, y, fill=WHITE, track=0.0, anchor="l"):
    """Inter Medium with manual tracking. anchor: l / c / r on x."""
    d = ImageDraw.Draw(im)
    f = font(size)
    widths = [d.textlength(ch, font=f) for ch in s]
    total = sum(widths) + track * size * (len(s) - 1)
    if anchor == "c":
        x -= total / 2
    elif anchor == "r":
        x -= total
    for ch, cw in zip(s, widths):
        d.text((x, y), ch, font=f, fill=fill)
        x += cw + track * size
    return total


def black():
    return Image.new("RGB", (W, H), BLACK)


def stack(a, b, vertical=True, gap=0):
    """Split screen from two already-sized halves."""
    c = black()
    if vertical:
        c.paste(a, (0, 0)); c.paste(b, (0, H // 2 + gap))
    else:
        c.paste(a, (0, 0)); c.paste(b, (W // 2 + gap, 0))
    return c


def caption(im, s, corner="bl", fill=WHITE):
    pad = 64
    if corner == "bl":
        text(im, s, 26, pad, H - pad - 30, fill, 0.12)
    elif corner == "tl":
        text(im, s, 26, pad, pad, fill, 0.12)
    elif corner == "tr":
        text(im, s, 26, W - pad, pad, fill, 0.12, "r")
    elif corner == "br":
        text(im, s, 26, W - pad, H - pad - 30, fill, 0.12, "r")
    return im


def ease(t):
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- sources
curtain = load("curtain")
floor_ = load("floor")
church = load("church")
doom = load("doom")
bennett = load("bennett")
chatgpt = load("chatgpt")
blanko = load("blanko")
for n, v in [("curtain", curtain), ("floor", floor_), ("church", church),
             ("doom", doom), ("bennett", bennett)]:
    if v is None:
        sys.exit(f"missing images/{n}.*")


def chatgpt_frame(z):
    """z: 0 -> 1 zoom progress into the line."""
    if chatgpt is not None:
        return crop(chatgpt, *CHATGPT_FOCUS, zoom=1.0 + 3.2 * z)
    # Typographic stand-in: the line itself, set in Inter, pushed in.
    im = Image.new("RGB", (W, H), (247, 247, 245))
    size = int(44 + 50 * z)
    text(im, "No more Claude Code.", size, W / 2, H / 2 - size * 1.15, (20, 20, 20), -0.02, "c")
    text(im, "No more Figma.", size, W / 2, H / 2 + size * 0.05, (20, 20, 20), -0.02, "c")
    return im


def blanko_frame(zoom=1.0, focus=None):
    if blanko is not None:
        return crop(blanko, *(focus or BLANKO_FOCUS), zoom=zoom)
    # Typographic stand-in: orange field, wordmark bleeding off-frame.
    im = Image.new("RGB", (W, H), ORANGE)
    size = int(262 * zoom)
    text(im, "BLANKO", size, W / 2, H / 2 - size * 0.62, BLACK, -0.045, "c")
    return im


# Detail crops (cx, cy, zoom) chosen by eye.
CURTAIN_D = [(0.44, 0.26, 3.2), (0.40, 0.52, 4.5), (0.66, 0.50, 3.0),
             (0.52, 0.12, 3.6), (0.50, 0.88, 2.4)]
FLOOR_D = [(0.17, 0.53, 2.6), (0.20, 0.63, 2.2), (0.70, 0.52, 2.6),
           (0.62, 0.60, 3.0), (0.27, 0.08, 3.4), (0.62, 0.12, 2.4)]
CHURCH_D = [(0.58, 0.33, 2.4), (0.43, 0.24, 2.6), (0.18, 0.47, 3.0),
            (0.30, 0.92, 2.6), (0.70, 0.80, 2.2)]
BENNETT_D = [(0.50, 0.38, 1.6), (0.40, 0.45, 2.6), (0.52, 0.66, 2.2)]
DOOM_D = [(0.38, 0.25, 3.6), (0.48, 0.66, 2.4), (0.74, 0.47, 2.8), (0.60, 0.77, 3.0)]


# ---------------------------------------------------------------- the edit
def frame(i):
    # 1. Black — NO PARTICULAR ORDER  (0–44)
    if i < 26:
        im = black()
        if i >= 4:
            text(im, "NO PARTICULAR ORDER", 44, W / 2, H / 2 - 26, WHITE, 0.18, "c")
        if i >= 14:
            text(im, "— 001", 26, W / 2, H / 2 + 50, (150, 150, 150), 0.2, "c")
        return im
    if i < 44:
        # abrupt scale: the words become architecture, cut by the frame edge
        im = black()
        text(im, "NO", 640, -40, 60, WHITE, -0.06)
        text(im, "PARTICULAR", 250, 30, 760, WHITE, -0.05)
        text(im, "ORDER", 470, W + 60, 1100, WHITE, -0.06, "r")
        text(im, "001", 26, 64, H - 94, (150, 150, 150), 0.2)
        if i in (31, 32):
            im = ImageOps.invert(im)
        return im

    # 2. Carhartt curtain  (44–86): stillness, a slow push
    if i < 86:
        t = (i - 44) / 42
        if i < 47:
            return xerox(crop(curtain, 0.5, 0.45, 1.0))
        im = crop(curtain, 0.48, 0.42, 1.0 + 0.16 * ease(t))
        return caption(im, "02  /  CURTAIN — WIP")

    # 3. Nike × Carhartt floor  (86–120): extreme typographic close-ups
    if i < 100:
        im = crop(floor_, 0.17, 0.53, 2.8 + 0.02 * (i - 86))
        return caption(im, "NIKE HO2026", "tr", (20, 20, 20))
    if i < 104:
        return crop(floor_, 0.66, 0.53, 4.2)
    if i < 120:
        return crop(floor_, 0.5, 0.45, 1.15)

    # 4. Church signage  (120–156)
    if i < 122:
        return xerox(crop(church, 0.5, 0.4, 1.0), invert=True)
    if i < 140:
        im = crop(church, 0.5, 0.42, 1.0 + 0.004 * (i - 122))
        return caption(im, "04  /  LIFE IN THE SPIRIT", "bl")
    if i < 156:
        return crop(church, 0.60, 0.33, 2.3 + 0.03 * (i - 140))

    # 5. Rapid repetition of details from curtain / floor / church  (156–192)
    if i < 192:
        k = i - 156
        seq = [  # (source, detail, frames, mode)
            (curtain, CURTAIN_D[0], 3, "n"), (floor_, FLOOR_D[0], 2, "n"),
            (church, CHURCH_D[0], 3, "x"), (curtain, CURTAIN_D[1], 2, "n"),
            (floor_, FLOOR_D[2], 4, "split"), (church, CHURCH_D[1], 2, "n"),
            (curtain, CURTAIN_D[2], 2, "x"), (floor_, FLOOR_D[3], 3, "n"),
            (church, CHURCH_D[2], 2, "n"), (curtain, CURTAIN_D[3], 4, "split"),
            (floor_, FLOOR_D[4], 2, "x"), (church, CHURCH_D[3], 3, "n"),
            (curtain, CURTAIN_D[0], 4, "n"),
        ]
        acc = 0
        for n, (src, d, dur, mode) in enumerate(seq):
            if k < acc + dur:
                if mode == "split":
                    other = [(church, CHURCH_D[4]), (floor_, FLOOR_D[5])][n % 2]
                    a = crop(src, d[0], d[1], d[2] * 0.7, W, H // 2)
                    b = crop(other[0], other[1][0], other[1][1], other[1][2] * 0.7, W, H // 2)
                    return stack(a, xerox(b))
                im = crop(src, *d)
                return xerox(im) if mode == "x" else im
            acc += dur
        return crop(curtain, *CURTAIN_D[0])

    # 6. ChatGPT — zoom into the line  (192–242)
    if i < 242:
        t = (i - 192) / 50
        z = 0 if t < 0.2 else (ease(min((t - 0.2) / 0.55, 1)))
        im = chatgpt_frame(z)
        if i in (226, 227):
            im = xerox(im)
        return im

    # 7. Silence  (242–254)
    if i < 254:
        return black()

    # 8. DOOM Cherry Coke  (254–296)
    if i < 278:
        return contain(doom, bg=(238, 232, 226), scale=1.0 + 0.002 * (i - 254))
    if i < 282:
        return crop(doom, *DOOM_D[0])
    if i < 284:
        return xerox(crop(doom, *DOOM_D[0]))
    if i < 296:
        a = crop(doom, *DOOM_D[1][:2], zoom=DOOM_D[1][2], w=W, h=H // 2)
        b = crop(doom, *DOOM_D[2][:2], zoom=DOOM_D[2][2], w=W, h=H // 2)
        return stack(a, b)

    # 9. BLANKO — dramatic reveal  (296–338)
    if i < 298:
        return Image.new("RGB", (W, H), ORANGE)
    if i < 300:
        return black()
    if i < 338:
        t = (i - 300) / 38
        im = blanko_frame(zoom=1.45 - 0.45 * ease(t))
        if i >= 318:
            caption(im, "09  /  BLANKO", "bl", BLACK if blanko is None else WHITE)
        return im

    # 10. Coach Bennett reference  (338–372)
    if i < 356:
        im = crop(bennett, *BENNETT_D[0])
        return caption(im, "10  /  AFTER DARK", "tr")
    if i < 362:
        return crop(bennett, *BENNETT_D[1])
    if i < 372:
        return crop(bennett, *BENNETT_D[2])

    # 11. Rapid montage — all seven  (372–414)
    if i < 414:
        k = i - 372
        pool = [
            lambda: crop(curtain, *random.choice(CURTAIN_D)),
            lambda: crop(floor_, *random.choice(FLOOR_D)),
            lambda: crop(church, *random.choice(CHURCH_D)),
            lambda: chatgpt_frame(random.choice([0.4, 0.8, 1.0])),
            lambda: crop(doom, *random.choice(DOOM_D)),
            lambda: blanko_frame(zoom=random.choice([1.0, 1.6, 2.2])),
            lambda: crop(bennett, *random.choice(BENNETT_D)),
        ]
        # irregular cut points, fixed by seed
        cuts = [0, 2, 3, 6, 7, 9, 12, 13, 15, 18, 19, 21, 22, 25, 27, 28, 31, 33, 34, 37, 39, 42]
        seg = max(n for n, c in enumerate(cuts) if c <= k)
        rnd = random.Random(seg * 7919)
        random.seed(seg * 31)
        im = pool[seg % 7]()
        r = rnd.random()
        if r < 0.22:
            im = xerox(im, invert=r < 0.07)
        elif r < 0.38:
            random.seed(seg * 57)
            other = pool[(seg + 3) % 7]()
            im = stack(im.resize((W // 2, H), Image.LANCZOS, box=(W / 4, 0, 3 * W / 4, H)),
                       other.resize((W // 2, H), Image.LANCZOS, box=(W / 4, 0, 3 * W / 4, H)),
                       vertical=False)
        return im

    # 12. Black — STILL PROCESSING  (414–438)
    if i < 438:
        im = black()
        if i >= 418:
            text(im, "STILL PROCESSING", 44, W / 2, H / 2 - 26, WHITE, 0.18, "c")
        if i >= 428 and (i // 3) % 2 == 0:
            text(im, "_", 44, W / 2 + 300, H / 2 - 26, WHITE)
        return im

    # 13. BLANKO  (438–450)
    im = blanko_frame(zoom=1.0)
    text(im, "NO PARTICULAR ORDER — 001", 22, W / 2, H - 120, BLACK if blanko is None else WHITE, 0.2, "c")
    return im


def main():
    if os.path.isdir(TMP):
        shutil.rmtree(TMP)
    os.makedirs(TMP)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    for i in range(TOTAL):
        frame(i).save(os.path.join(TMP, f"f{i:04d}.png"), compress_level=1)
        if i % 50 == 0:
            print(f"frame {i}/{TOTAL}", flush=True)
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error",
        "-framerate", str(FPS), "-i", os.path.join(TMP, "f%04d.png"),
        # analogue grain (temporal, subtle) + a hair of softness
        "-vf", "noise=c0s=7:c0f=t+u:c1s=2:c1f=t:c2s=2:c2f=t,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-maxrate", "14M", "-bufsize", "28M",
        "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p",
        "-r", str(FPS), "-movflags", "+faststart", "-an", OUT,
    ], check=True)
    shutil.rmtree(TMP)
    print("wrote", OUT)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--sheet":
        # contact sheet of selected frames, for checking crops
        idx = [int(a) for a in sys.argv[2:]] or list(range(0, TOTAL, 15))
        cols = 6
        th = (180, 320)
        rows = (len(idx) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * th[0], rows * th[1]), (40, 40, 40))
        for n, i in enumerate(idx):
            sheet.paste(frame(i).resize(th), ((n % cols) * th[0], (n // cols) * th[1]))
        p = os.path.join(ROOT, "output", "sheet.png")
        sheet.save(p); print(p)
    else:
        main()
