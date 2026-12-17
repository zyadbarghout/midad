# Midad project handover

> **17 December 2026 update.** Start with [the current 0.13.0 release and review](RELEASE.md). The working reader, scan references, page coordinates and static banks live in the reading-room directory. The #scan route uses external print files. annotations.js stores marks and movable notes in relative page coordinates. page-turn.js animates adjacent scans with a reduced-motion fallback. Keep those page numbers separate from #study and #quiz. Rebuild steps and limitations are in RELEASE.md. Qwen3 4B Instruct is the default local model. [Earlier OCR and Gemma checks](REVIEW_24.md) remain available for comparison. [The public reviewer site](https://midad-reading-room.zyadbarghout.chatgpt.site/) is a separate static application. The local launcher and graceful stop helper now default to service port 8001. The ten-book results and earlier deployment assumptions below describe the previous build.

## Original handover

Prepared **15 December 2026** from the current workspace. Application version: **0.10.0**. Audience: the next developer, technical owner and content reviewer.

Midad is an Arabic-first Islamic reading and study application. It combines original PDF reading, text extraction and correction, annotations, narration, search, quizzes and revision. The immediate project objective is to establish whether ten important books can supply dependable, traceable text for quizzes based on a reader's progress.

**Handover conclusion:** the local ten-book content and progress pipeline works. Reliable automatic comprehension-question generation is still an evaluation problem. The prototype's PDF fidelity checks do not certify its source transcriptions, and literal citation checks do not certify an AI question's meaning. Continue with human-reviewed content and questions.

This document records implementation inspected on December 14–15 and execution evidence recorded through **December 9**. It does not assert that services are currently running, that the published website matches every workspace change, or that tests were rerun for this documentation change. No account data, credentials or model weights are embedded here.

## Contents

1. [Current scope and readiness](#1-current-scope-and-readiness)
2. [Architecture and deployment modes](#2-architecture-and-deployment-modes)
3. [Run and install the project](#3-run-and-install-the-project)
4. [Repository and module map](#4-repository-and-module-map)
5. [Content collections and provenance](#5-content-collections-and-provenance)
6. [The ten-book text prototype](#6-the-ten-book-text-prototype)
7. [PDF processing and reader behavior](#7-pdf-processing-and-reader-behavior)
8. [Accounts, persistence and synchronization](#8-accounts-persistence-and-synchronization)
9. [Search, RAG and quizzes](#9-search-rag-and-quizzes)
10. [Audio and narration](#10-audio-and-narration)
11. [API map](#11-api-map)
12. [Configuration and dependencies](#12-configuration-and-dependencies)
13. [Build, packaging and hosting](#13-build-packaging-and-hosting)
14. [Backup, restore and migration](#14-backup-restore-and-migration)
15. [Tests and recorded evidence](#15-tests-and-recorded-evidence)
16. [Operations and troubleshooting](#16-operations-and-troubleshooting)
17. [Known blockers and next work](#17-known-blockers-and-next-work)
18. [Change history and documentation index](#18-change-history-and-documentation-index)
19. [Receiving-owner checklist](#19-receiving-owner-checklist)

## 1. Current scope and readiness

| Area | Implemented | Boundary |
| --- | --- | --- |
| Reading | Original PDFs, facing pages, zoom, page jump, resume, focus mode and mobile layouts | Physical phone and native app acceptance remain open |
| Library | Upload, source discovery, import, hash deduplication, rename, delete, thumbnails and personal shelves | Local and hosted size limits differ |
| Text | Embedded extraction, OCR, per-page correction, reviewed flags, history and exports | Historical Arabic OCR is not generally reliable |
| Study | Notes, text/area highlights, bookmarks, favorites, explicit reading events, saved cards and scored sessions | Highlights are stored separately from the original PDF |
| Revision | Passage questions, quotation practice, recall ratings and scheduled reviews | Scheduling is a simple implementation, not a validated adaptive-learning system |
| Local RAG | Account-scoped lexical retrieval, book answers, quiz drafts and studied-page quizzes | No embedding index; all AI question drafts require review |
| Ten-book corpus | Complete digital study editions with checked extracted page text and pinned sources | New study pagination; not independently proofread editions |
| Audio | Recordings, device speech and optional local/hosted VoiceTut synthesis | Pronunciation, long-book narration and recording/page alignment remain limited |
| Accounts | Local password accounts or hosted ChatGPT identity; isolated libraries and revision-checked study sync | These are different identity systems and do not share an automatic migration |
| Offline | PWA shell, explicitly saved books/text/audio and account-scoped caches | Storage is browser-managed and may be evicted |
| Hosted website | Private Sites application, D1 metadata, R2 files, browser OCR and library restore | Local Gemma and the ten-book pilot are not enabled there |
| Docker | Invitation-only HTTPS deployment configuration and complete-server backup tooling | Image build, TLS and host-level acceptance were not established in this Windows workspace |
| Native apps | Capacitor configuration and dependencies | No `android/` or `ios/` projects or signed device releases are present |

The recorded website address is [midad-study-beta.socialwhale13.chatgpt.site](https://midad-study-beta.socialwhale13.chatgpt.site). Its recorded audience is owner-only with ChatGPT sign-in. Publication status and access must be checked through the owner's hosting account before a transfer or release; they were not checked for this handover.

## 2. Architecture and deployment modes

The main application is **plain JavaScript ES modules, HTML and CSS in `www/`**. The hosted wrapper uses React/Next-compatible tooling, but the reader itself is not a React application. All deployment paths reuse the same web source and select capabilities from `/api/account/session` through [www/runtime.js](www/runtime.js).

```mermaid
flowchart LR
    UI[Shared browser app in www] -->|Local API| Node[Node static server and proxy]
    Node --> Python[FastAPI document and speech service]
    Python --> SQLite[Account SQLite and original PDFs]
    Python --> Models[Optional OCR and VoiceTut models]
    Python --> Ollama[Loopback Ollama and Gemma]
    UI -->|Sites API| Worker[Hosted API in sites/midad-beta]
    Worker --> D1[Private D1 records]
    Worker --> R2[Private R2 objects]
    UI --> BrowserOCR[PDF.js and optional browser Tesseract]
    Caddy[Docker HTTPS proxy] --> Python
```

These are alternative runtime paths, not a requirement to run all components together.

| Mode | Entry point | Identity and persistence | Processing |
| --- | --- | --- | --- |
| Local Windows | `Start-Midad.cmd` → `tools/start.ps1`; Node serves `www/` | Password accounts; filesystem originals and account SQLite | Python extraction/OCR; optional local models and loopback Ollama |
| Docker server | `compose.yaml`; Caddy exposes HTTPS and forwards to FastAPI | Invitation-only password accounts; persistent `/data` volume | Base image provides Tesseract; neural weights and Ollama are not included |
| Sites website | `sites/midad-beta`; `/` redirects to `/index.html` | Platform ChatGPT identity; D1 records and R2 files | PDF.js/Tesseract.js on the reader's device; optional hosted narration |

The local Node proxy is deliberately restricted to local hostnames. It is not the internet deployment layer. Docker serves the web application from FastAPI behind Caddy. Sites runs a separate API implementation in [lib/api.mjs](sites/midad-beta/lib/api.mjs); Python changes do not automatically change hosted API behavior.

PostgreSQL, pgvector, Redis, a distributed worker queue and a production editorial publishing system are **not implemented**. They appear in the target design in [ARCHITECTURE.md](ARCHITECTURE.md), which also contains statements predating the hosted application.

## 3. Run and install the project

### Existing Windows workspace

Paths in this guide are relative to the repository root.

Run all commands from that directory unless a different directory is stated. The installed workspace contains a portable Node runtime in `.tools/` and Python in `.venv-voice/`. These are machine-local installations, not source dependencies to distribute.

```powershell
powershell -ExecutionPolicy Bypass -File tools/start.ps1
```

The launcher builds the offline manifest, starts the web server if needed, starts the portable Ollama service when installed, and starts the Python service when its environment is available. `-NoBrowser` skips opening a visible browser; `-Port 4174` chooses another web port.

| Service | Default address | Purpose |
| --- | --- | --- |
| Web application | `http://localhost:4173/` | Reader and same-origin API proxy |
| Python service | `http://127.0.0.1:8000/` | Documents, accounts, search, OCR and speech |
| Ollama | `http://127.0.0.1:11434/` | Optional local study model |

During the December 9 run, another application owned port 8000, so Midad used **8001**. Recheck ownership rather than stopping the other application. Both the Node proxy and Python launcher honor this setting:

```powershell
$env:MIDAD_SERVICE_PORT='8001'
powershell -ExecutionPolicy Bypass -File tools/start.ps1 -NoBrowser
```

An already running Node/Python process retains its startup configuration and imported code. Changing an environment variable or source file does not reload it; restart only the verified Midad processes when required.

For a manual start, run these in separate terminals:

```powershell
# Terminal 1: build and serve, with the selected API port
$env:MIDAD_SERVICE_PORT='8001'
.\.tools\node.exe tools/build-beta.mjs
.\.tools\node.exe tools/serve.mjs
```

```powershell
# Terminal 2: matching Python service
.\.venv-voice\Scripts\python.exe -m uvicorn voice_service.app:app --host 127.0.0.1 --port 8001
```

Local readiness is `/healthz`; speech/model information is `/health` directly or `/api/speech/health` through the proxy. Interactive API documentation is available at the Python service's `/docs` in local mode. Server mode disables those documentation endpoints. A 401 on a private library endpoint without a session is expected.

### Fresh Windows installation

The setup scripts target Python **3.12**. The hosted package declares Node **22.13+**; use a compatible full Node/npm installation for hosted or Capacitor development. The local static server uses Node built-ins and does not require `npm install` merely to read the app.

```powershell
# Basic PDF service and Tesseract assets
powershell -ExecutionPolicy Bypass -File tools/setup-documents.ps1

# Optional independent OCR; omit -Gpu for the CPU installation path
powershell -ExecutionPolicy Bypass -File tools/setup-local-ocr.ps1 -Gpu

# Optional local VoiceTut model and CUDA dependencies; large downloads
powershell -ExecutionPolicy Bypass -File tools/setup-voice.ps1 -LocalModel

# Optional portable Ollama runtime and study model
.\.venv-voice\Scripts\python.exe tools/setup_study_ai.py
powershell -ExecutionPolicy Bypass -File tools/start-study-ai.ps1 -Pull
```

Use the optional setups only for features required on that machine. Device speech does not require local neural TTS. Detailed vision OCR has separate setup in `tools/setup-ocr.ps1` and [OCR_REVIEW.md](OCR_REVIEW.md). A clean-machine installation of the complete optional stack has not been demonstrated; the general Python requirements are not a full environment lock.

## 4. Repository and module map

### Top-level directories

| Path | Role and handling |
| --- | --- |
| [www/](www/) | Source of truth for the shared web app, public bundled media and vendored browser engines |
| [voice_service/](voice_service/) | FastAPI application and local/server processing |
| [sites/midad-beta/](sites/midad-beta/) | Hosted application source, API, database schema, deployment integration and its own Git repository |
| [prototype/](prototype/) | Ten-book source manifest, optional typesetting requirements and feasibility notes |
| [tools/](tools/) | Startup, setup, build, source packaging, corpus preparation and research utilities |
| [tests/](tests/) | JavaScript contracts, Python service tests, fixtures and browser journeys |
| [deploy/](deploy/) | Caddy configuration and Linux complete-server backup helper |
| [artifacts/](artifacts/) | Evaluation reports, captures, samples and generated packages; evidence, not application source |
| `.midad-data/` | Private originals, account databases, source collection and prepared corpus; preserve and back up |
| `.tools/` | Portable runtimes, downloaded models, optional Python packages, logs and caches; not a public web directory |
| `.venv-voice/` | Installed service/model Python environment; rebuild on a new machine |
| `.venv-ocr/` | Separate research environment; not required for normal application startup |

### Browser code

| Files under `www/` | Responsibility |
| --- | --- |
| `index.html`, `app.js`, feature CSS | Shell, hash routing, navigation, feature mounting and account-change cleanup |
| `runtime.js`, `accounts.js`, `account-scope.js` | Capability selection, identity, synchronization, account-specific storage and cache names |
| `state.js` | Schema version 3, backup validation/migration, study events, schedules and persistent sessions |
| `content.js` | Small cited excerpt catalogue and its editorial sample questions |
| `library.js`, `editions.js`, `documents.js` | Shelves, edition metadata, account document catalogue and API integration |
| `catalog.js`, `fulltext-search.js`, `search-text.js` | External discovery, private-library search and text normalization |
| `pdf-reader.js`, `page-turn.js`, `pdf-selection.js` | PDF workspace, rendering, navigation, text/area selection and page-turn behavior |
| `annotations.js`, `excerpt-reader.js` | Highlight/note behavior, linking, editing, removal and undo |
| `extraction.js`, `ocr-compare.js`, `browser-documents.js` | Extraction controls, engine comparison and hosted browser processing |
| `read-listen.js`, `speech.js`, `device-speech.js`, `audio-tools.js` | Listening workspace, synthesis, device voices and recorded playback |
| `review-room.js`, `quiz-builder.js`, `study-ai.js` | Cards, saved review sessions, quotation questions and optional AI requests |
| `study-corpus.js` | Local ten-book pilot and import UI at `#prototype` |
| `offline.js`, `service-worker.js`, generated `precache.js` | Explicit offline downloads, account cache access, byte ranges and versioned shell caching |
| `library-restore.js` | Validated restore of the website's portable library ZIP |
| `manifest.webmanifest`, `icon.svg`, `assets/`, `vendor/` | PWA metadata, media, PDF.js and browser OCR assets with provenance |

Primary routes include `#home`, `#library`, `#discover`, `#pdf/{id}/{page}`, `#excerpts`, `#book/{id}`, `#read/{id}`, `#review`, `#review/{bookId}`, `#cards`, `#notes`, `#stats`, `#account`, `#settings` and local `#prototype`.

### Python service

| Module under `voice_service/` | Responsibility |
| --- | --- |
| `app.py` | FastAPI composition, lifespan, origin/account middleware, health, TTS and server static delivery |
| `accounts.py`, `account_context.py` | Password accounts, sessions, current account and study snapshots |
| `documents.py` | Account-scoped stores, immutable PDF import, page extraction, correction/history, jobs and exports |
| `book_search.py` | FTS5 index, dirty-page triggers, Arabic-normalized search and original-text snippets |
| `catalog.py` | Allowed source records, provider search, download validation and prepared core collection |
| `legacy_ocr.py`, `cpu_ocr.py` | Tesseract and independent EasyOCR/RapidOCR paths |
| `vision_ocr.py`, `layout_ocr.py`, `text_layout.py` | Explicit vision/region OCR, layout and selectable word geometry |
| `cloud_ocr.py` | Explicit, bounded Mistral OCR requests and page-response mapping |
| `study_corpus.py` | OpenITI parsing, prepared-corpus listing, integrity checks and account import |
| `study_ai.py` | Loopback Ollama, retrieval, structured answers, draft questions and progress scope |
| `voicetut_backend.py`, `gpu_resources.py` | Local/hosted speech, WAV cache and serialized model memory ownership |
| `deployment.py`, `backup.py` | Server configuration guards/rate limits and complete private backup/restore |
| `download_model.py`, requirements/constraints files | Optional model installation and dependency definitions |

### Hosted code and tools

`sites/midad-beta/app/page.tsx` redirects to the shared HTML app. `app/api/[...path]/route.ts` delegates API methods to `lib/api.mjs`. `app/chatgpt-auth.ts` and the connector integration support platform identity. `db/schema.ts` defines the D1 model; `drizzle/0000_natural_bullseye.sql` is its tracked migration. `lib/zip-stream.mjs` supports streaming backups. `scripts/`, `vite.config.ts` and `.openai/hosting.json` are part of the platform integration and must be retained.

Tool groups:

- `start*.ps1`, `setup*.ps1` and associated Python installers: runtime setup and launch.
- `build-beta.mjs`, `build-standalone.mjs`: asset integrity, shell versioning, hosting copy and demo launcher.
- `prepare-core-library.py`, `refresh-catalog.py`: original source collection and discovery metadata.
- `prepare-study-corpus.py`, `verify-study-prototype.py`: checked digital study editions and live ten-book evaluation.
- `verify-study-ai.py`, `verify_model_handoff.py`: local model and resource-handoff checks.
- `benchmark-*.py`, `prepare_ocr_benchmark.py`, `evaluate_ocr.py`, `score_ocr.py`, `render_ocr_report.py`, `experimental_arabic_ocr.py`, `evaluate_openiti.py`: research and evaluation, outside startup.
- `package-prototype.py`, `package-server.py`: source distributions with private data excluded.
- `stop-local-service.py`: narrowly verified Windows shutdown/SQLite snapshot helper, currently hardcoded to **port 8000**.

## 5. Content collections and provenance

There are four different content layers. Their counts must not be added together as though they were distinct, fully reviewed books.

| Layer | Contents | Source of truth |
| --- | --- | --- |
| Excerpt demo | Six cited study excerpts, eight book entries and twelve editorial sample questions | `www/content.js` |
| Public bundled media | Two complete historical scans: Al-Ajurrumiyyah, 38 pages; al-Dimyati on al-Waraqat, 24 pages. Three human-read Ajurrumiyyah audio tracks | `www/editions.js`, `www/assets/`, [ASSET_SOURCES.md](ASSET_SOURCES.md) |
| Prepared original core collection | 18 selected works in 31 PDFs; recorded 15,797 scan pages and about 1.53 GiB | `www/essential-books.json`, `www/core-library.json`, `.midad-data/collection/`, [CORE_COLLECTION.md](CORE_COLLECTION.md) |
| Ten-book study corpus | Digital transcriptions of ten works selected from that core, re-typeset and extracted with new study pagination | `prototype/corpus.json`, `.midad-data/study-corpus/` |

The core collection spans hadith, fiqh, seerah, prophets and companions. It includes Nawawi's Forty Hadith and Riyad; Bukhari and Muslim; Muwatta, Bulugh, Umdat al-Ahkam and Adab al-Mufrad; the four-madhhab fiqh collection, Bidayat, Quduri and Umdat al-Fiqh; Ibn Hisham and an abridged Shama'il; two separate Qisas al-Anbiya works; Usd al-Ghaba and al-Isaba. **Al-Fiqh ala al-Madhahib al-Arba'a is only volumes 1–3**, not a complete five-volume set. See the collection manifest for exact editions and volume coverage.

Active discovery uses NYU Arabic Collections Online and Open Library. Three pinned IslamHouse records supplement the core collection. Open Library is a discovery source and does not guarantee a downloadable PDF. Provider hosts, source IDs, rights metadata, redirects and file limits are validated before supported imports. Online availability can change.

The original Ajurrumiyyah recording uses a different edition from the bundled PDF and is not synchronized to its pages. A source scan, a modern digital transcription, editorial explanation, model output and a human recording are distinct records; preserve their separate attribution.

Rights are recorded per source. OpenITI adaptations in the pilot carry **CC BY-NC-SA 4.0**; commercial permission remains unresolved. A freely downloadable edition is not automatically public domain. Preserve media/vendor licenses and review the recorded rights before any wider distribution. This is a description of the project's recorded permissions, not a new rights clearance. Refer to [CONTENT_AND_RIGHTS.md](CONTENT_AND_RIGHTS.md) and each manifest rather than assuming one license covers the project.

## 6. The ten-book text prototype

### Prepared books

| ID | Work | Study PDF pages | Normalized words |
| --- | --- | ---: | ---: |
| `riyad` | رياض الصالحين — Riyad al-Salihin | 278 | 126,553 |
| `muwatta` | الموطأ — al-Muwatta | 384 | 155,627 |
| `adab` | الأدب المفرد — al-Adab al-Mufrad | 167 | 79,691 |
| `umdat-ahkam` | عمدة الأحكام — Umdat al-Ahkam | 68 | 26,352 |
| `bulugh` | بلوغ المرام — Bulugh al-Maram | 149 | 56,672 |
| `quduri` | مختصر القدوري — Mukhtasar al-Quduri | 95 | 42,722 |
| `umdat-fiqh` | عمدة الفقه — Umdat al-Fiqh | 64 | 29,424 |
| `bidayat-mujtahid` | بداية المجتهد ونهاية المقتصد — Bidayat al-Mujtahid | 660 | 306,426 |
| `ibn-hisham` | السيرة النبوية لابن هشام — Ibn Hisham's Sira | 621 | 281,440 |
| `prophets-kathir` | قصص الأنبياء — Ibn Kathir | 388 | 171,272 |
| **Total** | **Ten complete digital study editions** | **2,874** | **1,276,179** |

The upstream release is OpenITI **2025.1.9**, pinned to commit `cfc4157a3cf2054c0888f133970a4eaa3e22e58c`. Each source text and metadata file has a pinned SHA-256 in [prototype/corpus.json](prototype/corpus.json). Attribution, edition information and known upstream issues are retained.

### What the fidelity check proves

The original scan audit found no embedded text on any of **155 sampled pages across 31 PDFs**. That is a sample, not an OCR accuracy evaluation of every original page. Instead of claiming those scans were repaired, the pilot builds new study PDFs from complete digital transcriptions.

`tools/prepare-study-corpus.py` downloads or validates pinned sources, removes OpenITI metadata/structural markup and explicitly marked editor sections, handles end-of-source-page markers, and typesets the retained body. ReportLab, Arabic shaping and bidi handling create visible Arabic text. A dedicated pypdf glyph-run extractor reads the emitted PDF content in logical order.

Every extracted page and each full book must match the retained source after **NFKC normalization, removal of combining marks, and splitting letters/numbers in order**. All 2,874 pages pass that comparison. It excludes punctuation, diacritics, whitespace, layout and scholarly correctness. It does not prove that the transcription agrees with an authoritative print edition or that arbitrary PDF readers extract the same text.

Generic PDF.js/PDFium extraction reordered Arabic words and numeric/parenthetical content in experiments. The dedicated parser is deliberately limited to the PDFs emitted by this builder and uses a pypdf internal glyph-map helper. Preserve the pinned pypdf version or revalidate all pages when upgrading it. The app imports the checked extracted JSON rather than substituting generic extraction for this corpus.

Valid upstream page references are carried in `sourceRefs`. Zero/missing references remain unknown; Muwatta, Bulugh and Umdat al-Ahkam have substantial gaps. Cite **study PDF pages**, never silently map them to the older scans. Umdat al-Ahkam also lacks a recorded upstream review. All corpus pages initially remain editorially unreviewed.

### Files, rebuild and import

```text
.midad-data/study-corpus/
    sources/{book-id}.txt and {book-id}.yml
    pdfs/{book-id}.pdf
    pages/{book-id}.json
    report.json
```

The page map contains `page`, extracted `text` and `sourceRefs`. The report records PDF/page-map hashes, counts, parser, quality definition and source issues. The prepared files are separate from personal libraries and outside the public web bundle.

```powershell
.\.venv-voice\Scripts\python.exe -m pip install --target .tools/corpus-python -r prototype/requirements.txt
.\.venv-voice\Scripts\python.exe tools/prepare-study-corpus.py
```

The builder uses Windows Arial by default. Supply an Arabic TrueType font with `--font` on another machine and check its permissions. `--book riyad` rebuilds one work. `MIDAD_STUDY_CORPUS_DIR` can point at an already prepared directory. Rebuilding does not migrate existing imported account editions; treat changed PDFs/pagination as a new edition and protect existing annotations.

Open `http://localhost:4173/#prototype`, sign in and add the books. Import verifies the PDF and page-map hashes, checks page continuity and inserts the prepared text into the active account. Reimport of the same PDF preserves saved titles, corrections and reviewed text.

For the recorded demonstration, mark Riyad study pages **2 and 5** studied, visit page 6 without marking it, then choose **Quiz my studied pages** and request one multiple-choice question. The live browser test confirmed that page 6 was excluded. An earlier attempt on pages 1 and 3 was rejected for an unsupported answer; the demonstration is not a guarantee that every source page yields a valid question.

The [22.9 MB corpus archive](artifacts/midad-ten-book-study-corpus.zip) contains ten PDFs, ten page maps, twenty pinned source/metadata files, the manifest/report and attribution. It does not contain private account data or font files. See [prototype/README.md](prototype/README.md) for the full feasibility notes.

## 7. PDF processing and reader behavior

Local import validates/parses the PDF, rejects encrypted/invalid input, computes a SHA-256 and copies the original into private storage. Standard limits are **100 MiB and 1,000 pages**. Curated source IDs may use bounded **256 MiB/10,000-page** import allowances. Python server mode additionally enforces an account quota of 100 books/1 GiB by default; local mode does not enforce that aggregate quota. Hosted website limits are **25 MiB/1,000 pages** per PDF and 100 books/1 GiB per account; browser restore also has its own bounds.

For local extraction, usable embedded text is attempted first. Arabic scan auto processing chooses CUDA EasyOCR when installed, then available CPU paths; basic installations fall back to Tesseract. English uses Tesseract. Detailed Qari/Paddle/region modes are explicit choices. The old CPU-preflight chain is optional, not the default. GPU speed does not establish text accuracy.

Documents persist extraction scope/engine/resume information. Work executes in an in-process two-worker pool per document store; PDFium access and GPU users have separate locks. Interrupted work is recoverable/resumable through saved metadata, but there is no distributed durable queue. Graceful shutdown preserves resumable state. Hosted OCR is browser work: the tab must stay open, with results saved page by page and a bounded recognition time.

Mistral cloud OCR is an optional local/server path requiring the user's key and explicit selected-page/book consent. Keys are not persisted to browser storage or the database. Page batches must map back completely; incomplete results are rejected. The hosted Sites edition does not expose this cloud-OCR integration.

Page edits use optimistic revisions. Original extraction, current text, reviewed state and correction history are distinct. Reviewed/manual/corrected text and newer revisions are protected against stale or sparse OCR replacement. Native word geometry or OCR positions support selection on the scan; text quality and geometric alignment can still differ.

Notes/highlights may reference an excerpt, PDF page, text offsets or normalized scan rectangles. The shared toolbar supports color/style/opacity, linked notes, deletion and undo. Removing a highlight retains the note while clearing its highlight link; undo restores the relevant link. Text correction and annotation regression checks should travel together when changing selection or layout code.

Marks are not burned into the downloaded original PDF. Exporting standard annotated/searchable PDFs is future work. Original bytes must remain immutable.

## 8. Accounts, persistence and synchronization

### Local/server storage

```text
.midad-data/
    accounts.sqlite3
    library.sqlite3 and originals/        # legacy shared/guest library
    accounts/{32-hex-account-id}/
        library.sqlite3
        originals/{document-id}.pdf
    collection/                          # prepared original core collection
    study-corpus/                        # generated digital study editions
    maintenance/                         # private maintenance snapshots
```

`MIDAD_DATA_DIR` relocates this root. SQLite files must not be copied casually while active: WAL and running jobs make a raw file copy a poor substitute for a consistent snapshot.

| Store | Main records |
| --- | --- |
| `accounts.sqlite3` | `users`, `sessions`, `study`, `settings`; account identity, salted password hashes, hashed sessions and revisioned study snapshots |
| Per-library SQLite | `documents`, `pages`, `revisions`; PDF hash/provenance, page text/status/geometry and correction history |
| Search structures | `page_search` FTS5, `search_dirty` and triggers; lazily refreshed from changed/deleted pages |
| Browser study state | `schemaVersion:3`, reads/events, notes/drafts, highlights, bookmarks/favorites, reading/audio progress, quiz history, schedules and saved sessions |

Passwords use unique salts and scrypt. Session tokens are random, stored server-side as hashes and issued in HttpOnly/SameSite cookies; HTTPS/server mode adds Secure. Only the first local account may opt to copy the legacy shared library. Subsequent accounts start separately. Server mode requires an invitation and starts accounts empty.

The expected account ID in request headers/query parameters prevents stale requests from operating after an account switch; it does not replace cookie authentication. Local library sign-in becomes mandatory once accounts exist; server mode protects private APIs from first startup.

### Browser and synchronization

Browser keys/caches are scoped by account: `midad-account-{id}-study-v1`, account document catalogues and `midad-media-account-{id}`. Guest data uses the legacy prototype key. The service worker tracks each client's account in IndexedDB and separates account downloads from the public shell.

Study changes are saved locally and synchronized as a **whole revisioned JSON snapshot**. On a conflict, the user chooses the local or server copy; there is no field-level merge. Unsynchronized drafts remain browser-only and can be lost when browser data is removed. Use the same origin/browser profile or export data deliberately when changing hosts/ports.

Opening a PDF updates navigation/resume state. Only an explicit studied action adds its page reading event. A page at the highest visited number does not make all preceding pages eligible for quizzes. Recall sessions and grading positions persist independently; deleting a card must keep the session index correct and the next answer concealed.

Offline caching preserves selected books/text/audio, not every book automatically. Save again after text corrections to refresh an offline snapshot. Network responses, cache writes and account switches have stale-result guards. Quota failure must not replace fresh text with an older cache response or claim a failed download succeeded.

Account separation is application isolation, not encryption against someone who controls the OS/browser profile. Local/server password recovery and account deletion are incomplete. Hosted Sites supports deleting its stored Midad data; that does not delete the user's ChatGPT identity.

### Hosted persistence

The hosted schema contains `midad_study`, `midad_documents`, `midad_pages` and `midad_revisions`. Ownership participates in the keys and queries. PDF objects and thumbnails live in the private R2 binding, with records in D1. Platform identity is derived from the Sites integration; preview identities are test fixtures and must never become public authentication rules. Hosted metadata and browser caches are separate copies with the same synchronization caveats.

## 9. Search, RAG and quizzes

### Retrieval

Local full-text search uses SQLite **FTS5/BM25**, normalization and ranked passage chunks. Normalization is for search; displayed source text is retained. Triggers mark changed pages dirty, and the index refreshes lazily. Corrected text is the retrieval source, not a stale extraction copy. Hosted search implements its own account-bounded queries in `lib/api.mjs`; it is not the Python FTS implementation.

Book answers retrieve up to four source passages from the active account and optionally one document, using checked text by default. No matching evidence produces a refusal without a model call. Answers need exact supporting quotations and valid source IDs; formatting whitespace may be restored to the original source. Semantic entailment is not automatically established.

### Studied-page quiz pipeline

1. The reader records explicit studied page IDs in browser study history.
2. Review submits a document ID and those page numbers to `/api/library/ai/progress-quiz`.
3. The server verifies ownership and page bounds. With a topic, it restricts BM25 retrieval to the supplied pages **before ranking**. Without a topic, it samples up to four nonempty studied pages evenly.
4. Source excerpts are clipped to about 1,400 characters each; total quiz context is bounded to 6,000 characters. These limits mean a draft does not cover every studied sentence.
5. Loopback Ollama generates schema-constrained output, with up to ten requested questions. The configured default is `gemma3:4b`.
6. For multiple choice, the model supplies a source ID, short literal answer and three distractors. The server checks the answer occurs as whole words in that source, attaches the original passage, rejects duplicate alternatives, rotates the choices and computes the correct answer index.
7. Invalid evidence or structure returns an error. Valid cards are still `verified:false`; the user must check them against the source before starting a scored quiz.

The client supplies its own progress; the server enforces book/account/page boundaries but does not independently prove a person read a page. Progress is a personalization input, not an anti-cheating guarantee. Study/source text is passed as quoted data, not instructions. Retrieval grounding does not eliminate prompt-injection or semantic-quality evaluation work.

Recall-card generation and book answers retain exact quotation validation. Offline quotation practice is a separate deterministic generator in `www/quiz-builder.js`; it creates missing-word exercises without a model. Editorial sample questions in `content.js` are another separate path.

### Recorded ten-book outcome

On December 9, using a disposable library and one question per book:

| Check | Result |
| --- | --- |
| Complete imports and scoped retrieval | 10/10 passed |
| No matching evidence | Generation refused as expected |
| Drafts passing mechanical evidence checks | 6/10 |
| Rejected source-answer mismatches | 4/10 |
| Request latency | Median 8.28 seconds; 7.62–8.72 seconds observed |
| Live browser journey | Ten imports, studied-page restriction, review gate, scoring and small-screen layout passed |

An earlier prompt accepted 8/10 but produced several copied passages instead of meaningful questions. Failed and intermediate runs are retained in `artifacts/study-prototype-model-*-before.json`. Neither acceptance rate is educational accuracy. No expert-scored held-out benchmark exists, and the tuned ten-question run is too small to establish reliability.

Missing pieces include semantic/cross-language retrieval evaluation, better question/distractor evaluation, author/madhhab context checks and a versioned reviewed question bank. Do not equate an answer string's occurrence in a passage with a correct interpretation of that passage.

## 10. Audio and narration

| Path | Processing location | Limits and behavior |
| --- | --- | --- |
| Recorded audio | Bundled/provider recording, cached by the browser | Separate from PDF page text; playback supports speed, skip, bookmarks and sleep timing |
| Device speech | Browser/OS installed voice | Language availability varies; online voices require explicit consent and may send text to the OS provider; no generated WAV download |
| Local VoiceTut | Python service with optional installed model | Up to 4,000 characters/request; synthesized WAV playback/download/cache; serialized model use |
| Hosted VoiceTut | Author's Hugging Face service, via the relevant API | Up to 3,000 characters/request; network, quota and queue dependencies; text leaves the installation |
| Legacy Habibi/ArTST adapters | Explicit trusted driver scripts | Optional adapters, not the normal installed narration path |

VoiceTut is `mohammedaly22/VoiceTut-TTS`; 19 built-in voice labels are exposed. Local model files, tokenizer and inference dependencies have recorded revisions/hashes in [VOICE_INTEGRATION.md](VOICE_INTEGRATION.md). They are synthetic voices, not a claim that a named scholar narrated the text. No custom voice-cloning upload is exposed.

The local backend disables the model's text normalization so it does not silently rewrite the classical source. Model use shares service-level GPU ownership with OCR and study generation; inactive PyTorch models are released before another engine takes the GPU. Gemma requests set `keep_alive=0`. Separate Python processes do not share an in-memory lock, so avoid simultaneous GPU-heavy benchmark/service runs on this laptop.

Generated audio uses a text/voice/backend-specific cache, defaulting locally under `.tools/voice-cache` unless configured otherwise. Docker configures `/data/speech-cache`; browser clips use account media caches. See the backend for model-specific cache keys before changing normalization or model revisions.

Earlier VoiceTut timing samples range from seconds after loading to tens of seconds including load; those are individual checks, not a service-level target. Classical pronunciation, names, hadith chains and long-book continuity still need human assessment. TTS must not be represented as licensed Qur'anic recitation.

## 11. API map

The following paths describe the Python implementation unless noted. Exact request/response types live in the modules and local OpenAPI; this table is the navigation map, not a duplicate schema.

| Area | Routes | Main behavior |
| --- | --- | --- |
| Health | `GET /healthz`, `/health`, `/api/speech/health` | Readiness versus model/runtime capability; health is protected in server mode where applicable |
| Accounts | `GET /api/account/session`; `POST /register`, `/login`, `/logout` under that prefix | Session/capabilities and password lifecycle; Sites uses ChatGPT identity instead |
| Study sync | `GET`, `PUT /api/account/study` | Whole snapshot with optimistic revision |
| Library | `GET`, `POST /api/documents`; `GET /api/library/backup` | List/upload and account-library export |
| Document | `GET`, `PATCH`, `DELETE /api/documents/{id}`; `GET /file`, `/thumbnail`, `/export` under the document | Metadata, private originals and text export |
| Extraction | `POST /api/documents/{id}/process`, `/pause`, `/cloud-ocr`, `/ocr-preview`; `GET /extraction` | Processing lifecycle, consented cloud path, comparison and progress |
| Page text | `GET`, `PUT /api/documents/{id}/pages/{n}`; `GET /history`, `POST /prepare` under that page | Text/layout, protected correction, versions and preparation |
| Search | `GET /api/library/search`; `GET /api/documents/{id}/search`, `/study-passages` | Private-library search and bounded source passages |
| OCR options | `GET /api/library/ocr-engines` | Available processing engines |
| Catalog | `GET /api/catalog/providers`, `/search`, `/books/{id}`, `/collection`; `POST /api/catalog/import` | Provider discovery and validated private import |
| Pilot | `GET /api/library/corpus`; `POST /api/library/corpus/{book-id}/import` | Prepared digital study editions and integrity-checked account import |
| Local AI | `GET /api/library/ai/status`; `POST /ask`, `/quiz`, `/progress-quiz` under that prefix | Availability, grounded answers, draft quizzes and explicit progress scope |
| Speech | `GET /v1/tts/voices`; `POST /v1/tts/synthesize` | Raw WAV output; also exposed through `/api/speech/` aliases/proxy |

The Sites API covers the shared document/study contract and adds `DELETE /api/account/data`, browser page persistence/restore and provider file streaming. It reports browser processing, provides a disabled AI status and rejects AI generation. It does not implement the local corpus import. Keep shared frontend changes compatible with both APIs or gate them using runtime capabilities.

Typical responses: **400/422** invalid input or unusable evidence; **401** no active account; **403** origin/invitation restriction; **404** absent or other-account document; **409** stale account/page/study revision; **413** size/quota limit; **429** rate or active-generation limit; **502** invalid model output; **503** unavailable service/model/prepared edition.

## 12. Configuration and dependencies

No secrets are required to read this document. Do not copy real `.env` files, session cookies or provider tokens into source, screenshots or handover packages.

| Variable | Default or role |
| --- | --- |
| `PORT`, `HOST` | Node static server; defaults 4173 and `127.0.0.1` |
| `MIDAD_SERVICE_PORT` | Node proxy/Python launcher target; default 8000; 8001 used for the last local demo |
| `MIDAD_DATA_DIR` | Python data root; defaults to workspace `.midad-data`; Docker uses `/data` |
| `MIDAD_ALLOWED_ORIGINS` | Direct local API CORS/mutation allowlist; default localhost/127.0.0.1 on 4173; the same-origin Node proxy checks origins itself |
| `MIDAD_DEPLOYMENT` | `local` or `server`; server enables stricter startup/authentication/static hosting behavior |
| `MIDAD_PUBLIC_ORIGIN` | Required HTTPS origin with no path in server mode |
| `MIDAD_SIGNUP_CODE` | Private invitation secret, at least 24 characters in server mode |
| `MIDAD_DOMAIN` | Compose/Caddy domain; `.env.example` contains placeholders, not usable credentials |
| `MIDAD_LIBRARY_MAX_BOOKS`, `MIDAD_LIBRARY_MAX_BYTES` | Python server-mode account limits; defaults 100 and 1 GiB; not enforced as aggregate quotas in local mode |
| `MIDAD_RESUME_OCR` | Default `1`; disposable tests use `0` to prevent unrelated resumptions |
| `MIDAD_ALLOW_CLOUD_OCR` | Default `1`; tests normally disable external cloud OCR |
| `MIDAD_OCR_DEVICE`, `MIDAD_OCR_BATCH_SIZE` | Auto/cpu device selection and CUDA recognition box batch size; default batch 8, bounded 1–32 |
| `MIDAD_OCR_CPU_PREFLIGHT` | Default `0`; opt-in older CPU comparison routing |
| `MIDAD_OCR_PROVIDER`, `MIDAD_OCR_COMPUTE` | Explicit vision OCR choices; consult `vision_ocr.py` and setup notes |
| `MIDAD_AI_MODEL` | Default `gemma3:4b`; must be installed locally |
| `MIDAD_OLLAMA_URL` | Default `http://127.0.0.1:11434`; HTTP loopback only |
| `MIDAD_STUDY_CORPUS_DIR` | Overrides prepared corpus directory; otherwise below `MIDAD_DATA_DIR` |
| `MIDAD_VOICETUT_MODEL`, `MIDAD_VOICETUT_DEVICE` | Optional model path/device overrides |
| `MIDAD_VOICE_CACHE` | Optional synthesis cache directory |
| `HF_TOKEN` | Optional private credential for hosted Hugging Face usage; keep server-side |

The portable Ollama launcher configures a workspace model directory, one parallel request/loaded model, no cloud and zero keep-alive. Those are launcher settings, not proof that an independently started Ollama instance has identical configuration. Other trusted speech-driver overrides are defined in `app.py`.

| Manifest | Purpose |
| --- | --- |
| [package.json](package.json) | Root version/scripts and Capacitor 8 declarations; local web server has no application npm dependency requirement |
| [voice_service/requirements.txt](voice_service/requirements.txt) | Basic service dependencies; pypdf `6.21.2` and pypdfium2 `5.14.0` are pinned |
| [requirements-server.txt](voice_service/requirements-server.txt) | Pinned core Docker dependency set |
| [requirements-cpu-ocr.txt](voice_service/requirements-cpu-ocr.txt) | Optional independent OCR packages |
| [requirements-ocr.txt](voice_service/requirements-ocr.txt), [constraints-local.txt](voice_service/constraints-local.txt) | Optional vision stack and compatibility constraints |
| [requirements-voicetut.txt](voice_service/requirements-voicetut.txt) | Optional pinned-source speech integration; setup installs matching Torch/OmniVoice |
| [prototype/requirements.txt](prototype/requirements.txt) | ReportLab `4.5.1`, Arabic reshaping and bidi packages for building the corpus |
| [sites/midad-beta/package.json](sites/midad-beta/package.json) and its lockfile | Hosted Next/Vinext/Vite/React, Drizzle and Wrangler dependencies |

The recorded evaluation machine was an RTX 3060 Laptop GPU with 6 GiB VRAM and CUDA Torch 2.8.0. That describes the measurements, not a minimum or verified capacity plan. Optional packages/models are large and have independent licenses and compatibility requirements.

## 13. Build, packaging and hosting

### Shared web build

```powershell
.\.tools\node.exe tools/build-beta.mjs
.\.tools\node.exe tools/build-beta.mjs --package
```

The builder verifies bundled media against `www/asset-manifest.json`, hashes the shell, regenerates `www/precache.js` and updates the standalone demo launcher. PDFs/MP3s and heavy browser OCR engines are not all precached with the basic shell. Downloading a book remains an explicit operation.

`--package` copies the shared application into the configured Site's public output; current dynamic hosting uses `sites/midad-beta/public/`. `dist/` is generated hosted build output. Edit **`www/` first**, then regenerate; do not make a lasting frontend fix only in `public/` or `dist/`. Copying currently merges directories, so inspect for stale generated files after deleting source files.

### Hosted Sites application

The hosting project ID is `appgprj_6ad557b4637881919937cf508aa5e0e5`, with `DB` and `BUCKET` bindings recorded in `.openai/hosting.json`. This is deployment identity/configuration, not an access credential. Preserve it and the integration scripts when transferring the hosted source.

With a compatible Node/npm installation and the required Sites environment, the repository exposes:

```powershell
Set-Location sites/midad-beta
npm run install:ci
npm run dev
# Or build instead of starting dev:
npm run build
```

The wrappers choose the platform execution profile and install optional dependencies. Use the current Sites workflow for publishing and access settings; a successful local build is not publication. No publication is part of this handover. The recorded frontend/backend build passed locally after cleanup; owner access and remote bindings require the hosting owner.

The hosted website can run without this Windows PC. It does not run local CUDA/Ollama, so local RAG results and the ten-book pilot must not be described as already available on that website. New corpus data is not copied into the Site automatically.

### Docker and source packages

`Dockerfile` builds the shell, installs the pinned core service and Arabic/English Tesseract, runs as a non-root user and expects persistent `/data`. Compose adds Caddy, HTTPS-only public exposure, resource bounds, read-only application filesystem and private storage. The configured pilot is a single instance, capped at two CPUs and 4 GiB RAM. It has no installed neural model weights.

Follow [DEPLOYMENT.md](DEPLOYMENT.md) on the intended Linux host for DNS, `.env`, invitation code, build, readiness and real-domain acceptance. Never expose the app port directly when trusting proxy headers. Run one application process/container; locks, rate limits and SQLite ownership are process-local.

```powershell
# Generate source archives; not a live deployment or private-data backup
.\.venv-voice\Scripts\python.exe tools/package-server.py
.\.venv-voice\Scripts\python.exe tools/package-prototype.py
```

Packages exclude local environments, credentials, private libraries and model weights. Existing ZIPs are generated snapshots and can predate current source; regenerate before handing one to an installer. The ten-book archive is a separate content artifact. A Docker instance needs the prepared corpus in its runtime data directory to expose those local pilot editions.

Capacitor declares `org.midad.study`, `Midad`, web directory `www` and an Android HTTPS scheme. Root scripts call sync/open, but platform projects must first be created and API/auth/device-storage behavior designed. No native build/signing or physical-device result is supplied.

## 14. Backup, restore and migration

| Artifact | Contains | Restore/use |
| --- | --- | --- |
| Settings study JSON | Validated browser study state: notes, highlights, progress, cards, schedules and sessions | Import through Settings; does not contain original PDFs or every server-side page record |
| Local account Library ZIP | Consistent `library.sqlite3` and the exact `originals/` it references | Private library recovery; not the website ZIP format and not a complete account/server backup |
| Website Library ZIP | Portable originals, page text/geometry/history and synced study data | Website Account restore; use an empty library or resume the same backup |
| Complete-server ZIP | Account database, per-account libraries/originals and other included data-root files, with `BACKUP.json` | `voice_service.backup` into a new empty volume; excludes regenerable caches/maintenance snapshots |
| Source distribution ZIP | Application source/public media | New installation only; no personal libraries, environments or model downloads |
| Ten-book corpus ZIP | Source-derived PDFs/page maps/pinned source files and attribution | Prepared research corpus; no users or private annotations |

Before moving an existing installation, save/synchronize each account, export browser study JSON, then stop the service gracefully and take a complete consistent backup. Browser-only unsynchronized state is absent from a server backup. Keep private backups outside public static directories and source distributions.

On the Linux Docker host, from the project directory:

```sh
sh deploy/backup.sh /absolute/private/backup-directory
```

The helper stops the app, snapshots SQLite, streams a private ZIP and restarts the stack. For restoration use the isolated new-host/empty-volume procedure in `DEPLOYMENT.md`. Restore validates paths and SQLite integrity and refuses existing data; a failed restore may leave partial files in the new recovery volume. Verify recovery before changing DNS or deleting old copies.

Website restore currently accepts bounded, uncompressed members from the application's own ZIP format, with 30 MiB/member, a bounded directory and up to 100 historical revisions per page. It does not import arbitrary ZIPs or desktop SQLite libraries. Do not promise interchangeability between those formats.

Account IDs and edition/page identifiers matter: changing them can orphan highlights, schedules or progress. A new reflowed edition has different pagination even when the underlying work is the same. Transfer code and content separately from identity/private data, and verify a recovery account's reading history, corrections and notes after migration.

## 15. Tests and recorded evidence

### Recorded baseline, not a fresh handover test run

| Evidence | Last recorded result | Practical meaning |
| --- | --- | --- |
| JavaScript suite | 71 passed | State, account/cache behavior, server contracts, review and hosted API checks |
| Python suite | 82 passed after the pilot work | Document/account protection, OCR/model contracts, search, backup and corpus checks |
| Local workflow browser | Passed | Real mixed PDF upload/extraction, annotation, notes/cards, review/session persistence and discovery |
| Local reliability browser | Passed, including 42 route/viewport combinations | Missing pages, storage failures, offline fallbacks, authorization and small screens |
| Hosted browser evidence | Passed against disposable local D1/R2 state | Upload, browser OCR, corrections, two-browser sync, ZIP restore and offline reopening |
| Pilot corpus | Ten editions, all 2,874 pages passed the defined word comparison | Fidelity to retained digital source, not scholarly proofreading |
| Pilot live model | Six accepted/four rejected single-question requests | Mechanical grounding outcome, not expert-scored correctness |
| Pilot browser | Passed | Ten imports, explicit progress, live local generation, review gate and score |
| Shared/hosted builds | Passed locally | Buildability on the prepared machine; not a deployed/native/clean-machine acceptance |

Useful evidence files:

- [study-prototype-validation.json](artifacts/study-prototype-validation.json): full ten-book live evaluation, including failed model responses.
- [study-prototype-browser.json](artifacts/study-prototype-browser.json): successful real browser journey.
- [corpus-source-audit.json](artifacts/corpus-source-audit.json): sampled original-scan text audit.
- [codebase-review-browser.json](artifacts/codebase-review-browser.json) and [hosted-website-browser.json](artifacts/hosted-website-browser.json): previous local/hosted browser evidence.
- [ocr-device-audit.json](artifacts/ocr-device-audit.json): older measured OCR crops and device comparisons.
- `artifacts/study-prototype-model-*-before.json`: intermediate/failing generation evidence; preserve rather than replacing it with only successful examples.

An older crop benchmark recorded CUDA EasyOCR at 1.74% character/6.59% word error for modern Nawawi text, but 33.12% character/94.59% word error for historical Ajurrumiyyah text. This contrast explains why full-book OCR completion and confidence values must not be advertised as accuracy. These are small historical measurements, not current full-corpus benchmark scores.

### Run the checks

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/workflows_browser.py
.\.venv-voice\Scripts\python.exe tests/reliability_browser.py
.\.venv-voice\Scripts\python.exe tests/annotations_ai_browser.py
.\.tools\node.exe tools/build-beta.mjs --package
```

Most local browser journeys use [tests/local_test_service.py](tests/local_test_service.py), which starts temporary services on free ports with a disposable data directory and owns their teardown. Browser scripts import Playwright from `.tools/python` and use installed Chrome; those development packages are separate from the minimal production service requirements. Read older browser scripts' URL/setup assumptions before running them.

`tests/hosted_service_test.py` tests the **Python Docker/server mode**, despite its name. `tests/hosted_website_browser.py` tests the **Sites application**, only against a local preview using disposable developer state. Never point destructive preview fixtures at a deployed account. Hosted preview startup/bindings must be prepared separately.

Live inference checks, unlike unit fixtures, require actual model runtimes:

```powershell
.\.venv-voice\Scripts\python.exe tools/verify-study-prototype.py
.\.venv-voice\Scripts\python.exe tests/study_prototype_browser.py
```

The evaluator imports into a disposable library and uses real Ollama. It overwrites `artifacts/study-prototype-validation.json`; preserve a previous report if comparing runs. The browser test requires the prepared corpus and a live local model and can fail if the model rejects a draft. Contract tests and fixtures do not establish OCR, pronunciation or LLM semantic quality. Cloud OCR/provider-fixture tests are not evidence of paid-provider performance.

## 16. Operations and troubleshooting

| Symptom | Check/action |
| --- | --- |
| Web page loads but document operations return 503 | Confirm the Python service, matching `MIDAD_SERVICE_PORT`, and `.tools/voice-error.log`; static serving alone is insufficient |
| Startup finds another service on 8000 | Inspect its identity; select 8001 for both the proxy and Python process rather than terminating unrelated processes |
| Source/config changes do not appear | Verify the process working directory, rebuild the shell/copy, and restart the correct process; an already running launcher may reuse old services |
| Private API returns 401 | Sign in to the correct runtime; local password accounts and hosted ChatGPT identity are separate |
| Request returns 409 | Account changed or a page/study snapshot is stale; reload the scope or resolve the visible conflict without blindly replacing newer work |
| Book text is empty | Digital text may be absent; process OCR or import a prepared study edition; completion/confidence is not proofreading |
| Corpus unavailable/integrity error | Confirm `MIDAD_STUDY_CORPUS_DIR`, prepared `report.json`, source manifest and PDF/page-map hashes; rebuild rather than bypassing validation |
| Progress quiz has no eligible text | Explicitly mark studied pages, ensure text exists, check the reviewed-only option and use source-language focus words |
| AI returns 502 | The model violated the evidence/schema/choice contract; retain the rejection, review the source or use quotation practice; do not weaken checks merely to increase acceptance |
| AI unavailable/429 | Check Ollama/model installation and active generation; one inference request may already own the gate |
| GPU memory/latency problems | Avoid simultaneous services/benchmarks; check model handoff and installed device options; use CPU only as an explicit performance tradeoff |
| Device speech is silent | Check installed language/voice, browser permission and online-voice consent; recorded audio, device speech and neural synthesis are different providers |
| Hosted speech fails | Check provider quota/network; the original request is not silently replaced by another voice |
| Offline book shows older text | Save the book again after corrections; inspect storage errors and active account; preserve new network text if cache storage is full |
| Notes missing after moving URLs/profiles | Browser storage is origin/profile-specific; check account sync and exported study JSON before clearing anything |
| Hosted restore refuses an archive | Confirm it is the supported website Library ZIP and within member/history limits; local SQLite ZIPs require their own recovery route |

Local log files include `.tools/server.log`, `server-error.log`, `voice.log`, `voice-error.log`, `study-ai.log` and `study-ai-error.log`. Keep debug captures free of provider keys, session cookies and private book content unless the owner explicitly needs that evidence.

For shutdown, pause work and stop only processes verified to belong to this workspace. The Windows `stop-local-service.py` helper refuses anything except its narrowly checked port-8000 service/console and snapshots private SQLite data first. It **does not handle the 8001 demo port**. Do not use blanket Python/Node termination or delete SQLite WAL files to resolve a lock.

## 17. Known blockers and next work

| Priority | Blocker | Concrete next acceptance gate |
| --- | --- | --- |
| 1 | Editorial source reliability | A qualified reviewer compares representative difficult pages and missing-reference regions against named authoritative editions; record corrections and edition-specific references |
| 1 | Question semantics and model rejection rate | Build an expert-written, held-out set across all ten works; score entailment, answer key, distractors, ambiguity and abstention separately before selecting a better prompt/model |
| 1 | Commercial rights | Assign a content/rights owner and resolve permission for chosen source editions, adaptations and any paid use; do not assume public download/model availability grants permission |
| 2 | Reproducible development/release | Establish root version control, supported dependency locks and CI; demonstrate a clean-machine basic install and optional-model setup |
| 2 | Recovery and operations | Prove restores on the chosen host, define protected off-site backups and monitor storage/jobs/provider failure; confirm ownership/access before deployment |
| 2 | Reading coverage and retrieval | Evaluate longer progress histories, passage truncation, chapter boundaries, Arabic morphology and paraphrases; add semantic retrieval only against measured misses |
| 2 | Concurrent private use | Measure resource limits, cancellation/restarts and queue behavior; current locks/rate limits are single-process, not a scalable multi-worker design |
| 3 | Account lifecycle and sync | Complete the local/server password recovery/deletion story and define migration; evaluate merging independent study edits rather than choosing an entire snapshot |
| 3 | Device/accessibility validation | Exercise physical iOS/Android, screen readers, large fonts, storage eviction and long reading/listening sessions |
| 3 | Native delivery | Create platform projects, API/auth configuration, file/storage integration, signing and real-device tests; Capacitor declarations alone are insufficient |

Additional known gaps: standardized annotated/searchable PDF export, verified whole-book question banks, dependable classical pronunciation, robust long-book narration/alignment and complete editorial correction/publication workflows. Arbitrary hostile public PDF uploads need stronger isolation than an in-process parser. No current load/security audit is implied by passing functional tests.

At handover the root has no `.git` directory or root npm lockfile; the hosted Site has its own Git repository and npm lockfile. The Python service has additive migrations and Docker pins, but the entire optional local environment is not locked. The published audience, infrastructure credentials, operational owner, scholar/editor contacts and a formal issue tracker are not established by this workspace documentation. Transfer those through the project owner rather than inventing accounts or putting secrets in the repository.

Suggested immediate sequence: reproduce the recorded one-question demo; select and review difficult content samples; create the held-out question evaluation; settle source permissions; then decide whether to expand the reviewed pilot or change the model/content strategy. The present evidence supports continuing the prototype, not promising automatic scholarly correctness or unrestricted public release.

## 18. Change history and documentation index

The December 8 cleanup fixed a PDF fixed-ID import path that could overwrite/delete the original on conflict; account/sync race conditions; offline account-switch/cache quota behavior; review-session deletion/index behavior; and malformed hosted request validation. It removed 186 unused scaffold files, 22 direct hosted dependencies and redundant/shallow test material while retaining useful regression and research evidence.

The review backup is outside the project at `../midad-review-backup-2026-12-08/`, including `before.zip`, `before-rag.zip` and removed-file material/manifest. It is a historical workspace backup, not the application's current recovery format or a dependency of normal startup. Check actual availability before relying on it on another machine.

December 9 added the pinned digital corpus, integrity-checked account import, explicit studied-page retrieval and constrained draft-generation changes. It retained failed model evidence and documented the difference between text fidelity and reliable interpretation. No publication was part of that prototype change.

Use current source and the latest focused notes to resolve conflicting older documents:

| Document | Purpose/status |
| --- | --- |
| [README.md](README.md) | Normal entry point, running app and major features |
| [prototype/README.md](prototype/README.md) | December 9 corpus, live results, limitations, attribution and rebuild |
| [CODEBASE_REVIEW.md](CODEBASE_REVIEW.md) | December 8 fixes/cleanup, with a December 9 pilot pointer |
| [WEBSITE_RELEASE.md](WEBSITE_RELEASE.md) | Hosted capabilities, limits and prior website evidence; older test counts |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Docker/server installation, security assumptions and full backup/restore |
| [CORE_COLLECTION.md](CORE_COLLECTION.md) | Original 18-work selection, source editions, coverage and local-account behavior |
| [ASSET_SOURCES.md](ASSET_SOURCES.md) | Bundled PDFs, recording and vendor/media attribution |
| [LIBRARY_SOURCES.md](LIBRARY_SOURCES.md) | Discovery/source import and read/listen changes |
| [CONTENT_AND_RIGHTS.md](CONTENT_AND_RIGHTS.md) | Content/voice rights research and editorial acceptance checklist; not a blanket legal clearance |
| [VOICE_INTEGRATION.md](VOICE_INTEGRATION.md), [voice_service/README.md](voice_service/README.md) | Speech integration, API/setup and historical model measurements |
| [OCR_REVIEW.md](OCR_REVIEW.md) | OCR candidate comparison, setup and historical accuracy limits |
| [OCR_QUIZ_SEARCH_UPDATE.md](OCR_QUIZ_SEARCH_UPDATE.md) | Earlier independent OCR, quotation quiz and search implementation |
| [PDF_WORKFLOW.md](PDF_WORKFLOW.md), [PDF_ONLINE_UPDATE.md](PDF_ONLINE_UPDATE.md) | Earlier document-service and online-source workflow notes |
| [WORKFLOW_UPGRADE.md](WORKFLOW_UPGRADE.md), [UX_REVIEW.md](UX_REVIEW.md) | Reader/annotation/review changes and remaining UX observations |
| [HOOPLA_FEATURE_REVIEW.md](HOOPLA_FEATURE_REVIEW.md) | Shelves, discovery and recorded-player design history |
| [SERVICE_AUDIT.md](SERVICE_AUDIT.md) | Historical runtime/inference audit; several status statements and answer-schema descriptions are superseded |
| [PROJECT_STATUS.md](PROJECT_STATUS.md), [BETA.md](BETA.md) | Historical progress snapshots; not the latest feature/verification inventory |
| [ARCHITECTURE.md](ARCHITECTURE.md), [PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md) | Target architecture/earlier roadmap; distinguish proposals and old gaps from shipped code |
| [sites/midad-beta/README.md](sites/midad-beta/README.md) | Hosted release copy; preserve its integration metadata and source conventions |

Older files contain conflicting dates and assertions such as public hosting/RAG not yet existing. They document earlier stages; this handover explicitly distinguishes the implemented hosted application and local corpus work from the production target. Evaluate current behavior from its relevant code, not the oldest status table.

## 19. Receiving-owner checklist

- Obtain the complete source, hosted project access and any private data transfer separately. Establish a designated technical owner, content reviewer and deployment/backup operator.
- Preserve `.midad-data`, browser study exports and source/voice attribution before resetting or relocating this workspace. Keep secrets in the appropriate private environment.
- Confirm the intended runtime and port ownership, then install only the required processing stack. Verify readiness, authentication and private document isolation.
- Reproduce the ten-book demo with a disposable account, inspect its citations and understand why rejected generations are a useful result.
- Verify a data recovery path and establish version control/CI before continuing cleanup or dependency upgrades.
- Choose the next milestone using source/quiz evaluation and rights evidence. Record what is accepted, what remains unreviewed and who can approve publication.

For this handover, source/configuration and stored evidence were inspected; runtime code, accounts, services and hosting were not changed. The application suites, live model benchmark, cloud requests, publication state and physical-device behavior were not rerun or newly certified.
