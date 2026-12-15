"""Evaluate the production recognizer against whole reference strings, counting failed pages."""
import hashlib
import json
import sys
import time
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from voice_service.absir_ocr import absir_ocr
from voice_service import cpu_ocr
from tools.score_ocr import normalize, distance


def read(name):
    return json.loads((ROOT / 'tests' / name).read_text('utf-8'))


def score(rows):
    chars = sum(row['characters'] for row in rows)
    words = sum(row['words'] for row in rows)
    return dict(n=len(rows), characters=chars, words=words,
                characterAccuracy=round(1-sum(row['charEdits'] for row in rows)/chars, 5),
                wordAccuracy=round(1-sum(row['wordEdits'] for row in rows)/words, 5))


def main():
    samples = [dict(file=f'{name}-reference-crop.png', kind=kind, development=True,
                    reference=read(ref)['reference'])
               for name, kind, ref in [('ocr','historical','ocr_reference.json'),
                                        ('nawawi','modern','nawawi_ocr_reference.json')]]
    samples.extend(read('arabic_print_samples.json'))
    report = dict(revision=absir_ocr.revision, metric='1 - pooled normalized edit rate, tools.score_ocr',
                  limitations='Body crops from two editions. Provisional transcriptions. Development samples informed preprocessing.',
                  engines={})
    for engine in ['absir','easyocr-gpu']:
        rows = []
        for sample in samples:
            path = ROOT / '.tools' / sample['file']
            with Image.open(path) as source:
                image = source.crop(sample.get('box')).convert('RGB')
            start = time.monotonic()
            error = None
            try:
                if engine == 'absir':
                    text = absir_ocr.recognize(image)[0]
                else:
                    text = cpu_ocr.recognize(image, engine)[0]
            except Exception as exc:
                error, text = str(exc), ''
            row = dict(file=path.name, kind=sample['kind'], development=sample.get('development',False),
                       imageSHA256=hashlib.sha256(image.tobytes()).hexdigest(),
                       seconds=round(time.monotonic()-start,2), error=error)
            image.close()
            a,b = normalize(sample['reference']),normalize(text)
            row.update(characters=len(a), words=len(a.split()), charEdits=distance(a,b),
                       wordEdits=distance(a.split(),b.split()))
            rows.append(dict(**row,text=text))
            print(engine, path.name, score([row]), error, flush=True)
            result = dict(rows=rows, overall=score(rows))
            for key, group in [('additional',[r for r in rows if not r['development']]),
                               ('historical',[r for r in rows if r['kind']=='historical']),
                               ('modern',[r for r in rows if r['kind']=='modern'])]:
                if group:
                    result[key] = score(group)
            report['engines'][engine] = result
            (ROOT/'artifacts/absir-evaluation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
            if error and not text and len(rows)==1:
                raise RuntimeError(error)
        print(engine, result['overall'],flush=True)


if __name__ == '__main__':
    main()
