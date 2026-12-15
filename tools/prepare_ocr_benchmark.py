"""Recreate evaluation images from the unchanged bundled scan."""
import json
from pathlib import Path
import pypdfium2 as pdfium
from PIL import Image

root=Path(__file__).resolve().parents[1]
(root/'.tools').mkdir(exist_ok=True)
with pdfium.PdfDocument(str(root/'www/assets/books/ajurrumiyya-1866.pdf')) as document:
    for number in [10,15,20]:
        page=document[number-1]
        bitmap=page.render(scale=3)
        bitmap.to_pil().save(root/f'.tools/ocr-page-{number}.png')
        bitmap.close();page.close()
reference=json.loads((root/'tests/ocr_reference.json').read_text(encoding='utf-8'))
with Image.open(root/'.tools/ocr-page-15.png') as image:
    region=tuple(round(v*(image.width if n%2==0 else image.height)) for n,v in enumerate(reference['region']))
    image.crop(region).save(root/'.tools/ocr-reference-crop.png')
print('Prepared scan pages and held-out evaluation crop.')
