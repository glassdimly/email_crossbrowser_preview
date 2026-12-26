"""Read a feature-probe screenshot: for each row, is the result cell green (applied) or red (dropped)?

  python3 -I scripts/read-feature-probe.py <screenshot.png> [...]

Finds the result column as the x with the most pure red/green pixels, finds row boundaries from the
red/green/other transitions and the label column's 1px dividers, and prints one letter per row in order:
G green, R red, g mostly-green text cell, r red-ish, W white/blank, ? other. Heuristic: check odd rows
against the screenshot.
"""
import sys
import numpy as np
from PIL import Image

ROWS = 46


def cls(px):
    r, g, b = [int(v) for v in px[:3]]
    # By hue, so dark-mode lightened/darkened greens and reds still count.
    if g > r + 40 and g > b + 40:
        return "G"
    if r > g + 60 and r > b + 40 and not (b > g + 60):
        return "R"
    if r > 225 and g > 225 and b > 225:
        return "W"
    if r > 200 and b > 200 and g < 160:
        return "P"  # pink (blend not applied)
    return "?"


def read(path):
    im = np.asarray(Image.open(path).convert("RGB")).astype(int)
    h, w, _ = im.shape
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    green = (g > r + 40) & (g > b + 40)
    red = (r > g + 60) & (r > b + 40) & ~(b > g + 60)
    col = (green | red).sum(axis=0)
    x_res = int(np.argmax(col))
    # result column extent
    xs = np.where(col > col.max() * 0.5)[0]
    x0, x1 = xs.min(), xs.max()
    xm = (x0 + x1) // 2
    # label column dividers: scan x just left of the result column
    xl = max(0, x0 - 12)
    colpx = im[:, xl, :]
    # vertical extent: rows where result column is red/green
    ys = np.where((green | red)[:, xm])[0]
    if len(ys) == 0:
        return x0, x1, ""
    y0, y1 = ys.min(), ys.max()
    # divider lines: pixels in label column notably darker/different than neighbours
    lum = colpx.mean(axis=1)
    div = []
    for y in range(y0 - 3, y1 + 4):
        if 1 <= y < h - 1 and abs(lum[y] - lum[y - 2]) > 12 and abs(lum[y] - lum[min(h - 1, y + 2)]) > 12:
            if not div or y - div[-1] > 6:
                div.append(y)
    bounds = [y0 - 1] + div + [y1 + 1]
    out = []
    for a, b_ in zip(bounds, bounds[1:]):
        if b_ - a < 8:
            continue
        band = im[a + 2:b_ - 1, x0 + 2:x1 - 1].reshape(-1, 3)
        letters = [cls(p) for p in band[:: max(1, len(band) // 400)]]
        counts = {k: letters.count(k) for k in set(letters)}
        n = len(letters)
        if counts.get("G", 0) > 0.5 * n:
            out.append("G")
        elif counts.get("R", 0) > 0.5 * n:
            out.append("R")
        elif counts.get("G", 0) > 0.08 * n and counts.get("R", 0) < 0.08 * n:
            out.append("g")
        elif counts.get("R", 0) > 0.08 * n:
            out.append("r")
        elif counts.get("P", 0) > 0.05 * n:
            out.append("P")
        elif counts.get("W", 0) > 0.8 * n:
            out.append("W")
        else:
            out.append("?")
    return x0, x1, "".join(out)


for p in sys.argv[1:]:
    x0, x1, s = read(p)
    print(f"{p.rsplit('/', 1)[-1]:<38} rows={len(s):>2} {s}")
