# Midad delivery roadmap

Updated 22 October 2026 for **0.7.0**. Evaluation: [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Delivered

- Compared local Arabic OCR candidates on the actual scan; integrated Qari and faster PaddleOCR, protected correction history, added bounded generation and resumable engine upgrades. See OCR_REVIEW.md.

- Persistent reader navigation, curved-paper turns, proper spreads, preserved zoom/scroll/audio, focus mode, calmer study controls and mobile/keyboard refinements. See UX_REVIEW.md.

- Full reader with two historical PDFs, page turns, highlights/notes, bookmarks, recordings and real VoiceTut.
- Private PDF uploads, thumbnails, title editing/search, deduplication, embedded extraction or Arabic/English OCR, progress, pause/resume and retry.
- Selectable text, correction drafts, reviewed status, saved versions and conflicting-edit protection.
- Book-wide text search, embedded contents, text/notebook exports, original downloads, library ZIP and browser-study backups.
- Offline PDF/text/audio, responsive layouts, launch/setup tools and repeatable verification.
- Six excerpts and twelve editorial questions; uploaded pages do not generate question banks.

## Next: reliable Arabic text

Expand the small transcribed evaluation sample and improve Arabic OCR on historical print, margins and damaged pages. Review one complete edition and map sections to scan pages. Keep raw output visibly unverified; review pronunciation and accessible text controls.

Done when a reader can study a complete section from reviewed text, check its original, listen, annotate and return offline with dependable text and editorial provenance.

## Next: durable private hosting

Implement authenticated ownership, private object storage, PostgreSQL, isolated OCR workers with a durable queue, quotas and monitored backup/restore. Add root source control, CI and staging releases. Local origin checks are not authentication.

Done when users cannot access each other's PDFs, jobs survive restarts, restoration is exercised, and deletion/export covers originals and derived data.

## Next: multiple devices and longer audio

Unify and sync study data, handle note conflicts, guide complete backup restoration and persist unfinished quizzes. Add narration chunking/queue/resume and alignment where editorially justified. Validate keyboard/screen-reader workflows and actual Android/iOS devices.

## Then: reviewed content expansion

Author full-book questions against reviewed text. Add reviewed translations and rights-cleared editions. Consider searchable/annotated PDF exports and richer organization. Add a citation-grounded assistant after the corpus and review process are dependable.

These are priorities, not claims of running infrastructure.
