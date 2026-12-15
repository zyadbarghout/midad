"""Install a project-local Windows OCR runtime without elevation or registry edits."""
import hashlib
import os
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / '.tools'


def download(url, path, expected=None):
    if path.is_file() and (not expected or hashlib.sha256(path.read_bytes()).hexdigest() == expected):
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.download')
    print('Downloading', path.name, flush=True)
    urllib.request.urlretrieve(url, temporary)
    if expected and hashlib.sha256(temporary.read_bytes()).hexdigest() != expected:
        temporary.unlink()
        raise RuntimeError('Download integrity check failed: ' + path.name)
    temporary.replace(path)


def main():
    if os.name != 'nt':
        raise SystemExit('On Linux install tesseract-ocr, tesseract-ocr-ara and tesseract-ocr-eng with your package manager. See PDF_WORKFLOW.md.')
    runtime = TOOLS / 'tesseract'
    if not (runtime / 'tesseract.exe').exists():
        download('https://www.7-zip.org/a/7zr.exe', TOOLS / '7zr.exe')
        download('https://github.com/ip7z/7zip/releases/download/26.05/7z2605-x64.exe', TOOLS / '7z-setup-current.exe')
        subprocess.run([str(TOOLS / '7zr.exe'), 'x', str(TOOLS / '7z-setup-current.exe'), '-o' + str(TOOLS / '7zip-current'), '-y'], check=True)
        download('https://github.com/tesseract-ocr/tesseract/releases/download/5.5.3/tesseract-ocr-w64-setup-5.5.3.20260724.exe', TOOLS / 'tesseract-installer.exe', 'bee9e3434bd94fd65387d9be28cd467a41f61b1275383b55b0f59a1331270ae4')
        # Extract the official NSIS package. Never execute its installer: it asks
        # for administrator rights, which a project-local runtime does not need.
        subprocess.run([str(TOOLS / '7zip-current/7z.exe'), 'x', str(TOOLS / 'tesseract-installer.exe'), '-o' + str(runtime), '-y'], check=True)
    for language, digest in {
        'ara': 'ab9d157d8e38ca00e7e39c7d5363a5239e053f5b0dbdb3167dde9d8124335896',
        'eng': '8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba'
    }.items():
        download(f'https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/{language}.traineddata', runtime / 'tessdata' / (language + '.traineddata'), digest)
    subprocess.run([str(runtime / 'tesseract.exe'), '--list-langs'], check=True)
    print('OCR ready. All document processing stays local.')


if __name__ == '__main__':
    main()
