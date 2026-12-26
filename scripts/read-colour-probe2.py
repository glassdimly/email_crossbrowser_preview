"""Read a colour-probe v2 screenshot: per row, the background and the 5 ink colours as drawn.

  python3 -I scripts/read-colour-probe2.py <screenshot> [--json]

Rows are found from the blue markers (same as read-feature-probe2.py). In each row the median colour of
every pixel column (middle of the row) is split into runs of similar colour; the last five narrow runs that
differ from the row background are the inks, the most common colour after them is the background.
"""
import json
import sys
import numpy as np
from PIL import Image




def blue_mask(im):
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    strict = (b > r + 110) & (b > g + 110)
    # Strict pure blue unless the client recoloured the markers (Word / Gmail iOS dark).
    if strict.sum(axis=0).max() > im.shape[0] * 0.15:
        return strict
    hb = hue_blue(im)
    if hb.sum(axis=0).max() > im.shape[0] * 0.15:
        return hb
    # Gmail iOS dark turns the markers lavender (hue ~265): widen, the leftmost column still wins.
    return hue_blue(im, 195, 290, 0.35)


def hue_blue(im, lo=195, hi=255, smin=0.45):
    """Blue by hue (200-255 degrees) and saturation, so recoloured light blues count and purple doesn't."""
    f = im.astype(float) / 255
    mx, mn = f.max(axis=2), f.min(axis=2)
    d = np.where(mx - mn == 0, 1e-9, mx - mn)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    hue = np.where(mx == b, 60 * ((r - g) / d) + 240, np.where(mx == g, 60 * ((b - r) / d) + 120, (60 * ((g - b) / d)) % 360))
    sat = (mx - mn) / np.where(mx == 0, 1, mx)
    return (hue >= lo) & (hue <= hi) & (sat > smin) & (mx > 0.35)


def marker_runs(im):
    blue = blue_mask(im)
    cnt = blue.sum(axis=0)
    # The row marker is the LEFTMOST strong blue column (dividers are blue too).
    bx = int(np.where(cnt >= cnt.max() * 0.8)[0].min())
    col = blue[:, bx]
    runs, y, h = [], 0, len(col)
    while y < h:
        if col[y]:
            y0 = y
            while y < h and col[y]: y += 1
            if y - y0 >= 6:
                row = blue[(y0 + y) // 2]
                l = bx
                while l > 0 and row[l - 1]: l -= 1
                r_ = bx
                while r_ < len(row) - 1 and row[r_ + 1]: r_ += 1
                if r_ - l + 1 <= 60: runs.append((y0, y, r_ + 1))
        y += 1
    if runs:
        hs = sorted(b_ - a for a, b_, _ in runs)
        typ = hs[int(len(hs) * 0.75)]
        runs = [x for x in runs if typ * 0.45 <= x[1] - x[0] <= typ * 4]
    return runs


def dist(a, b):
    return float(np.abs(np.asarray(a, float) - np.asarray(b, float)).sum())


def hexs(c):
    return "#%02x%02x%02x" % tuple(int(round(v)) for v in c)


def read(path):
    im = np.asarray(Image.open(path).convert("RGB")).astype(int)
    blue = blue_mask(im)
    rows = []
    for y0, y1, xr in marker_runs(im):
        h = y1 - y0
        ya, yb = y0 + max(1, int(h * 0.15)), y1 - max(1, int(h * 0.15))
        # Divider columns: blue over most of the row's height, right of the marker.
        frac = blue[ya:yb, xr:].mean(axis=0)
        xs = np.where(frac > 0.7)[0] + xr
        groups = []
        for x in xs:
            if groups and x - groups[-1][1] <= 2:
                groups[-1][1] = x
            else:
                groups.append([x, x])
        # Dividers are thin; a wide "blue" group is a purple ink block seen through the widened hue band.
        groups = [g_ for g_ in groups if g_[1] - g_[0] + 1 <= max(6, im.shape[1] * 0.02)]
        cells = [(a[1] + 2, b_[0] - 1) for a, b_ in zip(groups, groups[1:]) if b_[0] - a[1] > 6]
        if len(cells) != 6:
            rows.append(None)
            continue
        def mode_of(px):
            q = (px // 8) * 8
            vals, counts = np.unique(q, axis=0, return_counts=True)
            return vals[counts.argmax()] + 4
        bgpx = im[ya:yb, cells[0][0]:cells[0][1]].reshape(-1, 3)
        bg = mode_of(bgpx)
        inks = []
        for x0, x1 in cells[1:]:
            px = im[ya:yb, x0:x1].reshape(-1, 3)
            far = px[np.abs(px - bg).sum(axis=1) > 45]
            # The ink: the commonest colour among pixels unlike the background (else it equals the background).
            inks.append(hexs(mode_of(far)) if len(far) > len(px) * 0.08 else hexs(bg))
        rows.append({"bg": hexs(bg), "inks": inks})
    return rows


if __name__ == "__main__":
    as_json = "--json" in sys.argv
    for p in [a for a in sys.argv[1:] if not a.startswith("--")]:
        rows = read(p)
        if as_json:
            print(json.dumps({"file": p, "rows": rows}))
        else:
            ok = sum(1 for r in rows if r and len(r["inks"]) == 5)
            print(f"{p.rsplit('/', 1)[-1]:<40} rows={len(rows)} complete={ok}")
