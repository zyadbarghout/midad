# PDF selection, page listening and internet preparation

Updated 26 October 2026.

## Direct PDF marking

Digital PDFs use their native PDF.js text layer. For scans, OCR word/fragment coordinates are now retained rather than discarded. **Recognize page text** prepares just the open page and places a selectable text layer over its original image. Drag over words and choose a highlight/underline; the existing color, opacity, notes, removal and undo tools apply.

Positions use normalized page coordinates, so highlights remain attached when zoom changes. OCR completion updates the layer without a reload. Tesseract supplies word boxes; EasyOCR/Paddle detectors can supply line fragments, so character-level alignment within a fragment is approximate. Recognition can still misread words or reading order. Existing corrected/reviewed transcripts and original PDF bytes are protected when preparing the overlay.

Highlights persist in Midad's account study data and backups. The original/downloaded PDF remains unchanged; embedding highlights into an exported annotated PDF is separate future work.

## Can it match the Mac?

The select-and-highlight interaction is now supported for native-text PDFs and recognized scans. An exact OCR accuracy match cannot be claimed for every historical Arabic scan. Better text and better coordinate alignment are distinct requirements. Apple's Vision API has its own accurate recognition path and language-dependent behavior; the Linux Docker server does not run that engine. [Apple text-recognition documentation](https://developer.apple.com/documentation/vision/recognizing-text-in-images).

Use embedded PDF text whenever available. For difficult scans, compare stronger recognition against manually reviewed pages from the actual editions. The existing optional Mistral workflow remains accessible through **OCR options** and requires a provider key/consent. Mistral documents structured OCR and region boxes, but that does not establish its accuracy on this collection or provide a guarantee of precise word alignment. [Mistral OCR documentation](https://docs.mistral.ai/studio/document-processing/basic_ocr).

No paid provider request or new historical-Arabic accuracy benchmark was made. The previous poor historical EasyOCR measurements remain relevant until representative pages demonstrate an improvement.

## Page listening fixes

Previously **Listen to this page** assumed the page had already been extracted and replaced useful failures with a generic message. It now opens a bundled book in the private library when necessary, prepares the current page, retains reviewed corrections, and shows the actual preparation/service/voice error.

The voice choice is beside the Listen button. **Device voice** uses an installed local Arabic/English voice and supports pause/resume and passage continuation without server inference. Neural VoiceTut remains available. Narration uses shorter bounded passages, shows progress, prevents duplicate starts, supports cancellation, and does not continue stale device speech after a reader closes. Device voices do not provide an audio file or seeking.

Real scan OCR, mouse selection, persistent highlights, automatic page preparation and narration errors were exercised in Chrome. Device-voice lifecycle checks use fixtures; a previously generated real VoiceTut WAV also passed playback/download/offline replay through the updated application. Physical Mac/iPhone/Android voice behavior and fresh inference latency still need device testing.

## Portable hosting

[DEPLOYMENT.md](DEPLOYMENT.md) describes the new Docker/Caddy setup: same-origin HTTPS, private persistent storage, mandatory authentication, invitation signup, secure cookies, quotas/rate limits, CPU OCR, dependency pins and complete-server backup/restore. The server defaults to device narration because the base image does not contain neural models.

Hosted API tests cover two-account isolation, another-device study sync, sign-out, HTTPS cookie flags, invitation checks, host/origin checks, quotas and rate limits. Backup tests restore account/study databases, OCR layout metadata and original PDFs, and reject nonempty targets and unsafe paths. Tests use disposable data; the running local service received a graceful restart with database backups.

The Docker image/TLS proxy could not be run in this Windows workspace because Docker is unavailable. Compose YAML and isolation settings were checked; build and real-domain verification are required on the chosen Docker host. The project has not been published.

## Remaining release work

For the website pilot, choose a server/domain, build the container, verify HTTPS and two-device use, and test backup recovery on that host. Benchmark OCR and pronunciation on representative Arabic pages before promising Mac-equivalent quality. A broader public release also needs password recovery, account deletion, conflict handling and stronger upload/worker isolation.

The mobile web app still needs physical Android/iPhone testing for selection, narration, offline storage and sign-out. Native mobile releases require creating the Android/iOS projects, configuring hosted API authentication and device storage, adding file/share behavior, and producing signed builds. This update does not create or publish native applications.

Reproduce the added checks:

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/pdf_selection_listening_browser.py
```
