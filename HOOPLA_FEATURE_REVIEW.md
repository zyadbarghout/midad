# Hoopla features adapted for Midad

Reviewed and implemented on 22 October 2026.

Midad now has personal book shelves, recent-reading cards, combined library filters and sorting, per-title offline management, and richer recorded-audio controls. These are independent implementations built on Midad's existing reader and storage systems.

## Investigation

The supplied [Google Play listing](https://play.google.com/store/apps/details?id=com.hoopladigital.android&hl=en) could not be retrieved through the research browser. These public sources supplied the feature evidence:

- [Hoopla feature guide](https://theloop.hoopladigital.com/support/articles/apps-and-devices/features-on-hoopla/): offline downloads, reading appearance, sleep timer and playback speed.
- [Hoopla audiobook guide](https://theloop.hoopladigital.com/articles/audiobooks/top-features-and-benefits-of-hoopla-audiobooks/): saved position, timestamp bookmarks, speed, timers, downloads and car integrations.
- [Hoopla discovery guide](https://theloop.hoopladigital.com/support/articles/basics/how-to-find-content-in-your-online-library-hoopla/): title/author search, format/genre filters, sorting, curated collections and recommendations.
- [Scenic Regional Library Android guide, July 2025](https://scenicregional.org/wp-content/uploads/HooplaMobileAppHelpGuide_-July2025.pdf): My Hoopla, favorites, history, title details and reading/listening workflows. Indexed text was accessible; screenshot retrieval timed out.
- [Hoopla website](https://www.hoopladigital.com/) and [publisher's App Store listing](https://apps.apple.com/us/app/hoopla-your-library-anywhere/id580643740): media formats, sync, offline support and Kids Mode. iOS-only details are not assumed to describe Android behavior.

This was a public-documentation review, not an authenticated Android session or an audit of Hoopla internals. No APK, private API, account, media, code or artwork was extracted. Reverse engineering and the suggested `morluto/rea` repository were unnecessary: the suitable patterns were sufficiently documented and Midad already had the underlying reader/player.

## Feature decisions

| Hoopla pattern | Midad adaptation / decision |
| --- | --- |
| Favorites / personal library | Added Save for later on home, library and reader; saved-books shelf. Page bookmarks remain separate annotations. |
| Resume / recent history | Added recent-reading cards on Overview and Library with exact page links and a position bar; retained existing resume behavior. |
| Format / genre discovery | Added With audio shelf, topic selector, Arabic diacritic tolerant multiword search, result counts and sorting by recent opening, title, author or length; retained upload/extraction filters. |
| Explicit offline availability | Added Downloaded PDF shelf, separate PDF/audio indicators and save/remove controls. Upload downloads include covers and available text snapshots. |
| Audiobook bookmarks | Added named timestamp bookmarks across recordings, jump and removal, included in study backups. |
| Sleep timer | Added 5/10/15/30/60-minute and end-of-recording modes. Expiry pauses and saves position; end-of-recording overrides automatic next. |
| Speed / navigation | Added persistent 0.75–2× speed, back 15 / forward 30 seconds and optional automatic next recording. |
| Reading appearance / annotations | Existing dark theme, readable-text sizes, zoom, focus, page/text highlights and linked notes retained. |
| Cloud synchronization | Valuable future work; requires accounts, authenticated storage and conflict resolution. Existing local backups now include new shelves/bookmarks/preferences. |
| Reflowable eBooks / fonts | Existing extracted-text view helps on phones. EPUB import and a dedicated reflowable reader remain separate work; a font setting cannot reflow an original scan. |
| Recommendations / curated collections | Deferred until there is enough curated content and subject metadata; no invented popularity or recommendations. |
| Synchronized read-along | Deferred: the bundled recording follows a different edition. No automatic scan/audio alignment is claimed. |
| Lending / holds / returns / BingePass | Outside the local study workflow; requires a licensed catalogue and a different backend. |
| Movies / TV / music / comics / Kids Mode | Outside the current scholarly study scope. Original scan zoom/focus remains the relevant reading experience. |
| Car / TV integration | Deferred platform work. Browser/Capacitor controls do not establish Android Auto, CarPlay or TV support. |

## Try it

1. Open `http://localhost:4173/#library`. Save a book for later, select that shelf, combine a topic and search, and change sorting.
2. Open a book at any page. Return to Overview or Library to use its recent-reading card. Its bar shows book location, not studied-page completion.
3. Save a PDF or audio offline in Library. Downloaded lists saved PDFs. Remove either cached copy independently; notes, favorites, bookmarks and progress remain.
4. In Al-Ajurrumiyyah, open Listen. Under Arabic audiobook, skip, adjust speed, expand Audio bookmarks and save a named moment. Jump back even after selecting another recording.
5. Set a sleep timer or enable automatic next. PDF page turns preserve the player and active timer.
6. Export/restore study data in Settings. Favorites, audio bookmarks, speed and automatic-next preference round trip with existing notes and progress.

The timer applies to the recorded audiobook; VoiceTut remains a separate player. It uses elapsed wall time, including time paused, and resets on reader exit/reload. It survives page turns in the same book. Browser/OS suspension may delay execution until the page runs again; native background playback is not established.

Downloaded indicates a complete cached PDF, not a complete or reviewed transcription. Text snapshots reflect what was available during saving. PDF and audio availability are separate. Removal affects cached copies, not the document service's original. Browser cleanup can remove downloads; study JSON and PDF library ZIP backups remain separate.

## Implementation and validation

New modules: `www/library.js`, `www/offline.js`, `www/audio-tools.js`, `www/library.css`. Integration: `app.js`, `editions.js`, `documents.js`, `pdf-reader.js`, `state.js`, `index.html`. New optional schema-3 fields preserve old-backup migration; invalid restored data is rejected. Offline manifest and local site package regenerated; nothing published.

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -u tests/hoopla_features_browser.py
.\.venv-voice\Scripts\python.exe -u tests/browser_smoke.py
.\.venv-voice\Scripts\python.exe -u tests/reader_experience_browser.py
.\.tools\node.exe tools/build-beta.mjs --package
```

All 37 Node checks and three Chrome suites passed. New checks cover old/new backups, malformed restored data, search/sort/shelves, storage failures and selective cache removal. The new browser suite verifies persistence, bookmarks, cross-recording jumps, timers, automatic next, real offline PDF/audio playback, removal retaining study data, actual backup export/restore and 390/320px layouts. Existing suites verify reader rendering/navigation, drafts, quizzes, storage failures, byte ranges and generated/recorded player preservation. No physical-device/native validation was performed.

Screenshots use isolated test data: `artifacts/hoopla-library-desktop.png`, `artifacts/hoopla-library-mobile.png`, `artifacts/hoopla-listen-mobile.png`.
