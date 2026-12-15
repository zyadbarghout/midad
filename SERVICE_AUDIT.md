# Service and study pipeline audit

Historical snapshot from 23 October. See [CODEBASE_REVIEW.md](CODEBASE_REVIEW.md) for the 26 October review, current fixes, cleanup and live inference failures. The live AI artifact now records the latest review attempt; the older timings below are historical.

Inspected 23 October 2026; updated application version **0.10.0**. `www/` is the application source. The Node server serves it and proxies `/api/` to the Python service. The existing hosting directory is generated output, and its nested deployment metadata is separate from the local runtime.

## Runtime files

| Files/directories | Required for |
| --- | --- |
| `Start-Midad.cmd`, `tools/start.ps1` | Starting the installed app on Windows |
| `tools/serve.mjs` | Static HTTP, media byte ranges and the document API proxy |
| `tools/build-beta.mjs`, `www/precache.js`, `www/service-worker.js` | Asset integrity checks and versioned offline caching |
| `www/index.html`, `app.js`, feature JS/CSS, `assets/`, `vendor/pdfjs/` | The browser application, source media and PDF rendering |
| `voice_service/app.py`, `requirements.txt`, `.venv-voice/` | The local FastAPI service |
| `voice_service/accounts.py`, `account_context.py`, `documents.py` | Account isolation, PDFs, extraction jobs, page text and protected revisions |
| `voice_service/cpu_ocr.py`, `legacy_ocr.py`, `vision_ocr.py`, `layout_ocr.py` | Independent OCR engines, detailed vision and region processing |
| `voice_service/cloud_ocr.py` | Explicit Mistral OCR requests |
| `voice_service/book_search.py`, `study_ai.py` | Incremental FTS search, passage retrieval and local model generation |
| `.tools/models/`, `.tools/ollama/` | Installed model weights and optional portable Ollama runtime |
| `.midad-data/` | Private accounts, library originals, extracted/corrected pages and database backups |

The Capacitor configuration and dependencies only support future native wrappers. `.venv-ocr/` and most `tools/benchmark-*` scripts are research dependencies. Neither is needed to start the reading service. Tests are development checks and are not loaded by the application.

## Pipeline

```mermaid
flowchart TD
    A[PDF upload or catalog import] --> B[Account-local immutable original and SQLite metadata]
    B --> C[Durable page extraction job]
    C --> D{Usable embedded text?}
    D -->|Yes| E[Versioned page text]
    D -->|No| F[Auto: CUDA EasyOCR or CPU fallback]
    C --> G[Explicit Qari or Paddle vision]
    C --> H[Explicit Mistral: selected page or book]
    F --> E
    G --> E
    H --> E
    E --> I[Human correction and reviewed flag]
    E --> J[Incremental Arabic-normalized FTS5 index]
    I --> J
    J --> K[BM25 pages and ranked passage chunks]
    K --> L[Local Gemma answer]
    L --> M[Validate source IDs and quoted text; link PDF pages]
    I --> N[Source passages, highlights or excerpts]
    N --> O[Offline quotation questions or Gemma drafts]
    O --> P[Human check, saved cards and scored review]
```

The search index refreshes lazily from SQLite triggers after text changes. Retrieval reads current text from the active account; it never searches another account's store. There is no semantic embedding index yet. Questions in a different language from the source may require source-language search terms.

PDF originals remain unchanged. Reviewed pages, manually entered text and saved corrections remain protected during OCR. In-flight results use page revision checks to avoid overwriting newer edits. Existing Mistral batching retains page mappings and refuses incomplete response batches; page-only trials now use the same protection.

## Annotation changes

The shared annotation toolbar now supports direct removal and visible undo after removal. List buttons use that same operation, so PDF areas, PDF word highlights, extracted text and excerpts behave consistently. Notes remain saved, their removed highlight links are cleared, and undo restores those links. Undo only changes the relevant highlight, preserving unrelated annotations.

Saved text annotations clear the native selection, allowing the next click to reopen editing. Keyboard Enter/Space opens text annotation controls. Delete/Backspace removes the selected annotation while those controls are open, except in editable fields. Area marking switches off after a completed mark. The PDF overlay keeps saved marks reachable over the word layer. Mobile controls stay within the viewport.

## OCR findings and measurements

The installed machine has an NVIDIA RTX 3060 Laptop GPU with 6 GB VRAM and CUDA PyTorch 2.8.0. EasyOCR previously used `gpu=False` and `batch_size=1`. The automatic Arabic path could run Tesseract, Paddle CPU and a large autoregressive vision model on the same page.

Automatic recognition now uses one independent OCR engine: CUDA EasyOCR when available, otherwise CPU EasyOCR. The old CPU consensus path is opt-in with `MIDAD_OCR_CPU_PREFLIGHT=1`. Detailed vision remains an explicit option, and is still the fallback where the independent engines are absent. Basic installations with no neural models fall back to Tesseract; English auto OCR also uses Tesseract. This avoids an automatic chain of slow recognizers on each Arabic page. Sparse recognition results cannot erase a longer previous transcription.

CUDA recognition batches eight text boxes by default (`MIDAD_OCR_BATCH_SIZE`, bounded to 1–32). A CUDA allocation failure during recognition retries one box at a time with a smaller detection canvas. `MIDAD_OCR_DEVICE=cpu` forces automatic CPU selection. OCR, narration and Gemma share model ownership within the service; inactive PyTorch models are released before another GPU user starts. The Ollama request uses `keep_alive=0` to release Gemma after generation.

Measured on the existing public, manually transcribed evaluation crops:

| Sample | CPU warm run | CUDA warm run | CPU character error | CUDA character error | CUDA word error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Modern Arabic, Nawawi | 10.110 s | 0.984 s | 2.82% | 1.74% | 6.59% |
| Historical Arabic, Ajurrumiyyah | 14.406 s | 0.828 s | 33.12% | 33.12% | 94.59% |

The first CUDA call took 7.329 seconds including model/library initialization. These are small crops, not full-page or full-book throughput guarantees. CPU and GPU measurements ran in separate processes with the same saved crops and references. Raw output, confidence, CER and WER are in [artifacts/ocr-device-audit.json](artifacts/ocr-device-audit.json). Repeat with `tools/benchmark-ocr-devices.py` after preparing the public crops.

Historical text remains poor with the fast engine. The earlier [Qari comparison](OCR_REVIEW.md) records better results on that difficult passage at substantially greater latency. Try an individual page using detailed vision or Mistral before choosing a whole-book engine. No cloud accuracy or speed result is claimed without a provider key and actual evaluation. [EasyOCR's API documentation](https://www.jaided.ai/easyocr/documentation/) describes GPU selection and recognition batching; measured accuracy above comes from this workspace.

## Gemma integration

`study_ai.py` provides `/api/library/ai/status`, `/ask` and `/quiz`. The browser exposes book questions in the reader and a Gemma generator in the quiz builder. The default model is [Gemma 3 4B in Ollama](https://ollama.com/library/gemma3:4b); `MIDAD_AI_MODEL` can select another locally installed model. The service only calls loopback Ollama endpoints.

Generation uses [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), bounded source context and output limits. The service validates the returned JSON, source IDs, quotation content and quiz choice structure. PDF line-wrap differences are accepted and restored to the original quotation. An answer without supporting citations becomes a refusal. Invalid citations are rejected. These checks do not establish that every answer or distractor is factually correct; all AI quiz cards start as unchecked drafts.

Before this change, the project had full-text search and quotation quizzes but no RAG generation. The current implementation adds lexical retrieval plus model generation. Semantic embeddings, reranking models, exhaustive accuracy evaluations and verified full-book question banks remain future work.

The portable Ollama runtime and `gemma3:4b` are installed in this workspace. Live checks passed for English and Arabic book answers and multiple-choice drafts on a disposable two-page library. Ollama reported all **35/35 layers on the GPU**; its cloud option is disabled. The four requests took **29.92 s**, **25.98 s**, **22.36 s** and **19.31 s**, respectively. These include model loading/unloading and test only short supplied passages. Raw responses, supporting quotations and unchecked cards are in [artifacts/study-ai-live.json](artifacts/study-ai-live.json); repeat with `tools/verify-study-ai.py` while other GPU work is idle.

The live run exposed two model format quirks that were corrected: surrounding quote marks are removed before checking the unchanged source words, and multiple-choice generation now uses a constrained zero-based answer index. The saved answer text is taken directly from that selected choice. Whitespace and quote formatting tolerance does not accept invented source words.

## Cleanup and recovery

Removed 36 generated previews, older prototype ZIPs and historical capture images/videos, reclaiming **390.1 MiB**. Runtime source, models, environments, media, private library backups and research evidence were preserved. The manifest of removed paths and sizes is `.tools/cleanup-manifest.json`.

The existing tests cover data protection and working functionality, so no test suite was removed. Two targeted checks were added: `study_ai_test.py` for retrieval/model/OCR contracts and `annotations_ai_browser.py` for the user-visible removal and study flows. Existing OCR and browser expectations were adjusted for the intended new automatic routing and area-mode behavior.

Before editing, source files were saved to `.tools/before-service-audit.zip`. A graceful service restart also created consistent SQLite backups under `.midad-data/maintenance/`. The cleanup did not remove account data or user annotations.

## Validation

All **51 JavaScript checks** and **67 Python service tests** pass. The existing workflow browser suite and the new annotation/AI browser suite also pass, including desktop/mobile annotation behavior, offline quiz restoration, live catalog search and account-scoped study data. Browser provider fixtures cover source links, unchecked drafts and UI behavior without uploading any documents to external providers. Live English and Arabic model checks also pass, as recorded above. Cloud OCR is contract-tested with fixtures; no paid provider request was made.

The local service remains a private development application. Production account hosting, HTTPS deployment, device builds, semantic retrieval and broader OCR/quiz quality evaluations are outside this change.
