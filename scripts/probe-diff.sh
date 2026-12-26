#!/usr/bin/env bash
# Compare simulated vs real readings of the feature probe, per client pair.
# Usage: scripts/probe-diff.sh <store>/emails/<id> [v1|v2]   (v2 = probe with blue row markers)
set -euo pipefail
D=$1; V=${2:-v1}; here=$(dirname "$0")
READER=read-feature-probe.py; [ "$V" = v2 ] && READER=read-feature-probe2.py
read_one(){ python3 -I "$here/$READER" "$1" 2>/dev/null | awk '{print $3}'; }
pairs="gmx-webde-light:gmxnet-lm-chrcurrent-win10 gmail-ios-light:iphone16gmail-26 apple-light:applemail16 gmail-android-light:android16-gmailapp-pixel10-lm gmail-android-dark:android16-gmailapp-pixel10-dm outlookcom-light:outlookcom-lm-chrcurrent-win10 outlookcom-dark:outlookcom-dm-chrcurrent-win10 outlook-mac-light:m365-mac13-lm-dt outlook-mac-dark:m365-mac13-dm-dt outlook-win-light:outlook2021-win11-lm-dt yahoo-light:yahoocom-lm-chrcurrent-win10 yahoo-dark:yahoocom-dm-chrcurrent-win10 apple-mail-dark:iphone17-26-dm gmail-ios-dark:iphone16gmail-26-dm"
tot=0; agree=0
for p in $pairs; do
  s=${p%%:*}; r=${p##*:}
  [ -f "$D/captures/simulated/$s.jpg" ] && [ -f "$D/captures/mailgun-inspect/$r.png" ] || continue
  a=$(read_one "$D/captures/simulated/$s.jpg"); b=$(read_one "$D/captures/mailgun-inspect/$r.png")
  N=${#b}
  if [ ${#a} -ne $N ] || [ $N -lt 40 ]; then echo "$s: unreadable (sim ${#a} rows, real $N rows)"; continue; fi
  diff=""; n=0
  for i in $(seq 0 $((N-1))); do x=${a:$i:1}; y=${b:$i:1}; X=${x^^}; Y=${y^^}; tot=$((tot+1)); if [ "$X" = "$Y" ]; then agree=$((agree+1)); else n=$((n+1)); diff+=" #$((i+1))(sim $x/real $y)"; fi; done
  echo "$s: $((N-n))/$N agree.${diff}"
done
echo "TOTAL: $agree/$tot rows agree"
