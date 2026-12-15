# Reading, OCR, review and online discovery — 0.8.0

Implemented and checked on 22 October 2026. The changes address the four reported workflow gaps. This update preserves local accounts, existing originals, corrected text, annotations and study backups.

## Highlighting

The reader now renders a selectable PDF.js text layer for digital PDFs, instead of presenting every page only as a bitmap. Select actual words to open a floating annotation toolbar. It offers five colors, highlighting/underlining, adjustable opacity with a live preview, notes, copying, card creation, deletion and undo. The toolbar follows the passage during scrolling and stays within narrow screens.

Scan areas remain available where the PDF has no usable embedded text. Areas preview while drawing, can be dragged and resized, and retain normalized coordinates through zoom, layout changes and reload. Scanned text can also be selected in the extracted-text view after recognition. We do not invent word coordinates for vision OCR outputs. New styles and multi-line digital selections survive account saving and JSON backups; older annotations remain compatible.

The interaction follows the [Zotero reader's selection popup and annotation tools](https://www.zotero.org/support/pdf_reader). Implementation is in `www/annotations.js`, `www/pdf-selection.js` and the reader modules.

## Whole-book OCR

**Extract / resume entire book** submits a background job for every page. It does not require turning pages or clicking a button for each page. The book overview shows extracted, reviewed, failed and pending pages, links to page statuses, current-page/region progress and an estimate when timing evidence exists. Existing reviewed text and saved corrections are protected. Previous OCR revisions remain available.

Job scope, selected engine and progress checkpoints are stored in the document database. Local jobs interrupted by a service restart resume automatically. Explicit pauses remain paused. Completed embedded text, current local results, successful fallback results and Mistral results are kept on normal automatic resumes. A specific-page retry remains under advanced controls. Broken PDF character maps no longer pass as readable embedded text merely because they contain many characters.

Local automatic recognition retains Qari for Arabic, with a bounded PaddleOCR-VL text-region fallback if whole-page generation fails. The regional path keeps smaller print at a more useful resolution. English scans retain Tesseract; readable digital text is extracted directly. These choices draw on [OCRmyPDF's document processing workflow](https://ocrmypdf.readthedocs.io/en/latest/cookbook.html) and the [PaddleOCR project](https://github.com/PaddlePaddle/PaddleOCR).

**Arabic recognition accuracy remains a material limitation.** We did not label an engine replacement as a quality improvement without measurements. On the existing held-out historical crop:

| Candidate | Result / decision |
| --- | --- |
| Existing Qari | Earlier measurement: 13.5% normalized character error, 60.8% word error; still needs substantial review |
| Arabic PP-OCRv5 mobile / RapidOCR | 78.9% character error; rejected as a default |
| PaddleOCR-VL text regions | 19.6% character error, 77.0% word error on this crop; useful completion fallback, not a demonstrated accuracy win |
| Arabic-GLM-OCR-v2 | Repeated incomplete generation on this scan; rejected from production engine selection |

The original reference was never supplied to inference. Experiment outputs are in `artifacts/line-ocr-benchmark.json`, `artifacts/region-ocr-benchmark.json` and `artifacts/arabic-glm-incomplete.json`. The rejected GLM experiment is isolated in `tools/experimental_arabic_ocr.py`. Its cached model is not a runtime default or part of the static build. The broader OCR evaluation is in [OCR_REVIEW.md](OCR_REVIEW.md).

### Optional cloud OCR

As requested, local OCR remains the default. Under **Extraction & exports → Optional cloud OCR · Mistral**, enter your own provider key and explicitly approve sending the book's remaining scan pages. The [Mistral OCR API](https://docs.mistral.ai/capabilities/document_ai/basic_ocr) accepts PDF input and returns page text. Provider charges and terms apply.

Midad sends selected pages in bounded PDF batches (at most 20 pages and 35 MiB per batch), keeping original page numbers and source PDF files intact. Reviewed pages, manual corrections and usable embedded text stay protected. Successful pages retain the returned provider/model metadata. Errors stop further submissions; there are no automatic paid retries.

The key is held only in memory for that job. It is not put in study data, browser storage, the library database or backups. Requests use a fixed HTTPS endpoint with redirects rejected. A cloud job needs the key again after a restart and never resumes automatically. `MIDAD_ALLOW_CLOUD_OCR=0` disables the provider at service level. Tests disable outbound cloud processing and use simulated provider responses. **No live cloud recognition benchmark was performed; no real key was provided.**

## Quizzes and review

Full books now support personal recall cards and multiple-choice questions. Create them directly from a selected passage, from the reader's **Create quiz card** button, or in Review. The editor preserves the source quotation, book and page. A fill-in-the-blank helper masks words from the quotation without generating religious claims. Check the question and answer against the original before adding it to the study queue; unchecked drafts remain outside it.

Recall uses answer reveal and **Again / Hard / Good / Easy** ratings, inspired by [Anki's study flow](https://docs.ankiweb.net/studying.html). Again is due in ten minutes; stronger recall receives longer intervals. This is a small documented interval scheduler, **not Anki's FSRS implementation**. Reviews can filter by book, study due cards or practice all checked cards. Multiple-choice results contribute to quiz history and accuracy. Cards and schedules save with the account and backups.

Card sessions and the existing source-based quizzes now resume after reload and work offline. Completed source quizzes are recorded once. The twelve existing editorial questions can also be tried immediately without having to mark a sample excerpt as read. Their sample scope remains explicit. We do not silently manufacture a factual question bank from unreviewed Arabic OCR.

## Online book search

Discover now opens live online results by default; the prepared collection has its own selection. My Library includes a separate **Search online** form, making the distinction from filtering saved books explicit. Search terms carry into Discover, and external results support provider selection, pagination, loading/error states and source records.

- [NYU ACO's documented API](https://sites.dlib.nyu.edu/viewer/api/v1/image) provides Arabic edition discovery and attributed PDF imports. A live `hadith` query returned **1,402 matching volumes** in this check, beyond the 31 prepared PDFs.
- [Open Library's Search API](https://openlibrary.org/dev/docs/api/search) adds wider worldwide catalog discovery. Its records link to provider availability. A catalog record is not presented as a guaranteed free PDF, and borrowing restrictions are not bypassed.

API results are bounded and cached locally, with stale results identified. Existing source/rights checks, deduplication, account import and offline saving remain available for supported ACO PDFs. No reverse engineering was necessary.

## Validation and limits

46 Node checks and 41 Python checks cover annotation geometry/styles and backups, scheduling/due queues, saved sessions, account separation, whole-book progress/failures, persisted restart requests, explicit pauses, local fallback, malformed embedded text, cloud consent/page mapping/key handling, provider search and existing behavior.

The new `tests/workflows_browser.py` uses a disposable service/account and a real mixed three-page PDF. It checks every page's extraction including real scan OCR, native selection and annotation options, moving/undo, source-linked cards, custom quizzes, reload/offline session recovery, account saving, actual live provider searches and mobile layouts. Cloud UI checks intercept requests; the test service also disables outbound cloud OCR. `tests/run_browser_regressions.py` runs the existing five reader/document/library/discovery suites in isolation. The separate account browser suite checks account switching and offline ownership.

Screenshots include `artifacts/annotation-options-upgrade.png`, `artifacts/review-room-upgrade-mobile.png` and `artifacts/online-catalog-upgrade.png`. Historical Arabic still requires human review; a completed extraction is not an accuracy certification. Cloud recognition quality requires testing with a configured provider account. Native mobile devices and screen readers have not been newly audited.
