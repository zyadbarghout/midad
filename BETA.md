# Midad reader prototype · 0.7.0

Reviewed 22 October 2026. Usage: [README.md](README.md). Evaluation: [PROJECT_STATUS.md](PROJECT_STATUS.md). PDF research/setup: [PDF_WORKFLOW.md](PDF_WORKFLOW.md).

## Run

Double-click `Start-Midad.cmd` in this Windows workspace. Open http://localhost:4173/#library. The installed document/OCR and VoiceTut API runs on loopback port 8000. Elsewhere, install Node 22.13+, Python 3.12 and documented document/OCR dependencies; local VoiceTut needs additional model setup.

The plain JavaScript web app needs no npm packages. Keep the same browser origin for notes. `www/` is the source of truth. The static Sites package does not include a running document/speech API and has not been deployed by this update.

The reader now preserves scroll, zoom, drafts and audio across turns. It has curved-sheet turns, proper spreads, fit-to-page, F/Escape focus mode, Notes/Listen tabs and compact mobile controls. See [UX_REVIEW.md](UX_REVIEW.md).

## Try it

1. Upload/drop a PDF, choose Arabic/English, and open it while extraction runs. Exact duplicates are detected.
2. Turn/jump/zoom original pages, highlight areas and save linked notes. Select readable words below the scan to highlight/annotate them.
3. Correct text against the original, mark reviewed and save. Drafts survive navigation/reload. Saved text has history and stale-edit checks; reviewed text is protected from OCR replacement.
4. Search extracted text, use embedded contents or bookmarks, and send selected/page text to VoiceTut. Generate explicitly and download/save clips.
5. Export text/Markdown notes. Download the library ZIP and the Settings study JSON. Save the book offline after extraction/corrections finish, then disconnect and reload.

Both bundled books support extraction. All 38 Al-Ajurrumiyyah pages have been processed here, but historical Arabic OCR makes substantial errors and needs correction. Completion is not verification. The twelve questions cover six separately sourced excerpts only.

## Persistence and limits

Originals/text/history live in `.midad-data/`; notes/highlights/progress live in browser localStorage. Browser cleanup can erase study data/downloads. Keep both backup types. Restore library ZIP manually into a new data folder; restore study JSON through Settings. Notes have no multi-device sync/merge.

Limits: unlocked PDFs, 100 MB/1,000 pages, Arabic/English OCR with uncertain historical/handwriting/layout accuracy. Word selection is in the text view. There is no searchable/annotated PDF export, full-book question bank, translation, account service or released native app. VoiceTut limits/pronunciation caveats remain in VOICE_INTEGRATION.md.

This private local service needs authentication, ownership rules, private hosting and isolated durable jobs before public deployment. Origin checks are not authentication.

## Verification

37 Node checks, 16 Python checks and five real-browser suites pass, including real uploads/OCR, revisions/conflicts, original hashes/ranges, linked annotations, offline PDF/text/audio, real VoiceTut, backups, quizzes and phone-width layouts. See README for commands. Physical phones/native releases/public hosting remain untested.

The source ZIP excludes runtimes/models and personal library/browser data. Media provenance is in ASSET_SOURCES.md.
