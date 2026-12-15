"""OCR coordinates over immutable page images; never synthesize word positions."""
import math
import re


def span(text, left, top, right, bottom, width, height, confidence=None):
    if not str(text).strip() or not all(math.isfinite(v) for v in [left, top, right, bottom, width, height]) or width <= 0 or height <= 0:
        return None
    x, y = max(0, left / width), max(0, top / height)
    r, b = min(1, right / width), min(1, bottom / height)
    if r <= x or b <= y:
        return None
    return {'text': str(text)[:2000], 'rect': {'x': x, 'y': y, 'w': r - x, 'h': b - y},
            'direction': 'rtl' if re.search(r'[\u0600-\u06ff]', str(text)) else 'ltr', 'confidence': confidence}


def detector_spans(results, width, height, rtl=True):
    # Detectors can return words or complete line fragments. Keep their true
    # boxes and reading order; do not claim character-level OCR alignment.
    rows = []
    for box, text, score in sorted(results, key=lambda r: (min(p[1] for p in r[0]), min(p[0] for p in r[0]))):
        xs, ys = [float(p[0]) for p in box], [float(p[1]) for p in box]
        value = span(text, min(xs), min(ys), max(xs), max(ys), width, height, round(float(score) * 100, 1))
        if not value:
            continue
        top, bottom = min(ys), max(ys)
        row = next((row for row in rows if min(row['bottom'], bottom) - max(row['top'], top) >= .5 * min(row['bottom'] - row['top'], bottom - top)), None)
        if row is None:
            row = {'top': top, 'bottom': bottom, 'parts': []}
            rows.append(row)
        row['parts'].append(value)
    return [value for row in sorted(rows, key=lambda r: r['top']) for value in sorted(row['parts'], key=lambda v: v['rect']['x'], reverse=rtl)][:5000]
