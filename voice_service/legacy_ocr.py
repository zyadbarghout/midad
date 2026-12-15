"""Standalone Tesseract adapter. Importing it never opens the document library."""
import csv
import io
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
ROOT=Path(__file__).resolve().parents[1]

def tesseract_path():
    candidates = [os.getenv('MIDAD_TESSERACT', ''), str(ROOT / '.tools/tesseract/tesseract.exe'),
                  shutil.which('tesseract') or '', r'C:\Program Files\Tesseract-OCR\tesseract.exe']
    return next((p for p in candidates if p and Path(p).is_file()), None)


def recognize(image, language, *, psm=3, adaptive=None, layout=None):
    binary = tesseract_path()
    if not binary:
        raise RuntimeError('OCR is not installed. Run tools/setup-documents.ps1, then retry extraction.')
    with tempfile.TemporaryDirectory(prefix='midad-ocr-') as temp:
        source, target = Path(temp) / 'page.png', Path(temp) / 'result'
        image.save(source)
        env = dict(os.environ, OMP_THREAD_LIMIT='2')
        # Arabic scans benefit from local Sauvola thresholding in our held-out
        # comparison. Keep the faster standard threshold for clean English.
        if adaptive is None:adaptive='ara' in language
        arguments=[binary,str(source),str(target),'-l',language,'--oem','1','--psm',str(psm)]
        if adaptive:arguments.extend(['-c','thresholding_method=2'])
        result = subprocess.run(arguments+['txt','tsv'],
                                capture_output=True, timeout=90, env=env, creationflags=0x08000000 if os.name == 'nt' else 0)
        if result.returncode:
            raise RuntimeError('OCR failed. Check that Arabic and English language data are installed.')
        text = target.with_suffix('.txt').read_text(encoding='utf-8').strip()
        rows = csv.DictReader(io.StringIO(target.with_suffix('.tsv').read_text(encoding='utf-8')), delimiter='\t')
        rows = [r for r in rows if r.get('text', '').strip() and float(r['conf']) >= 0]
        words = [(float(r['conf']), len(r['text'])) for r in rows]
        if layout is not None:
            from .text_layout import span
            for row in rows:
                x, y, w, h = [float(row[k]) for k in ['left', 'top', 'width', 'height']]
                value = span(row['text'], x, y, x+w, y+h, image.width, image.height, float(row['conf']))
                if value: layout.append(value)
        confidence = round(sum(c * n for c, n in words) / sum(n for _, n in words), 1) if words else None
        return text, confidence
