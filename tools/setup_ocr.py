"""Download a pinned, local-only PaddleOCR-VL model; resumable without hf-xet."""
import hashlib
import json
import urllib.request
import time
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = 'PaddlePaddle/PaddleOCR-VL-1.6'
REVISION = 'c5630abae1d940eafe0697512a0325494b02ab42'


def download(url, pending, size):
    """Bounded range downloads; a completed prefix and chunks survive interruption."""
    offset = pending.stat().st_size if pending.exists() else 0
    chunk_size = 8 * 1024 * 1024
    ranges = [(start, min(start + chunk_size, size)) for start in range(offset, size, chunk_size)]
    def part(bounds):
        start, end = bounds
        target = pending.with_name(pending.name + f'.{start}')
        if target.exists() and target.stat().st_size == end-start:
            return target
        for attempt in range(3):
            try:
                request = urllib.request.Request(url + f'&part={start}&attempt={attempt}', headers={'Range': f'bytes={start}-{end-1}'})
                with urllib.request.urlopen(request, timeout=90) as response:
                    if response.status != 206 or not response.headers.get('Content-Range','').startswith(f'bytes {start}-'):
                        raise RuntimeError('Model server did not honor the requested range.')
                    with target.open('wb') as output:
                        while data := response.read(1024 * 1024):
                            output.write(data)
                if target.stat().st_size != end-start:
                    raise RuntimeError('Incomplete model chunk.')
                print(f'Downloaded model chunk {start // chunk_size + 1}', flush=True)
                return target
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(attempt + 1)
    with ThreadPoolExecutor(max_workers=8) as pool:
        # Consume in order, so pending always remains a resumable contiguous prefix.
        for bounds, target in zip(ranges, pool.map(part, ranges)):
            with pending.open('ab') as output, target.open('rb') as source:
                while chunk := source.read(4 * 1024 * 1024):
                    output.write(chunk)
            target.unlink()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', choices=['paddle','qwen','qari-base','qari','glm'], default='paddle')
    args = parser.parse_args()
    model, revision, folder = {
        'paddle':(MODEL,REVISION,'PaddleOCR-VL-1.6'),
        'qwen':('sherif1313/Arabic-Qwen3.5-OCR-v4','a13733844c09624742c33a2e5de39ca55a8b937e','Arabic-Qwen3.5-OCR-v4'),
        'qari-base':('unsloth/qwen2-vl-2b-instruct-unsloth-bnb-4bit','2995340fa3f9bdad892c9dcead519b1165acdb14','Qari-base-4bit'),
        'qari':('NAMAA-Space/Qari-OCR-0.2.2.1-VL-2B-Instruct','6a3fe1f00c3d358674b74d07f9d54764f84ac8f2','Qari-OCR'),
        'glm':('sherif1313/Arabic-GLM-OCR-v2','8c77ea85ff2b3ee29d5fb867ab2397e4418cf491','Arabic-GLM-OCR-v2')
    }[args.model]
    target = ROOT / '.tools/models' / folder
    target.mkdir(parents=True, exist_ok=True)
    info = json.load(urllib.request.urlopen(f'https://huggingface.co/api/models/{model}/revision/{revision}?blobs=true', timeout=30))
    for entry in info['siblings']:
        name = entry['rfilename']
        if not (name.endswith(('.json', '.safetensors', '.jinja')) or name in {'tokenizer.model', 'LICENSE', 'README.md', 'merges.txt'}):
            continue
        size = entry['size']
        final = target / name
        if not final.exists() or final.stat().st_size != size:
            pending = final.with_suffix(final.suffix + '.partial')
            if size > 100 * 1024 * 1024:
                download(f'https://huggingface.co/{model}/resolve/{revision}/{name}?download=true', pending, size)
            offset = pending.stat().st_size if pending.exists() else 0
            if offset < size:
                request = urllib.request.Request(f'https://huggingface.co/{model}/resolve/{revision}/{name}?download=true', headers={'Range': f'bytes={offset}-'} if offset else {})
                with urllib.request.urlopen(request, timeout=90) as response:
                    if offset and response.status != 206:
                        offset = 0
                    with pending.open('ab' if offset else 'wb') as output:
                        while chunk := response.read(4 * 1024 * 1024):
                            output.write(chunk)
            if pending.stat().st_size != size:
                raise RuntimeError(f'Incomplete {name}. Run setup again to resume.')
            pending.replace(final)
        if entry.get('lfs'):
            with final.open('rb') as source:
                digest = hashlib.file_digest(source, 'sha256').hexdigest()
            if digest != entry['lfs']['sha256']:
                raise RuntimeError(f'Checksum mismatch: {name}')
        print(f'Verified {name}', flush=True)
    (target / '.ready.json').write_text(json.dumps({'model': model, 'revision': revision}), encoding='utf-8')
    print('Local vision OCR ready.', flush=True)


if __name__ == '__main__':
    main()
