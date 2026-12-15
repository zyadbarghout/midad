# Codebase and release readiness review

Reviewed **8 December 2026** against the local workspace, including the Python service and the hosted Worker API. `www/` remains the shared web source. The fixes below were reproduced with regression checks before changing the implementation.

Follow-up **9 December 2026**: the [ten-book study prototype](prototype/README.md) adds pinned digital study PDFs, extraction checks, account-local import and quizzes bounded to explicitly studied pages. Its measured text fidelity, mixed live-model results and remaining editorial/licensing gates are documented separately; the review below records the earlier cleanup.

## Current fixes

| Finding | Result |
| --- | --- |
| Importing a different PDF under an existing fixed identifier overwrote and then deleted its original file when the database insert failed. | Conflicting identifiers now return 409 before touching the PDF; saved text and the original remain intact. |
| A study-service outage after a successful session check could restore a different cached account. | Startup retains the identity confirmed by the session endpoint. |
| Delayed account reads or sync errors could write into the next account's local copy or conflict status. | Account requests discard results after a scope change; sync errors cannot change the next account's status. |
| Offline downloads could continue writing after an account switch. | Download, text-snapshot and removal operations check account ownership across asynchronous work. |
| A failed cache refresh could replace fresh online page text with an older offline snapshot. | Cache quota failures preserve the fresh network response. |
| Deleting an earlier/current card skipped review items or exposed the next card's answer. | The saved session position is adjusted, and a newly current card starts unrevealed. |
| Malformed hosted request bodies, revisions, chapter lists and word boxes caused server errors or accepted invalid values. | Invalid inputs return 400 before changing saved work. |
| A disappearing child process could interrupt browser-test teardown and leave temporary log files locked. | Teardown handles each child separately, waits for shutdown and kills remaining owned processes. |

## Current cleanup

- Removed 186 unused scaffold files: the unused `sites/midad-hosted-starter/` copy, hosted UI components, hooks, examples, styling and their unused configuration/helpers.
- Removed 22 direct dependencies. The hosted lockfile contains 688 packages instead of 894; retained packages keep their versions.
- Removed dead frontend imports, duplicate unused cache constants and the unused `bookResources` helper.
- Replaced the helper-only offline test with an actual save/snapshot/removal check. Removed one shallow default-value test.
- Folded `hosted_offline_browser.py` into `hosted_website_browser.py`. It now uses the PDF created by the same test and its configured preview URL, instead of requiring a previous run on a hardcoded port.

The source/config/test snapshot is [before.zip](../midad-review-backup-2026-12-08/before.zip). Removed scaffold files and a cleanup manifest are alongside it, outside this project. Private libraries, account databases, models, environments, runtime assets, licenses and useful regression/research checks were retained.

## Current validation

| Check | Result |
| --- | --- |
| JavaScript suite | 71 passed |
| Python service suite | 75 passed |
| Offline-shell build and hosted asset copy | Passed; bundled asset integrity verified |
| Hosted production build after dependency cleanup | Passed |
| Local workflow browser suite | Passed: mixed PDF extraction, annotations, cards, review scheduling, saved sessions and discovery |
| Local reliability browser suite | Passed: 42 route/viewport combinations, blocked storage, service outages, authorization and clean teardown |
| Built hosted browser suite with disposable D1/R2 state | Passed: upload/rendering, real browser OCR, word selection/highlighting, reviewed corrections, two-browser sync, ZIP integrity, complete restore and offline PDF/text/highlight reopening |

The hosted checks used a fresh temporary local database and file store. No deployment was performed. Live GPU/cloud inference, OCR accuracy benchmarks, physical phones, native builds and a fresh-machine Python installation were not checked. Root source still has no Git repository; the hosted folder has its own repository. Earlier inference/accuracy measurements below remain historical evidence, not fresh validation.

## Historical review: 26 October 2026

Snapshot before the subsequent [PDF/listening/hosting update](PDF_ONLINE_UPDATE.md). A portable authenticated Docker pilot is now prepared; public deployment and physical-device verification remain outstanding. The measurements below describe the earlier review.

Reviewed 26 October 2026. **Midad works as a local reading/study website. A public multi-user website and native mobile releases still need infrastructure and device validation.**

This review inspected current source, ran tests, exercised desktop and phone-sized Chrome, and tried live local inference. No site was published, paid provider called, or private library/account data deleted. Phone-sized browser tests are not physical Android/iOS tests.

## Fixes and enhancements completed

| Finding | Change |
| --- | --- |
| A malformed HTTP Host header could stop the web server. | Host validation now rejects malformed/untrusted values with 421. Tests confirm the next normal request works. |
| Speech went directly to port 8000 and failed CORS on custom app ports. | Default speech now uses `/api/speech` on the app origin and the configured service port. Explicit custom endpoints and existing default-server audio cache keys are preserved. |
| A stalled document service could leave proxy requests waiting indefinitely. | Idle upstream requests are bounded, failures produce a clear 503, and interrupted upstream responses are handled. |
| Saved-text search and book quizzes failed when the web server returned 503 for an unavailable document service. | Both now use account-local downloaded text on service errors. Sign-in/account errors still require authentication/reconciliation and do not trigger fallback. |
| Completely blocked browser storage caused startup to throw before rendering. | The reader now renders with its storage recovery warning. Worker account messages also tolerate inaccessible storage. |
| The install manifest provided only an SVG icon. | Added 192/512 PNGs and an Apple touch icon exported from the existing SVG. Added a reproducible export script and a deployment-relative manifest ID. This improves installation compatibility; store distribution remains separate. |
| Speech health text implied inference readiness from installed dependencies. | It now distinguishes a reachable service from model loading/generation. |

Main changes: [server/proxy](tools/serve.mjs), [speech](www/speech.js), [search](www/fulltext-search.js), [quiz builder](www/quiz-builder.js), [account startup](www/accounts.js), [worker scope](www/account-scope.js), [manifest](www/manifest.webmanifest). The local web server was restarted so the proxy changes apply at http://localhost:4173/.

## Cleanup

Removed **14 obsolete scripts, 67,199 bytes**, from `.tools/`:

`add_voice_modes.py`, `integrate_reader.py`, `update_app.py`, `upgrade-ui.py`, `write_docs.py`, `write_voice_docs.py`, `finalize_voice_docs.py`, `download_python_deps.py`, `download_remaining_deps.py`, `download_torch.py`, `download_voice_model.py`, `fetch_voice_small.py`, `fetch_voice_source.py`, and `check_gradio_voice.py`.

These were one-time source rewrites, early dependency bootstraps, or an isolated Gradio probe. Maintained setup/startup code lives in `tools/`; the runtime does not import the deleted scripts. Re-running the rewrite scripts could overwrite newer source with older behavior.

Automatic approval review blocked filesystem deletion commands, with no explanation beyond “blocked by policy.” The following **781,587,155 bytes (745.4 MiB)** therefore remain:

| Retained cleanup candidate | Size | Reason |
| --- | ---: | --- |
| `.venv-ocr/` | 477.3 MiB | Unused research environment; maintained runtime/benchmark launchers use `.venv-voice/`. No process using this environment was found. |
| `.tools/voice-wheels/` | 185.5 MiB | Downloaded installation wheels; active installed packages are retained. |
| `.tools/voice-client/` | 42.0 MiB | Dependency tree for the retired Gradio probe; the hosted runtime uses HTTP directly. |
| `.tools/7zip/` | 5.6 MiB | Old extracted helper; maintained setup uses `7zip-current`. |
| `.tools/pdfjs.tgz`, `tesseract-installer.exe`, `7z-setup.exe` | 35.0 MiB | Installation archives; extracted PDF.js/Tesseract runtimes remain. |

Exact paths, sizes, reasons and removal status: [cleanup manifest](artifacts/codebase-review-cleanup.json). A source/configuration/docs snapshot from before editing is `.tools/before-codebase-review-2026-10-26.zip`.

Keep `www/`, `voice_service/`, maintained `tools/`, tests, licenses/provenance, `.midad-data/`, the active environment, portable runtimes and active model weights. All top-level web scripts/styles participate in the app/import graph or worker/build; no frontend file was removed speculatively. Research evidence remains useful when choosing supported OCR engines.

`sites/midad-beta/dist/` is generated hosting output and was refreshed from `www/`; nested Git/hosting metadata was preserved. The root source directory still has **no Git repository**, although the hosting folder has one. Historical reports remain for provenance and can describe superseded behavior.

Most disk space is runtime data: approximately **15.8 GiB of model weights** and **7.4 GiB in the active Python environment**. Source-file deletion will not materially reduce that. Retiring experimental model weights should follow a decision about supported engines. [Initial inventory](artifacts/codebase-review-inventory.json).

## Working in the tested environment

| Area | Verified behavior and boundary |
| --- | --- |
| PDF library/reader | Real digital/scanned uploads, deduplication, immutable originals, page/spread navigation, zoom, bookmarks, resume and invalid-route handling passed. |
| Annotations/corrections | Word/area/text highlights, linked notes, removal/undo, drafts, version history, reviewed-text protection and stale-edit rejection passed. |
| Local accounts | Two-account document/notes isolation, sign-out protection, offline notes, service sync and cross-tab account switching passed. Accounts belong to this computer's service. |
| Study/search | Editorial and quotation quizzes, source links, scoring, retry, due scheduling, saved sessions, Arabic-normalized search and downloaded-text fallback passed. Generated drafts still need review. |
| Offline use | Downloaded PDF/text/audio reopening, range seeking, quiz continuation and selective download removal passed. Content must be downloaded first; browser storage can be evicted. |
| Discovery | Actual ACO/Open Library search, pagination, metadata, import and federated search passed. External provider availability can change. |
| Layout/keyboard | 42 route/viewport combinations at 1440/390/320 pixels showed no horizontal overflow. Reader history/scroll, reduced motion, typing-safe shortcuts and keyboard skip link passed. |
| Speech | A fresh local generation completed in **106.81 seconds**, producing a **301,484-byte WAV**. Playback, download and offline replay passed. This short test is not a latency or Arabic pronunciation guarantee. [Measurement](artifacts/codebase-review-speech.json). |

**54 JavaScript tests, 67 Python tests, and 11 Chrome suites passed.** Browser suites: `browser_smoke`, `reader_experience_browser`, `hoopla_features_browser`, `catalog_readlisten_browser`, `quiz_search_browser`, `annotations_ai_browser`, `workflows_browser`, `documents_browser`, `account_library_browser`, `reliability_browser`, and `book_voice_browser`.

The build verifies bundled-media hashes and regenerates the offline manifest. New outage/authorization checks use response fixtures; existing offline suites also disable the browser network. [Route/outage/storage results](artifacts/codebase-review-reliability.json).

Chrome's manifest and installability probes returned no errors in a disposable persistent browser profile. The running site's speech proxy returned 200. This checks installation metadata, not an actual phone installation. [Installation check](artifacts/codebase-review-install.json).

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/reliability_browser.py
.\.venv-voice\Scripts\python.exe tests/run_browser_regressions.py
.\.venv-voice\Scripts\python.exe tests/annotations_ai_browser.py
.\.venv-voice\Scripts\python.exe tests/workflows_browser.py
.\.venv-voice\Scripts\python.exe tests/account_library_browser.py
.\.venv-voice\Scripts\python.exe tests/quiz_search_browser.py
.\.venv-voice\Scripts\python.exe tests/book_voice_browser.py --backend local --fresh
.\.tools\node.exe tools/build-beta.mjs --package
```

Browser checks require Chrome/Playwright. Collection/account checks also use public fixtures already prepared in this workspace; the suite is not yet a self-contained clean-machine CI setup.

## Unreliable, incomplete or unvalidated

1. **Live AI remains unresolved.** Two fresh standalone Gemma answer attempts returned 503 after **180.28 s** and **180.27 s**, without an answer. Ollama listed the installed model, but that did not establish generation health. Logs showed a 147-second first model load. The existing document service held OCR models on the same 6 GiB GPU while the verification script used another process. The model memory lock coordinates within one process, not across independent processes. This proves a failed live check under contention; it does not prove the single-service answer route always fails. Repeat through the shared service ownership path, measure cold/warm loads and competing jobs, and improve time budgets/timeout messages. Retrieval/citation/draft contracts pass with fixtures. [Latest live failure](artifacts/study-ai-live.json).
2. **Historical Arabic OCR is not a dependable transcript.** Earlier held-out fast-EasyOCR measurements were about 33% character error and 95% word error on the historical crop; these were not re-benchmarked here. Extraction completion/confidence does not certify accuracy. Publish reviewed, page-mapped text before promising reliable historical-Arabic study or narration.
3. **Public hosting is absent.** The web server accepts loopback hosts and proxies to local Python. Static hosting provides the shell/assets, not accounts/uploads/OCR/search/AI. A phone's `localhost` refers to the phone. There is no deployed public API/private storage or tested public operating model.
4. **Account lifecycle/recovery is incomplete.** There is no password recovery, account deletion UI/API, scheduled backup/restore service, automatic conflict merge, or demonstrated internet cross-device sync. Library ZIP and study JSON are separate backups; library restore remains manual. Local conflict detection works.
5. **Native apps do not exist yet.** Capacitor configuration/dependencies are declared, but there are no `android/` or `ios/` projects, signed builds or device results. Relative `/api/...` calls need deliberate native API/auth configuration. Current platform scripts call sync/open before projects have been created.
6. **Release reproducibility needs work.** Root Git history, CI, JavaScript lockfile, a complete pinned Python environment, and clean-machine installation verification are missing. This PC has portable Node but no npm/npx on PATH or detected Android tooling. Packaging should also mirror a clean staging directory so future deleted source files cannot remain in generated output.
7. **Accessibility/media quality need human validation.** Keyboard and viewport checks passed; screen readers, iOS Safari, actual phones, long books, storage eviction, pronunciation and sustained inference workloads are unvalidated. Long narration queue/resume and recorded-audio/page alignment remain incomplete. Visual inspection also found that phone notes/narration sit far below the PDF after lengthy extraction controls. Keep the selected study tools closer to the page and collapse advanced extraction controls to reduce scrolling.

## What to build next

| Order | Work | Ready when |
| --- | --- | --- |
| 1. Reproducible baseline | Root Git, dependency locks, clean-machine CI, selected supported OCR/speech engines, current documentation. | A fresh checkout installs/builds/runs without copying this computer's data or environments. |
| 2. Internet website | HTTPS frontend/API, authentication, private document storage, persistent database, bounded durable workers, quotas, monitoring, recovery/deletion and automated backups. | Two users on separate devices can upload/read/annotate/sync/sign out/restore without accessing each other's data. Worker restarts preserve work. |
| 3. Trusted study content | One reviewed page-mapped Arabic book and checked questions; representative OCR/pronunciation benchmarks. Keep AI optional until quality/latency evaluation passes. | Each quotation/question traces to a checked source and agreed quality/latency targets are met. |
| 4. Phone web pilot | PWA testing on physical Android Chrome/iOS Safari, including downloads, logout, storage pressure and accessibility. | The core study journey works on real phones with clear network/storage failure behavior. |
| 5. Native apps | Install dependencies, create projects, configure API/auth/secure device storage, add file/share/download and lifecycle behavior, then sign test builds. | Android/iOS builds pass device tests for import, offline reading, account isolation, resume and upgrades. |

Capacitor requires creating platform projects with `npx cap add android` / `npx cap add ios` before syncing. Capacitor 8 requires Node 22+, Android Studio 2025.2.1+, and macOS/Xcode 26+ for local iOS builds. See [official installation](https://capacitorjs.com/docs/getting-started) and [environment requirements](https://capacitorjs.com/docs/getting-started/environment-setup). PNG install icons follow [web app manifest guidance](https://web.dev/learn/pwa/web-app-manifest).

The next useful milestone is **a reliable hosted reading/account/sync flow, validated on two real phones, using one reviewed book**.
