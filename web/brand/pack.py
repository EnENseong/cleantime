"""render.sh가 뽑은 PNG를 앱 위치로 옮기고 favicon.ico(16·32·48)를 묶는다(12-G-2)."""
import shutil
import sys
from pathlib import Path

from PIL import Image

out = Path(sys.argv[1])
app = Path('src/app')

# 크기 확인: 헤드리스 창 크기와 결과가 다르면 멈춘다
EXPECT = {
    'tile-16': (16, 16), 'tile-32': (32, 32), 'tile-48': (48, 48), 'tile-192': (192, 192),
    'square-180': (180, 180), 'square-512': (512, 512), 'maskable-512': (512, 512),
    'og-landing': (1200, 630), 'og-default': (1200, 630), 'github-social': (1280, 640),
}
for name, size in EXPECT.items():
    with Image.open(out / f'{name}.png') as im:
        if im.size != size:
            sys.exit(f'{name}: {im.size} != {size}')

# favicon.ico: 크기마다 따로 그린 그림(16·32는 작은 형태)을 그대로 담는다
frames = [Image.open(out / f'tile-{s}.png').convert('RGBA') for s in (16, 32, 48)]
frames[2].save(app / 'favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)], append_images=frames[:2])

shutil.copy(out / 'tile-192.png', app / 'icon.png')
shutil.copy(out / 'square-180.png', app / 'apple-icon.png')
shutil.copy(out / 'square-512.png', 'public/brand/icon-512.png')
shutil.copy(out / 'maskable-512.png', 'public/brand/icon-maskable-512.png')

# 공유 이미지는 투명 바탕이 없도록 RGB로 저장한다(카카오·X 썸네일)
for name in ('og-landing', 'og-default'):
    Image.open(out / f'{name}.png').convert('RGB').save(f'public/og/{name}.png', optimize=True)
Image.open(out / 'github-social.png').convert('RGB').save(out / 'github-social.png', optimize=True)
print('ok')
