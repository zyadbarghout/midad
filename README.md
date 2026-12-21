# Midad · مِداد

**[Open the Arabic reading room](https://midad-reading-room.zyadbarghout.chatgpt.site/)** · [Sample PDF page](https://midad-reading-room.zyadbarghout.chatgpt.site/#read/riyad/1) · [Page quiz](https://midad-reading-room.zyadbarghout.chatgpt.site/#quiz/riyad/1) · [Topic practice](https://midad-reading-room.zyadbarghout.chatgpt.site/#topic/riyad)

The free reader links to **24 scanned books with 9,454 PDF pages** on the Internet Archive. [Try the opening of Al-Muwaṭṭaʾ](https://midad-reading-room.zyadbarghout.chatgpt.site/#scan/muwatta/5). [Try annotating page 30 of Riyad as-Salihin](https://midad-reading-room.zyadbarghout.chatgpt.site/#scan/riyad/30). Choose **تظليل** to tap words or drag across lines. Choose **ملاحظة** and tap the page to add a collapsible note. Drag the header grip to move it and the lower-left corner to resize it. You can drag the collapsed tab directly. The scans can take time to download. OCR, edition and page alignment vary. The separately numbered **3,235 study pages** are bundled with the site.

Each study page has three static Arabic comprehension questions drafted with Qwen, **9,705 in total**. Reveal the source passage, assess your own understanding and revisit difficult questions. A separate set of 12,940 multiple-choice exercises and browser-based topic retrieval with BM25 are also available. Notes, highlights, question feedback and scores stay in your browser. Export them from the notebook before clearing site data. See [the release review](RELEASE.md) for coverage, known gaps and model measurements.

The local reader also includes a [draft practice bank](QUESTION_BANK.md). **تدريب إضافي** adds four open questions per study page. **أسئلة الفصول** offers five-question rounds across 363 chapters and study units. All questions in this bank await expert review.

## Run the reader from a clone

Run the following command at the repository root with Python 3, then visit [the local reader](http://127.0.0.1:4319/).

```sh
python tools/preview-room.py
```

You can also serve the contents of `reading-room/` on a static host. The site needs no model, login or API key. The adapted OpenITI texts, study editions and exercises are shared under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). [Edition and source credits](reading-room/collection.json) · [Original asset credits](ASSET_SOURCES.md) · [Naskh font license](reading-room/OFL.txt) · [PDF.js license](reading-room/pdfjs/LICENSE).

## Full local app

On Windows install Node 22.13+ and Python 3.12. Run `powershell -ExecutionPolicy Bypass -File tools/setup-documents.ps1` once to set up the document service, then run **Start-Midad.cmd**. Go to [Arabic study editions](http://localhost:4173/#prototype) and sign in to add books. The full app includes private uploads, annotations, account storage, optional OCR and local AI. Its account progress is separate from the public reader. See [HANDOVER.md](HANDOVER.md) for architecture and operations and [REVIEW_24.md](REVIEW_24.md) for the OCR evaluation and earlier model baseline.


### Starting the services

Double-click **Start-Midad.cmd**, or run:

```powershell
powershell -ExecutionPolicy Bypass -File tools/start.ps1
```

Open **http://localhost:4173/**. The launcher starts the static web server, the installed Python document/speech service, and the portable Ollama service when installed. All three bind to this computer. Keep the same browser and URL to retain access to its saved study data.

Manual startup on the same service port as the launcher:

```powershell
$env:MIDAD_SERVICE_PORT='8001'
node tools/build-beta.mjs
node tools/serve.mjs
# In another terminal:
.\.venv-voice\Scripts\python.exe -m uvicorn voice_service.app:app --host 127.0.0.1 --port 8001
```

Node 22.13+ can replace the portable Node executable. The web server needs no npm packages. Python 3.12 is used by the Windows setup scripts.

## PDF reading and annotations

Upload PDFs from My Library or import an edition through Discover. Digital PDFs supply their own text; scans require OCR. The reader supports page/spread views, zoom, source-linked notes, bookmarks, offline downloads and text corrections with revision history.

For scans, click **Recognize page text**, then drag over the PDF words to highlight them. **OCR options** opens recognition/quality choices. Choose **Device voice** beside **Listen to this page** for immediate narration with an installed local voice; missing page text is prepared automatically.

Select PDF words or extracted text to open annotation options. **Click a saved highlight → Remove highlight** to erase it. The highlight lists also have direct **Remove** buttons. **Undo** remains available after removal, and linked notes are retained. Open a highlight's options and press Delete or Backspace for keyboard removal. Input fields keep their normal editing keys.

Area marking switches off after a highlight is drawn so the saved mark can be clicked and edited. Corrections and reviewed pages are protected from OCR replacement.

## OCR choices

- **Absir Mini** is the optional higher-accuracy local Arabic print engine. In OCR options, preview the whole page or select a region. To save a full-page run, choose Absir in Scan recognition and retry the page. See [measurements and setup](REVIEW_24.md). The six-crop benchmark excludes diacritics and does not establish full-page accuracy.

- **Auto local** extracts embedded PDF text first. For Arabic scans it uses batched EasyOCR on CUDA when available, then CPU EasyOCR if necessary. English scans use Tesseract.
- **Detailed Arabic OCR**, **Arabic text regions** and **Faster local vision** select the existing Qari/Paddle vision models explicitly. These can be substantially slower.
- **Compare independent local OCR engines** previews alternatives without replacing saved text. It uses GPU EasyOCR when available.
- **Extraction & exports → Optional cloud OCR – Mistral** can process the current page first or the remaining scan pages. Supply a provider key and approve the selected pages. Provider charges may apply. The key is discarded after the job and is not saved in browser storage or the database.

Install the basic document service and optional CUDA OCR on another Windows computer:

```powershell
powershell -ExecutionPolicy Bypass -File tools/setup-documents.ps1
powershell -ExecutionPolicy Bypass -File tools/setup-local-ocr.ps1 -Gpu
```

The second command installs CUDA PyTorch and the independent OCR models. CPU-only installation omits `-Gpu`. Historical Arabic scans remain difficult: GPU acceleration does not make them verified transcriptions. Compare important passages against the PDF and save corrections as reviewed.

## Local AI book answers and quiz drafts

The reader has **Ask this book · local AI**. It retrieves current, account-local page text, asks the model for an answer, validates supporting quotations and links citations to PDF pages. It searches checked pages by default. Uncheck that filter to include unreviewed OCR.

In Review, select **Generator → Local AI question drafts** to draft up to ten source-linked questions from excerpts, highlights, pasted text or book pages. Every model-generated card starts unchecked. Review it against the source before starting a quiz. Quotation practice can also use explicitly studied pages without a model. Save pages offline before disconnecting.

Portable Windows setup, if Ollama is not already installed:

```powershell
.\.venv-voice\Scripts\python.exe tools/setup_study_ai.py
powershell -ExecutionPolicy Bypass -File tools/start-study-ai.ps1 -Pull
```

This downloads the official portable runtime and `qwen3:4b-instruct`; allow several GB of disk space. Models stay in `.tools/models/Ollama`. If using an existing Ollama installation, run `ollama pull qwen3:4b-instruct` and start Ollama instead.

The model name can be changed with `MIDAD_AI_MODEL`. `MIDAD_OLLAMA_URL` defaults to `http://127.0.0.1:11434` and accepts local HTTP servers only. Generation shares a lock with OCR and narration; idle PyTorch models are evicted before inference, and the model unloads after each request. Retrieval currently uses Arabic-normalized FTS/BM25 and passage ranking. Semantic embeddings are not implemented. Citation checking confirms quotations, not the correctness of every generated claim.

## Files and data to keep

| Path | Role |
| --- | --- |
| `www/` | Web application source, bundled PDF/audio assets and PDF.js vendor files |
| `tools/serve.mjs`, `tools/build-beta.mjs` | Local HTTP/API proxy and offline cache build |
| `tools/start.ps1`, `tools/start-voice.ps1`, `tools/start-study-ai.ps1` | Windows service launchers |
| `voice_service/app.py`, `voice_service/requirements.txt` | FastAPI entry point and base service dependencies |
| `voice_service/documents.py`, `cpu_ocr.py`, `vision_ocr.py`, `layout_ocr.py`, `cloud_ocr.py` | PDF extraction, jobs, protected corrections and local/cloud OCR |
| `voice_service/book_search.py`, `voice_service/study_ai.py` | Incremental search index, grounded answers and quiz drafts |
| `www/annotations.js`, `pdf-reader.js`, `documents.js`, `excerpt-reader.js` | Annotation behavior and readers |
| `www/study-ai.js`, `quiz-builder.js`, `review-room.js`, `state.js` | AI controls, quiz practice and validated study storage |
| `.midad-data/` | Private accounts, original PDFs, text, corrections and maintenance database backups |
| `.tools/models/`, `.venv-voice/` | Downloaded models and the installed Python service environment |
| `tests/` | Account/data protection, extraction, service and browser regression checks |

`.venv-ocr/` and the standalone OCR benchmark scripts are research tooling, not startup dependencies. `sites/midad-beta/dist` is generated hosting output; `www/` remains the source of truth. Keep the nested hosting metadata when rebuilding. Native Capacitor projects are optional and have not been validated on devices.

## Verification and build

```powershell
node --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/annotations_ai_browser.py
.\.venv-voice\Scripts\python.exe tests/workflows_browser.py
.\.venv-voice\Scripts\python.exe tests/reliability_browser.py
node tools/build-beta.mjs
```

Browser checks use Playwright from `.tools/python` and installed Chrome, with disposable account libraries. `annotations_ai_browser.py` uses provider fixtures; live model measurements are reported separately in the audit. To rebuild a static hosting copy, add `--package` to the build command. Static hosting alone does not provide the document, speech or local AI API.

For OCR evaluation, run `tools/benchmark-ocr-devices.py` after preparing the held-out public crops described in [OCR_REVIEW.md](OCR_REVIEW.md). Raw measurements are in [artifacts/ocr-device-audit.json](artifacts/ocr-device-audit.json).

Export the library ZIP and the browser Settings JSON backup to preserve both document data and study annotations. Local accounts separate libraries on this computer; public hosting needs an authenticated HTTPS deployment and operational hardening.

Media provenance: [ASSET_SOURCES.md](ASSET_SOURCES.md). Detailed existing speech setup: [VOICE_INTEGRATION.md](VOICE_INTEGRATION.md). Earlier PDF workflow research: [PDF_WORKFLOW.md](PDF_WORKFLOW.md).
