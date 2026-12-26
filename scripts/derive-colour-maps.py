"""Derive per-client dark-mode colour maps from real colour-probe v2 captures.

  python3 -I scripts/derive-colour-maps.py <store> <none-id> <light-id> <lightdark-id> [--write]

For each client and scheme: bg map (input background → drawn colour, background-color and bgcolor rows),
text map (input ink → drawn colour, median over backgrounds) and how much text output varies by background.
--write saves src/simulate/colour-maps.json.
"""
import json, sys, statistics
import importlib.util
here = __file__.rsplit("/", 1)[0]
spec = importlib.util.spec_from_file_location("rcp", here + "/read-colour-probe2.py")
rcp = importlib.util.module_from_spec(spec); spec.loader.exec_module(rcp)
BGS = ["#ffffff", "#f0e6d2", "#c0c0c0", "#808080", "#404040", "#1a1a1a", "#000000", "#07000e", "#4d1b7e", "#097169", "#bf4fff", "#ffd866"]
INKS = ["#000000", "#ffffff", "#808080", "#bf4fff", "#10a010"]
CLIENTS = {"gmail-android-dark": "android16-gmailapp-pixel10-dm", "gmail-ios-dark": "iphone16gmail-26-dm", "gmail-web-dark": "gmailcom-dm-chrcurrent-win10",
           "outlookcom-dark": "outlookcom-dm-chrcurrent-win10", "outlook-mac-dark": "m365-mac13-dm-dt", "outlook-mac-light": "m365-mac13-lm-dt",
           "outlook-win-dark": "outlook2021-win11-dm-dt", "outlook-365-win-dark": "m365-w11-dm-dt", "outlook-new-win-dark": "olk-win-dm-dt",
           "yahoo-dark": "yahoocom-dm-chrcurrent-win10", "aol-dark": "aolcom-dm-chrcurrent-win10", "apple-mail-dark": "iphone17-26-dm", "apple-mail-mac-dark": "applemail16-dm"}
h2 = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]
hx = lambda c: "#%02x%02x%02x" % tuple(int(round(v)) for v in c)
S, ids = sys.argv[1], dict(zip(["none", "light", "lightdark"], sys.argv[2:5]))
out = {}
for cl, f in CLIENTS.items():
    for scheme, i in ids.items():
        try:
            rows = rcp.read(f"{S}/emails/{i}/captures/mailgun-inspect/{f}.png")
        except FileNotFoundError:
            continue
        if len(rows) != 36:
            continue
        bg, img, text, spread = {}, {}, {}, {}
        for k, b in enumerate(BGS):
            for how, r in zip(["color", "image", "attr"], rows[3 * k:3 * k + 3]):
                if not r: continue
                if how == "image": img[b] = r["bg"]
                elif how == "color": bg[b] = r["bg"]
        for j, ink in enumerate(INKS):
            # Only rows where the ink was visibly different from the background.
            vals = [h2(r["inks"][j]) for k, r in enumerate(rows) if r and k % 3 != 1 and r["inks"][j] != r["bg"]]
            if not vals: continue
            med = [statistics.median(v[c] for v in vals) for c in range(3)]
            text[ink] = hx(med)
            spread[ink] = max(sum(abs(a - b) for a, b in zip(v, med)) for v in vals)
        out.setdefault(cl, {})[scheme] = {"bg": bg, "gradientCell": img, "text": text, "textSpread": spread}
for cl, sch in out.items():
    for scheme, m in sch.items():
        print(f"{cl:<22} {scheme:<9} bg: " + " ".join(f"{k[1:]}>{v[1:]}" for k, v in m["bg"].items()))
        print(f"{'':<32} text: " + " ".join(f"{k[1:]}>{v[1:]}(±{m['textSpread'][k]})" for k, v in m["text"].items()))
if "--write" in sys.argv:
    json.dump(out, open(here + "/../src/simulate/colour-maps.json", "w"), indent=1)
    print("wrote src/simulate/colour-maps.json")
