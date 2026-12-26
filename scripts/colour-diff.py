"""Compare simulated vs real colour-probe v2 readings, per client pair.

  python3 -I scripts/colour-diff.py <store>/emails/<id> [--detail profile]

A cell (background or one of 5 inks) matches when the colours are within 60 (sum of |dR|+|dG|+|dB|, ~8-bit).
"""
import sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
import importlib.util
spec = importlib.util.spec_from_file_location("rcp", __file__.rsplit("/", 1)[0] + "/read-colour-probe2.py")
rcp = importlib.util.module_from_spec(spec); spec.loader.exec_module(rcp)

BGS = ["#ffffff", "#f0e6d2", "#c0c0c0", "#808080", "#404040", "#1a1a1a", "#000000", "#07000e", "#4d1b7e", "#097169", "#bf4fff", "#ffd866"]
INKS = ["#000000", "#ffffff", "#808080", "#bf4fff", "#10a010"]
PAIRS = {
    "gmail-android-dark": "android16-gmailapp-pixel10-dm", "gmail-ios-dark": "iphone16gmail-26-dm",
    "outlookcom-dark": "outlookcom-dm-chrcurrent-win10", "outlook-mac-dark": "m365-mac13-dm-dt",
    "outlook-mac-light": "m365-mac13-lm-dt", "outlook-win-dark": "outlook2021-win11-dm-dt",
    "yahoo-dark": "yahoocom-dm-chrcurrent-win10", "apple-mail-dark": "iphone17-26-dm",
}
h2 = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]
d = lambda a, b: sum(abs(x - y) for x, y in zip(h2(a), h2(b)))

D = sys.argv[1]; detail = sys.argv[sys.argv.index("--detail") + 1] if "--detail" in sys.argv else None
tot = ok = 0
for prof, real in PAIRS.items():
    try:
        sim = rcp.read(f"{D}/captures/simulated/{prof}.jpg"); rl = rcp.read(f"{D}/captures/mailgun-inspect/{real}.png")
    except FileNotFoundError:
        continue
    if len(sim) != 36 or len(rl) != 36:
        print(f"{prof}: unreadable (sim {len(sim)}, real {len(rl)})"); continue
    n = m = 0; worst = []
    for i, (a, b) in enumerate(zip(sim, rl)):
        if not a or not b: continue
        label = f"{BGS[i // 3]} {['color','image','attr'][i % 3]}"
        for j, (x, y) in enumerate(zip([a["bg"]] + a["inks"], [b["bg"]] + b["inks"])):
            n += 1
            if d(x, y) <= 60: m += 1
            else: worst.append((d(x, y), label, "bg" if j == 0 else "ink " + INKS[j - 1], x, y))
    tot += n; ok += m
    print(f"{prof}: {m}/{n} cells match")
    if detail == prof:
        for w in sorted(worst, reverse=True)[:40]:
            print(f"   {w[1]:<18} {w[2]:<12} sim {w[3]} real {w[4]}")
print(f"TOTAL {ok}/{tot}")
