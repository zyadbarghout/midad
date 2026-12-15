# PDF workflow and service research

Reviewed 22 October 2026 for Midad 0.5.0. The later [local account update](CORE_COLLECTION.md) adds isolated libraries and account study synchronization. This remains a local implementation and has not been published as a public service.

## What comparable products informed

| Product and primary source | Document handling / reader behavior | Applied to Midad |
| --- | --- | --- |
| [Readwise Reader: PDFs](https://docs.readwise.io/reader/docs/faqs/pdfs) | Original PDF and enhanced text modes; editable metadata; annotations/notebook; annotated PDF downloads. Text-view highlights and PDF-view highlights are distinct. | Preserve the PDF, add readable text and a correction editor, separate area/text highlights, title editing, linked notes and Markdown export. Embedding annotations into a PDF remains future work. |
| [Zotero: PDF reader](https://www.zotero.org/support/pdf_reader) | Annotations are stored separately from the PDF; linked notes return to the original location. | Immutable originals, separate page text and annotations, page links, bookmarks and correction history. |
| [Zotero: syncing](https://www.zotero.org/support/sync) | Library metadata sync is separate from attachment-file sync; attachments can use Zotero Storage or WebDAV. | Separate file storage from metadata. Midad currently stores these locally; accounts and network sync are not implemented. |
| [Adobe: paper to PDF](https://experienceleague.adobe.com/en/docs/document-cloud-learn/acrobat-learning/get-started/create/scan-and-ocr) | OCR makes scanned pages searchable/editable; web workflow accepts file uploads. | Automatically choose embedded text or OCR per page, then support search, corrections and review status. Midad exports text alongside the untouched PDF; it does not yet write a searchable PDF. |

These sources document product behavior and supported storage options. They do not establish Readwise/Adobe's internal object-storage providers, so this implementation does not make claims about those providers or copy their infrastructure.

## Implemented workflow

1. Library: choose/drop one or more PDFs and select Arabic, English, or both. Limits: 100 MB and 1,000 pages per file. Password-protected/damaged files receive an explicit error. SHA-256 detects exact duplicate files, even when renamed.
2. The service retains the original file under a generated document ID. Metadata, page text, extraction provenance and saved correction versions go into SQLite, outside the static web root.
3. Bounded background workers extract each page's embedded text. Pages with fewer than five non-whitespace characters are rendered for local vision OCR (Arabic/mixed) or Tesseract (English). Mixed digital/scanned PDFs use the same page-by-page path.
4. Progress is visible while reading. Pause stops after the current OCR page; resume skips completed pages. Interrupted jobs become resumable after a service restart. Failures remain visible and retryable. Explicit page OCR can replace an unusable existing text layer on an unreviewed page.
5. Read selectable text below the original page, highlight words, attach notes, copy text into VoiceTut, search the extracted book and use its embedded table of contents when available.
6. Correct page text manually, optionally mark it reviewed, inspect previous saved versions, or restore the original extraction as a new draft. Revision checks reject stale edits. Reviewed corrections are protected from OCR replacement. Text highlights retain their original quotation if corrections change their offsets; they are not silently moved to different words.
7. Export TXT/JSON page text, Markdown notes/highlights, and the original PDF. Download a PDF library ZIP containing a consistent SQLite snapshot and its originals. Browser study data has a separate validated JSON export/restore in Settings.
8. Save book offline after extraction to cache the original plus page text and metadata. API text uses the network when available and falls back to explicitly saved text offline. Save again after extraction/corrections to capture the latest data. An initial PDF-only download made before extraction does not contain future page text.

## Storage and restoration

Default private data directory: `.midad-data/` (ignored by source control and excluded from the source prototype ZIP). Override with `MIDAD_DATA_DIR`. It contains `library.sqlite3`, its SQLite WAL files while running, immutable `originals/*.pdf`, and generated thumbnails. Keep this directory off public static hosting.

The **PDF library backup** contains original files, metadata, page text and correction history. To restore it: stop the document service, extract into a **new** folder, set `MIDAD_DATA_DIR` to that folder, and restart. Keep the old directory until the restored library has been checked. Restore browser notes/highlights/progress through Settings using the separate study JSON. The prototype has no automatic scheduled backups or cloud synchronization.

The browser caches catalogue metadata to reopen explicitly downloaded uploads offline. Clearing browser data removes notes, highlights, progress, drafts and offline downloads; server originals/corrections remain in the private directory. Deleting an uploaded document removes its server PDF/text and its cached PDF/text in the current browser. Browser notes remain available for export; there is no cross-device cache revocation.

## Installation

Already installed and tested in this workspace. On another Windows computer, use Python 3.12 and run `tools/setup-documents.ps1` through the same trusted local script workflow as the launchers. This installs the Python service plus a project-local OCR runtime without administrator access. Alternatively:

```powershell
py -3.12 -m venv .venv-voice
.\.venv-voice\Scripts\python.exe -m pip install -r voice_service/requirements.txt
.\.venv-voice\Scripts\python.exe tools/setup_documents.py
.\.venv-voice\Scripts\python.exe -m uvicorn voice_service.app:app --host 127.0.0.1 --port 8000
```

Start the Node server on port 4173 as described in README. `/api/*` is proxied to loopback port 8000. `MIDAD_SERVICE_PORT` can change the proxy target. Local VoiceTut has a separate model installation described in VOICE_INTEGRATION.md; Fast Tesseract OCR does not require VoiceTut or a GPU. For the new Arabic vision engine, install the local PyTorch environment and run `tools/setup-ocr.ps1` (about 2.6 GB additional weights). See [OCR_REVIEW.md](OCR_REVIEW.md).

On Linux, install the same Python requirements plus your distribution's `tesseract-ocr`, `tesseract-ocr-ara` and `tesseract-ocr-eng` packages. Set `MIDAD_TESSERACT` if the executable is not on PATH. The Windows setup and runtime are tested; Linux installation has not been validated here.

Dependencies: pypdfium2 5.14.0/PDFium for rendering/text, pypdf 6.21.2 for metadata/outline/encryption checks, Pillow for images, Tesseract 5.5.3 with `tessdata_best` Arabic/English. The setup verifies the downloaded Tesseract package and language files with SHA-256. Sources: [PDFium wrapper API/threading rules](https://pypdfium2.readthedocs.io/en/stable/python_api.html), [Windows Tesseract distribution](https://github.com/UB-Mannheim/tesseract/wiki), [language data](https://tesseract-ocr.github.io/tessdoc/Data-Files-in-different-versions.html). Existing runtime licenses are retained in their distributions.

## OCR update

The current default is local Qari for Arabic scans, with faster PaddleOCR and explicit Tesseract choices. [OCR_REVIEW.md](OCR_REVIEW.md) contains the real comparison, pinned model revisions and GPU setup. New OCR has substantially fewer character errors on the checked passage; word errors still require proofreading. The earlier Tesseract-only coverage described below is a baseline, not a quality certification.

## Measured boundaries

- Both a real digital PDF and a generated image-only PDF passed automatic extraction, search, editing and original-file integrity checks. The clean English scan exceeded 80% internal recognition confidence in the automated test. Confidence is an engine score, not a measured accuracy percentage.
- All **38 Al-Ajurrumiyyah pages** completed OCR without pipeline errors. This does **not** make their transcription reliable: the historical Arabic print, diacritics, rules and marginal layout cause substantial recognition errors. Tested preprocessing/line segmentation did not establish a reliable general correction. Raw output is deliberately not presented as verified text.
- Text correction is fully usable now. Better Arabic evaluation/domain adaptation and an edition-specific human-reviewed transcript are the highest content priorities. No OCR engine can guarantee accurate recovery from every damaged scan or handwriting.
- Local VoiceTut generation still works. It receives selected/copied text, not PDF images. The UI requires explicit generation; there is no automatic narration of every page or synchronized spoken-word highlighting. Per-request limits remain 4,000 characters local / 3,000 hosted.
- Word selection occurs in the readable text view. Original-page annotation remains region-based. Searchable-PDF export, on-scan word boxes, tables/formulas reconstruction and automatic reading-order repair are not implemented.

## Hosting beyond the prototype

The Node and Python services currently bind to loopback. The static `sites/midad-beta/dist` package alone cannot accept uploads or run OCR/VoiceTut. Public hosting needs authenticated document ownership, HTTPS, private object storage, signed/range-capable file delivery, a transactional metadata database, isolated durable extraction workers, per-user quotas, malware/file validation, rate limits, backup/restore monitoring and deletion policies. Local CORS/origin checks are not authentication.

Recommended next architecture: private object storage for immutable originals/derivatives, PostgreSQL for ownership/page text/revisions and a durable queue for OCR jobs. Keep GPU VoiceTut workers separate so speech demand does not block imports. This is a recommendation based on Midad's actual storage/workload boundaries, not a claim about another app's private implementation.
