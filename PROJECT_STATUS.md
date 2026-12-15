# Midad project evaluation — 0.9.0

Historical progress report. The current assessment is [CODEBASE_REVIEW.md](CODEBASE_REVIEW.md), reviewed 26 October 2026; later features and measured limitations supersede the older capability tables below.

Reviewed 23 October 2026. **Working local prototype suitable for a small usability pilot; not ready for a public multi-user launch.** The project now supports importing a PDF, extracting digital text or OCR scans, reading the original, correcting the text, annotating, generating speech and returning to saved work.

## Independent OCR, quizzes and search (0.9.0)

Selectable Tesseract, Paddle CPU and EasyOCR work independently of CUDA. Read-only page comparison and conservative CPU-agreement routing precede Arabic vision fallback. EasyOCR reading order was fixed; normalized CER was 2.8% on the tested Nawawi page and 33.1% on the historical crop, so this is not a general Arabic accuracy guarantee. Source-based quotation quizzes now support generation, scoring, retrying misses, saved/offline sessions and source links. Per-account FTS5 provides full-text search with offline cached-text fallback. Online discovery supports federation and title/author/subject and phrase/word modes. 102 automated checks and eight Chrome suites pass. See [OCR_QUIZ_SEARCH_UPDATE.md](OCR_QUIZ_SEARCH_UPDATE.md).

## Reading and study workflow update (0.8.0)

Floating annotations, selectable digital PDF text, editable scan areas, durable whole-book OCR jobs with local fallback, opt-in Mistral OCR, book-linked cards/quizzes, recall scheduling, saved sessions and default live external catalog search are implemented. Local Arabic quality remains limited; new OCR candidates were measured and unsuitable candidates were rejected. Optional cloud OCR requires a user key and per-book approval; its live quality was not benchmarked. 46 Node and 41 Python checks pass. See [WORKFLOW_UPGRADE.md](WORKFLOW_UPGRADE.md).

## Islamic collection and local account update

18 selected works in 31 original PDFs (1.53 GiB) are prepared locally across all five requested subjects. Discover supports subject filters, edition/volume coverage, adding available sets, live search and explicit offline saving. The four-madhhab fiqh set is partial (volumes 1-3). Local accounts isolate documents/text/corrections and synchronize browser study data with revision checks. Caches/storage are separated by account, stale requests are rejected and account changes reset other tabs. See [CORE_COLLECTION.md](CORE_COLLECTION.md) for sources, exact collection, account migration, validation and limitations.

## Book source and read-along update

Live ACO discovery, edition details, PDF-quality selection and attributed/deduplicated PDF import are implemented. Six starter source editions and thumbnails are included. A real 24-page hadith-studies scan was added to the local library. Read / Read & listen / Study & notes, a compact player, sequential page narration and optional page continuation are available. Validation: 39 Node and 23 Python checks, five Chrome suites for this update, and actual local VoiceTut generation/replay. See [LIBRARY_SOURCES.md](LIBRARY_SOURCES.md) for sources, tested scope and limitations.

## Library and listening update

Hoopla-inspired personal shelves, recent-reading cards, combined topic/search/sort controls and per-title offline management are implemented. The recorded player now has persistent speed, skip controls, named timestamp bookmarks, a sleep timer and optional automatic next. Old backups remain compatible; new favorites and audio bookmarks are backed up. All 37 Node checks and the new feature, app smoke and reader Chrome suites passed. See [HOOPLA_FEATURE_REVIEW.md](HOOPLA_FEATURE_REVIEW.md) for sources, decisions and limitations.

## OCR and spread update

Qari replaces Tesseract as the Arabic-scan default; PaddleOCR is a faster explicit option. The checked crop improved from 76.6% to approximately 14–15% normalized character error, while word error remains high. OCR research, measured comparisons and setup are in [OCR_REVIEW.md](OCR_REVIEW.md). Old text, corrections and reviewed pages are protected; pause/resume now supports engine upgrades. Both new page textures appear during a spread turn, and odd-page endings no longer repeat a spread.

## Reader experience update

Version 0.7.0 keeps the reader mounted across turns, preserving window/book scroll, zoom, drafts and both players. A curved textured-sheet animation replaces the whole-spread flip. Correct spread progression, fit-to-page, focus mode, mobile controls, Notes/Listen tabs and quieter extraction tools are implemented. Session preferences and same-screen scroll are retained. Design decisions and remaining UX work are in [UX_REVIEW.md](UX_REVIEW.md).

## Current capability

| Area | Implemented | Boundary |
| --- | --- | --- |
| Library | Upload/drop, deduplication, thumbnails, title editing, search/filter, deletion | Single-user local service; 100 MB/1,000 pages; unlocked PDFs |
| Extraction | Embedded text or Arabic/English OCR per page; progress, pause/resume, retry and restart recovery | Historical Arabic, diacritics and complex layouts produce substantial errors |
| Text work | Selectable text, manual corrections/drafts, reviewed status, saved versions, stale-edit rejection | Separate text view; no on-scan word selection/searchable-PDF export |
| Reader | Real facing pages, turns, keyboard/swipe, jump/zoom/resume, area highlights and bookmarks | Physical phones/native apps remain untested |
| Notes | Word/area highlights, linked page notes, searchable notebook, Markdown export | Local account sync; explicit conflict choice, no automatic merge |
| Speech | Real local VoiceTut, 19 voice choices, selection/page-text handoff, WAV download and offline clips; hosted option | 4,000 local / 3,000 hosted characters/request; no full-book queue/alignment; pronunciation needs review |
| Persistence | Immutable originals, SQLite text/revisions, consistent library ZIP, validated study JSON backup | Account study sync; manual library ZIP restoration; no scheduled/cloud backup |
| Offline | Cached shell/renderer; explicit PDFs, extracted text, recordings and generated audio | Download after extraction; save again after later corrections |
| Study | Six cited excerpts, 12 editorial questions, scores, spaced review, progress/streaks | Full-book/uploaded pages do not create question banks |

## Problems fixed in this update

- The library could not accept user PDFs. Imports now persist outside the static web root, with generated paths and SHA-256 deduplication.
- Scanned books had no text workflow. Real local OCR now feeds readable text, search, correction, text highlights and VoiceTut. Digital/scanned/mixed pages share the same data model.
- Page text could not be corrected or reviewed. Original extraction and saved correction versions are retained. Reviewed text is protected; revision checks reject competing stale edits.
- There was no document notebook export or complete PDF library backup. Markdown/TXT/JSON exports and a consistent SQLite-plus-originals ZIP are available. Private files are excluded from source distribution.
- The final/only page could leave an empty facing-page column. It now fills the book width.
- API proxying, byte-range delivery and explicit offline text downloads work together. Local origin checks reduce unrelated-browser-page mutations; they are not authentication.

## Evidence and quality

The full-book upgrade is a background operation. This session validated real Qari pages, automatic decorated-page retries and the OCR/VoiceTut handoff; the remaining Al-Ajurrumiyyah pages continue through the running service. The reader shows current progress and failures. The final per-page report is written by `tools/upgrade_bundled_ocr.py` to `artifacts/ocr-book-upgrade-0.7.json`. Extraction coverage remains separate from human review.


**87 automated tests pass:** 46 Node checks and 41 Python service/document checks. Five Chrome suites were run for the current discovery/read-listen update; actual local VoiceTut generation and cached replay were also verified. The build verifies bundled media hashes and regenerates the offline manifest. The full book/VoiceTut browser suite remains available separately.

The document browser suite uses real digital and image-only PDF uploads. It checks deduplication, extraction/OCR, correction drafts/review-state recovery, saved versions, stale-edit protection, linked highlights/notes, search/outline, exports, unchanged original hashes, offline PDF/text reopening, an actual Arabic historical page and mobile width. Test uploads are removed afterward. Backend checks cover encrypted/invalid PDFs, interrupted jobs, Arabic search normalization, ranges and consistent library backups.

All **38 Al-Ajurrumiyyah pages** completed OCR in this workspace. **That is extraction coverage, not transcription accuracy.** Spot checks found substantial recognition errors in this historical Arabic printing. Clean English scan recognition is much stronger. Confidence values are internal engine scores, not audited accuracy percentages. There is no human-reviewed full-book transcript or character-error-rate benchmark yet. Historical text must be corrected before reliable study/narration.

VoiceTut continues to produce real local audio with playback/download and offline replay. Setup and previously measured inference timings are in VOICE_INTEGRATION.md. This does not certify every voice or classical pronunciation.

## Current problems, ranked

1. **Arabic text quality is the main product risk.** Benchmark stronger Arabic OCR on transcribed historical pages, including diacritics and margins. Publish one human-reviewed edition before promising dependable Arabic study text. Tested preprocessing/line segmentation did not establish a reliable general repair for this scan.
2. **Public hosting is not implemented.** Local accounts and document ownership are implemented; private cloud storage and public deployment are not. Native PDF parsing runs in the service process. OCR is timeout-limited but public uploads need stronger isolation/resource budgets. The queue is in-process and manually resumable after restart, not a durable distributed queue.
3. **Study data has two homes.** PDFs/text/revisions live in account directories; study data saves to the browser and local account service. Export both backup types. Conflicts are detected and require choosing a copy; note edits do not merge. Browser cleanup can erase unsynchronized data and offline media. Internet account hosting is not implemented.
4. **Accessibility and long audio need work.** Raw OCR is not a trustworthy accessible transcript. Original PDF rendering is canvas based. Narration is not synchronized to words/pages and has no full-book queue. Screen readers and physical phones need manual validation.
5. **Learning content is small.** Quizzes cover six excerpts. No complete-book question bank, translations, grounded assistant or editorial publication process is running. Do not create study questions directly from unreviewed OCR.
6. **Release engineering is early.** The project root has no Git repository or CI. Nested Sites output is static. Source packages omit local runtimes/models and require documented installation elsewhere. Capacitor has no tested signed native release.

## Build next

1. Establish an Arabic OCR benchmark and one reviewed transcript mapped to original pages. Review pronunciation and reading order.
2. Extend local authenticated ownership with private object storage, PostgreSQL, isolated durable extraction workers, quotas and monitored backup/restore for public hosting. Keep GPU speech separate from CPU extraction.
3. Add automatic merging for account study conflicts and guided complete restoration and persist unfinished quizzes across reloads.
4. Add narration chunking/queue/resume, accessible text controls, and searchable/annotated PDF export.
5. Author one reviewed full-book study path and test it with readers on actual phones/screen readers before expanding the catalogue.

Comparison, storage design and setup: [PDF_WORKFLOW.md](PDF_WORKFLOW.md). Usage: [README.md](README.md). Milestones: [PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md).
