"""Fetch only the pinned public Absir files. No user documents are read."""
import shutil
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from voice_service.absir_ocr import FILES, FOLDER, REPO, REVISION, verify


def main():
    FOLDER.mkdir(parents=True, exist_ok=True)
    for name, expected in FILES.items():
        path = FOLDER / name
        if path.exists():
            verify(path, expected)
            continue
        temp = FOLDER / (name + '.part')
        url = f'https://huggingface.co/{REPO}/resolve/{REVISION}/{name}'
        with urllib.request.urlopen(url, timeout=180) as response, temp.open('wb') as stream:
            shutil.copyfileobj(response, stream)
        verify(temp, expected)
        temp.replace(path)
    print('Absir files verified.')


if __name__ == '__main__':
    main()
