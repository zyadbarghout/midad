"""Compare actual recognizer output with a held-out manually transcribed crop."""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def normalize(text):
    text = unicodedata.normalize('NFKD', text)
    text = ''.join(c for c in text if not unicodedata.combining(c))
    text = text.translate(str.maketrans({'أ':'ا','إ':'ا','آ':'ا','ى':'ي','ـ':''}))
    return re.sub(r'\s+', ' ', ''.join(c if c.isalnum() or c.isspace() else ' ' for c in text)).strip()


def distance(a, b):
    row = list(range(len(b)+1))
    for i, x in enumerate(a, 1):
        new = [i]
        for j, y in enumerate(b, 1):
            new.append(min(new[-1]+1, row[j]+1, row[j-1]+(x!=y)))
        row = new
    return row[-1]


def main():
    from PIL import Image
    from voice_service.legacy_ocr import recognize
    reference = json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))
    image = Image.open(ROOT/'.tools/ocr-page-15.png')
    region = reference['region']
    image = image.crop(tuple(round(v * (image.width if i%2==0 else image.height)) for i,v in enumerate(region)))
    image.save(ROOT/'.tools/ocr-reference-crop.png')
    old, confidence = recognize(image, 'ara+eng')
    (ROOT/'.tools/ocr-reference-tesseract.txt').write_text(old, encoding='utf-8')
    expected = normalize(reference['reference'])
    results = {'sample': reference, 'normalized_characters': len(expected), 'engines': {}}
    candidates=[('Tesseract',{'text':old,'completed':True})]
    for name,suffix in [('PaddleOCR-VL-1.6','vision'),('Arabic-Qwen3.5-OCR-v4','qwen'),('OpenITI apt-20221130','openiti'),('Qari NF4','qari'),('Qari prototype (merged BF16 compute)','qari-1003520-bf16')]:
        path=ROOT/f'.tools/ocr-reference-crop.{suffix}.json'
        if path.exists():candidates.append((name,json.loads(path.read_text(encoding='utf-8'))))
    for name, data in candidates:
        text=data['text']
        actual = normalize(text)
        results['engines'][name] = {'character_error_rate': round(distance(expected,actual)/len(expected),4), 'word_error_rate': round(distance(expected.split(),actual.split())/len(expected.split()),4), 'text': text,'completed':data.get('completed',True),'seconds':data.get('seconds')}
    (ROOT/'artifacts/ocr-comparison-0.7.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:{m:v for m,v in r.items() if m!='text'} for k,r in results['engines'].items()}))


if __name__ == '__main__':
    main()
