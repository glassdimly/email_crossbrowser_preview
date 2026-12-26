"""Read a feature-probe v2 screenshot (rows carry a blue marker cell).

  python3 -I scripts/read-feature-probe2.py <screenshot> [...]

Each blue run down the marker column is one row; the result cell is sampled
over the same y range. Prints one letter per row:
G green (applied), R red (dropped), g some green, r some red, W white/blank,
P pink (blend not applied), D dark/blank, ? other.
"""
import sys
import numpy as np
from PIL import Image


def masks(im):
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    green = (g > r + 40) & (g > b + 40)
    red = (r > g + 60) & (r > b + 40) & ~(b > g + 60)
    blue = (b > r + 80) & (b > g + 80)
    return green, red, blue


def letter(band):
    r, g, b = band[:, 0], band[:, 1], band[:, 2]
    n = len(band)
    G = ((g > r + 40) & (g > b + 40)).sum() / n
    R = ((r > g + 60) & (r > b + 40) & ~(b > g + 60)).sum() / n
    P = ((r > 180) & (b > 180) & (g < 150)).sum() / n
    W = ((r > 225) & (g > 225) & (b > 225)).sum() / n
    D = ((r < 60) & (g < 60) & (b < 60)).sum() / n
    if G > 0.5: return "G"
    if R > 0.5: return "R"
    if P > 0.05: return "P"
    if G > 0.08 and R < 0.08: return "g"
    if R > 0.08: return "r"
    if W > 0.8: return "W"
    if D > 0.8: return "D"
    return "?"


def read(path):
    im = np.asarray(Image.open(path).convert("RGB")).astype(int)
    green, red, blue = masks(im)
    bx = int(np.argmax(blue.sum(axis=0)))
    col = blue[:, bx]
    runs, y = [], 0
    h = len(col)
    while y < h:
        if col[y]:
            y0 = y
            while y < h and col[y]: y += 1
            if y - y0 >= 6:
                # A marker cell is narrow; wide blue is client chrome or a link.
                ym = (y0 + y) // 2
                row = blue[ym]
                l = bx
                while l > 0 and row[l - 1]: l -= 1
                r_ = bx
                while r_ < len(row) - 1 and row[r_ + 1]: r_ += 1
                if r_ - l + 1 <= 60: runs.append((y0, y))
        y += 1
    if runs:
        # Keep marker-sized runs only (Word draws a short extra run per row).
        hs = sorted(b_ - a for a, b_ in runs)
        typ = hs[int(len(hs) * 0.75)]
        runs = [(a, b_) for a, b_ in runs if typ * 0.45 <= b_ - a <= typ * 12]
        # Word splits a very tall row's marker in two: merge tall neighbours.
        merged, joined = [], False
        for a, b_ in runs:
            prev = merged[-1] if merged else None
            if prev and not joined and b_ - a > typ * 3 and prev[1] - prev[0] > typ * 3 and a - prev[1] < typ:
                merged[-1] = (prev[0], b_)
                joined = True
            else:
                merged.append((a, b_))
                joined = False
        runs = merged
    gr = (green | red)
    gr[:, : bx + 1] = False
    cnt = gr.sum(axis=0)
    xs = np.where(cnt > cnt.max() * 0.5)[0]
    if not len(xs):
        return ""
    x0, x1 = xs.min(), xs.max()
    out = []
    for a, b_ in runs:
        band = im[a + 2: b_ - 1, x0 + 2: x1 - 1].reshape(-1, 3)
        band = band[:: max(1, len(band) // 600)]
        out.append(letter(band) if len(band) else "?")
    return "".join(out)


if __name__ == "__main__":
    for p in sys.argv[1:]:
        s = read(p)
        print(f"{p.rsplit('/', 1)[-1]:<40} rows={len(s):>2} {s}")
