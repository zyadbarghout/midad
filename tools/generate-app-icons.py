"""Export the existing SVG identity to installable PNG icons. No new artwork.

Requires the same Playwright/Chrome setup as the browser checks. Run only when
www/icon.svg changes; generated PNGs are included in the web source package.
"""
import base64
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.tools/python'))
from playwright.sync_api import sync_playwright

source = 'data:image/svg+xml;base64,' + base64.b64encode((ROOT / 'www/icon.svg').read_bytes()).decode()
output = ROOT / 'www/assets/icons'
output.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page()
    page.set_content('<canvas></canvas>')
    for size in [180, 192, 512]:
        png = page.evaluate('''async ({source, size}) => {
          const image = new Image(); image.src = source; await image.decode();
          const canvas = document.querySelector('canvas'); canvas.width = canvas.height = size;
          const context = canvas.getContext('2d'); context.fillStyle = '#143d35';
          context.fillRect(0, 0, size, size); context.drawImage(image, 0, 0, size, size);
          return canvas.toDataURL('image/png').split(',')[1];
        }''', {'source': source, 'size': size})
        (output / f'icon-{size}.png').write_bytes(base64.b64decode(png))
    browser.close()
print('Exported 180, 192 and 512 pixel app icons from www/icon.svg.')
