"""Pinned, offline Arabic print recognition. No reference text enters inference."""
import hashlib
import html
import json
import re
import time
from pathlib import Path

from .gpu_resources import model_memory

FOLDER = Path(__file__).resolve().parents[1] / '.tools/models/AbsirMini'
FILES = json.loads(Path(__file__).with_name('absir_files.json').read_text('utf-8'))
REPO = 'g3ida/absir-arabic-ocr-mini'
REVISION = 'f516724a5792431c6cec9d856758c097c38c3956'
PROMPT = '</s><s><no_bbox><no_classes><output_markdown><predict_no_text_in_pic>'


def verify(path, expected):
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != expected:
            raise RuntimeError(f'Absir integrity check failed for {path.name}.')


def plain_text(markup):
    value = re.sub(r'</?(?:sup|strong|em|b|i)>', '', markup, flags=re.I)
    value = re.sub(r'<(?:br|hr)\s*/?>|</(?:p|h[1-6]|tr|footnotes)>', '\n', value, flags=re.I)
    value = html.unescape(re.sub(r'</?[a-zA-Z][^>]*>', ' ', value))
    return '\n'.join(' '.join(line.split()) for line in value.splitlines() if line.strip())


def prepare(image, contrast=True):
    from PIL import Image, ImageOps
    # Match the trained visual canvas without stretching the Arabic letterforms.
    view = ImageOps.autocontrast(image.convert('L'), cutoff=1) if contrast else image.convert('RGB')
    scale = min(1664 / view.width, 2048 / view.height)
    size = tuple(max(1, round(d * scale)) for d in view.size)
    return view.resize(size, Image.Resampling.LANCZOS).convert('RGB')


class Absir:
    model_id = REPO
    revision = REVISION + '-contrast-v1'
    model = processor = None

    def unload(self):
        self.model = self.processor = None

    def load(self):
        import torch
        if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
            raise RuntimeError('Absir needs a CUDA GPU with BF16 support. Choose another OCR option.')
        if not all((FOLDER / name).is_file() for name in FILES):
            raise RuntimeError('Install the optional Absir model with tools/setup_absir.py.')
        # Only the version-pinned local Transformers implementation is trusted.
        for name, digest in FILES.items():
            verify(FOLDER / name, digest)
        from transformers import AutoModel, AutoProcessor
        kwargs = dict(local_files_only=True, trust_remote_code=True)
        self.processor = AutoProcessor.from_pretrained(str(FOLDER), **kwargs)
        self.model = AutoModel.from_pretrained(str(FOLDER), dtype=torch.bfloat16, **kwargs).to('cuda').eval()

    def recognize(self, image, stop=None, *, contrast=True):
        started = time.monotonic()
        with model_memory.use(self, self.unload):
            if stop and stop.is_set():
                raise RuntimeError('OCR paused.')
            if self.model is None:
                self.load()
            import torch
            from transformers import StoppingCriteria, StoppingCriteriaList

            class Guard(StoppingCriteria):
                def __call__(self, input_ids, scores, **kwargs):
                    if stop and stop.is_set():
                        return True
                    if input_ids.shape[1] % 16:
                        return False
                    tail = input_ids[0, -256:].tolist()
                    return any(tail[-n:] * 4 == tail[-4*n:] for n in range(3, len(tail)//4+1))

            for attempt in range(2):
                if stop and stop.is_set():
                    raise RuntimeError('OCR paused.')
                with prepare(image, contrast and not attempt) as view:
                    inputs = self.processor(images=[view], text=PROMPT, return_tensors='pt',
                                            add_special_tokens=False).to('cuda')
                with torch.inference_mode():
                    output = self.model.generate(
                        **inputs, max_new_tokens=4096, max_time=155, do_sample=False,
                        repetition_penalty=1.2 if attempt else 1.0, forced_eos_token_id=None,
                        stopping_criteria=StoppingCriteriaList([Guard()]))
                if stop and stop.is_set():
                    raise RuntimeError('OCR paused.')
                if int(output[0, -1]) == self.model.generation_config.eos_token_id:
                    text = plain_text(self.processor.batch_decode(output, skip_special_tokens=True)[0])
                    if text and len(text) <= 50000:
                        return text, None, round(time.monotonic() - started, 2)
                if time.monotonic() - started > 120:
                    break
            raise RuntimeError('Absir did not finish a readable transcription. Earlier text was kept.')


absir_ocr = Absir()
