#!/bin/sh
# 청소때 브랜드 자산을 다시 뽑는다(12-G-2). macOS Chrome + Python Pillow 필요.
#   sh brand/render.sh   (web/ 에서 실행)
# 결과: src/app/favicon.ico·icon.png·apple-icon.png, public/brand/*.png, public/og/*.png, brand/out/github-social.png
set -eu
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT=brand/out
mkdir -p "$OUT" public/brand public/og
PAGE="file://$(pwd)/brand/render.html"

shot() { # 이름 폭 높이
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --default-background-color=00000000 --virtual-time-budget=6000 \
    --window-size="$2,$3" --screenshot="$OUT/$1.png" "$PAGE#$1" >/dev/null 2>&1
}

for s in 16 32 48 192; do shot "tile-$s" "$s" "$s"; done
shot square-180 180 180
shot square-512 512 512
shot maskable-512 512 512
shot og-landing 1200 630
shot og-default 1200 630
shot github-social 1280 640

python3 brand/pack.py "$OUT"

# 머리 막대 로고(24px)용 벡터: 작은 형태(16 격자) 그대로
node -e "const s=require('./brand/symbol.js');require('fs').writeFileSync('public/brand/symbol-small.svg',s.symbolSVG({size:32,small:true})+'\n');require('fs').writeFileSync('public/brand/symbol.svg',s.symbolSVG({size:64,small:false})+'\n')"
