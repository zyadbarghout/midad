# Midad 0.13.1 · 17 December 2026

[Public reader](https://midad-reading-room.zyadbarghout.chatgpt.site/) · [First page](https://midad-reading-room.zyadbarghout.chatgpt.site/#read/riyad/1) · [First quiz](https://midad-reading-room.zyadbarghout.chatgpt.site/#quiz/riyad/1) · [Practice by topic](https://midad-reading-room.zyadbarghout.chatgpt.site/#topic/riyad)

## Annotating a print page

On [Riyad, page 30](https://midad-reading-room.zyadbarghout.chatgpt.site/#scan/riyad/30), choose one of four colors, press **تظليل** and tap a word or drag across lines. Press it again or use Escape to return to reading. You can also select text first and then press **تظليل**. Where the OCR misses a word, sweep across it or choose **منطقة** to draw a box.

Choose **ملاحظة** and tap a spot on the scan. Use the center grip to move the note, the lower-left handle to resize it and its numbered icon to collapse or reopen it. Drag the numbered tab itself to relocate a collapsed note without opening it. The arrow keys also work on the collapsed tab and the focused move and size handles. The margin list locates marks or opens notes. The undo button reverses additions, deletions, moves and resizes for the current page until navigation. Use the editor's undo for text changes. Notes retain their position, size, color, contents and collapsed state in this browser. The notebook text export includes the note contents. The underlying Archive PDF stays unchanged.

Next and previous turn the page from opposite edges for Arabic reading. The reader reuses the outgoing bitmap and prepares the two adjacent scans when idle at normal zoom levels. The animation respects the system reduced-motion setting and skips nonadjacent jumps. Run `python tests/annotations_browser.py http://127.0.0.1:4319/` for the live file or add `--fixture` for desktop and phone with a local copy of the indexed Riyad PDF.

## Reading and practice

The library opens the [scanned editions](reading-room/scans.json) in PDF.js. [Al-Muwaṭṭaʾ](https://archive.org/details/Muata3Zayid) begins at PDF page 5 in the selected file. It has 1,463 leaves and covers the material divided into 384 Midad lessons. Other scans may be different editions, include a commentary or have different coverage. Page numbers include preliminary leaves. Use **تظليل** after selecting text or draw a rectangle with **منطقة**. Both methods save relative coordinates in this browser. The scan notebook is separate from study notes.

The browser requests the original PDF and a page preview from the Internet Archive. It checks the PDF against the indexed SHA-256 before caching it. First downloads can exceed 70 MB. If the archive is unavailable, choose **طبعة الدراسة**. These external files remain subject to their own terms. OpenITI attribution and CC BY-NC-SA 4.0 apply to the adapted digital text and exercises. The local study PDF carries that information in document metadata.

Use `#scan/{book}/{leaf}` for fixed PDF references and `#study/{book}/{page}` for fixed lesson references. Older `#read` links try to open the corresponding scan. The book opening was visually checked for each title. Other links use text similarity with local ordering checks. A zero in the scan map means no reliable match. Automated matches are approximate. A lesson often spans multiple scan pages, so read the linked lesson before answering.

The bundled study edition has its own PDF. Select Arabic text, zoom, use the left arrow for the next page, change the page number or open the entire file. **النص المرن** switches to adjustable text, particularly useful on a phone. Search uses the matching page map. Pages retain their study numbers and browser storage keys across this release.

Choose **أسئلة الفهم** to open three Qwen-assisted questions per study page. [The build report](artifacts/comprehension-report.json) records the total and draft selection. Each prompt uses an excerpt from one page. Your typed response is temporary. Compare it with the source excerpt and choose **فهمت** or **أحتاج إلى مراجعة**. The app stores your self-rating. Use **ملاحظة على السؤال** to record uncertain wording for export. The first page of each book received editorial attention. Automated checks verify evidence, length, duplication and some attribution errors. They cannot rule out factual errors, ambiguity or missing context. There is no automatic free-text grader.

Choose **اختيار من متعدد** for the existing practice bank. Each choice gets immediate feedback with a quote and page link. **المراجعة** offers studied-page drills and missed fixed exercises. **أسئلة حسب الموضوع** retrieves passages from the entire book or marked pages only. Use a short Arabic phrase from the book. Browser search folds common Arabic variants, requires every requested word in the visible prompt and ranks candidates with BM25. It can return fewer than four questions or decline an unsupported query. The exercises use templates and run without a model.

The 12,940 prebuilt questions include 28 manually written questions, 608 source-attribution prompts and 12,304 text recall, sequence and completion exercises. The latter are generated mechanically and may be repetitive. The automatic checks cover distinct options, literal evidence and page boundaries. An Arabic editor still needs to assess the teaching value and ambiguity of the questions. Public answer keys are visible to the browser. Use these for practice only.

The local app provides a separate account library. Mark pages studied, choose **Quiz my studied pages**, pick **Local AI question drafts** and optionally specify a topic. It searches only the selected account's studied pages. Check every draft against the PDF before accepting it. Qwen3 4B Instruct runs on local Ollama. Override the name with `MIDAD_AI_MODEL`. The public site has no connection to that service. The page-quiz shortcut opens a separate browser-local reader with its own notes and scores.

## Validation and code review

- On 17 December, 77 Node tests and 86 Python tests passed. The anonymous browser tests passed at 1,366 and 390 pixels. The deployed Muwaṭṭaʾ download, selectable preview, text highlight, region highlight and annotation persistence passed in Chrome. The pinned scan also passed at 390 pixels locally. The anonymous distribution check covers the site files listed in the hosted verification report. The externally hosted scans are separate from that count.
- Of 9,454 PDF leaves, 7,683 have approximate study references. All three questions on each opening study page, the short closing verse of the Alfiyya and 16 rejected drafts received editorial revisions, totaling 91 individual questions. Full editorial review remains outstanding. The five Muwaṭṭaʾ leaves covering lesson one have manually checked main-text coordinates. Other OCR layers can contain incorrect words and misaligned boxes.

- The book manifest pins OpenITI source and metadata hashes. The 24 adapted [study editions](reading-room/collection.json) contain 1,430,783 normalized words. Noto Naskh Arabic outlines are shaped with HarfBuzz and mapped to Unicode. PDFium extracted each page body in order, compared with the checked page map. [PDF checksums and layout results](artifacts/print-editions.json) · [source comparison](artifacts/study-corpus-24-report.json). Pagination and line breaks are new. This check excludes punctuation and combining marks. These are digital transcriptions, with known gaps in the Nawawi Forty Hadith edition. They are unsuitable as evidence for scan OCR accuracy.
- New installations can import the bundled PDFs and text by hash. Existing prepared local libraries retain their own files to protect page corrections and document identities. The Arabic reader shortcut always opens the latest typeset edition. A fresh browser/account run imported all 24, excluded an unmarked page, generated and scored a cited draft, and checked mobile layouts. [Local browser run](artifacts/expanded-prototype-browser.json).
- The public site serves only the reader distribution, including the PDF.js and font licenses. [Anonymous verification](artifacts/public-room-check.json) checks the static release files. Chrome tests exercised the hosted PDF, selectable text layer, zoom, reflow, notes, scoring, mistakes, topic retrieval, refusal and book switching at 390 and 1,366 pixels. Notes and history remain in site storage. Export notes before clearing it. The separate historical hosted API test fixture in `deploy/hosted-api` has no credentials, provisioning or customer data.
- The OCR benchmark still covers six crops. [Absir Mini measurements](artifacts/absir-evaluation.json) give 96.95% normalized character accuracy overall and 93.59% on historical crops. The pooled word accuracy was 86.99%. Full-page historical OCR above 95% remains unproven.

## Model trials

All single-draft trials requested one question per book from a small set of marked pages. A pass required an answer copied from a cited page, four distinct options and the correct study scope. This measures mechanical validity. A plausible answer can still be paired with a misleading question.

| Local configuration | Books passing out of 24 |
| --- | ---: |
| [Gemma 3 4B baseline](artifacts/expanded-prototype-validation.json) | 8 |
| [Qwen3 4B Instruct, same prompt](artifacts/qwen-validation.json) | 12 |
| [Qwen, Arabic answer-first prompt](artifacts/qwen-answer-first.json) | 11 |
| [Qwen, answer constrained to retrieved spans](artifacts/qwen-extractive.json) | 22 |

The last two rejected drafts repeated the answer among the distractors. The release drops ambiguous and duplicate Arabic drafts and retries an empty batch once. For a [four-draft retrieval trial](artifacts/qwen-topics.json), a word from each second page served as the query. Twenty-one requests returned four drafts, two returned three and one was rejected. That is 90 accepted drafts out of 96 requested. The test words can be generic. Manual inspection found drift within long passages, so the final topic workflow narrows each matching excerpt to up to 49 words around the strongest match. The full trial predates this narrowing. A [four-book rerun](artifacts/qwen-focused.json) returned 15 of 16 requested drafts. The narrower context still permits off-topic questions. These measurements do not establish factual accuracy or topic relevance.

A clean Git export passed 74 JavaScript tests and 86 Python tests with Tesseract available. The local service and Arabic reader also passed separate Chrome workflows.

## Reproducing the checks

Use Node 22.13+ and Python 3.12. The Python service tests require the document dependencies, HTTPX, psutil and a working English and Arabic Tesseract installation. Set `MIDAD_TESSERACT` if it is outside PATH. Browser tests use Playwright and installed Chrome. Live model tests require Ollama with the selected model installed.

```sh
node tools/build-beta.mjs
node --test tests/*.test.mjs
python -m unittest discover -s tests -p "*_test.py"
python tests/reading_room_browser.py https://midad-reading-room.zyadbarghout.chatgpt.site/
python tools/verify-reading-room.py
python tools/verify-study-prototype.py --topic-test --output artifacts/local-check.json
```

The static distribution is checked in. To regenerate from its maps, install the document and prototype requirements, run `python tools/typeset-room.py` and `node tools/build-questions.mjs`. For release validation, `tools/prepare-study-corpus.py` fetches the pinned originals and builds a reference corpus. Run `python tools/build-reading-room.py` with that corpus available to check source order, refresh the import manifest and copy the approved files into a separate deployment directory. Never publish the private data directory.

### Refreshing questions and scan references

Serve the qwen3:4b-instruct Q4_K_M model locally with llama-server on 127.0.0.1 port 11883, with at least 320 tokens per slot. Run `python tools/draft-comprehension.py --workers 24` and `python tools/build-comprehension.py --check`. The latter produces a retry list and diagnostic JSON in .tools. Re-run the draft script with `--attempt 1 --retry-list .tools/retry.txt`, incrementing the attempt for each pass. Check again, review remaining failures, and run the assembler without --check to write the banks. Generated drafts stay local. The committed banks are usable without reproducing model sampling. Editorial changes use explicit page evidence.

For scan refreshes, keep the exact external files privately under `.tools/print-source/{id}_ocr.pdf` and place the id, file, url, sha256 and bytes fields from the corresponding manifest entry in `{id}.source`. Run tools/scan-positions.py with the names alfiyya and umdat-fiqh for replacement OCR layers, then with --preview for the opening pages. Run tools/index-scans.py and tools/package-scans.py with pypdfium2, Pillow, NumPy, scikit-learn and Tesseract Arabic available. Review the start offsets against the images if the edition changes. Clear derived indexes and geometry for changed editions before rebuilding. PDF.js uses its native text layer elsewhere, with a direction check for reversed Arabic. Site highlights are overlays, and downloading a source PDF does not embed them. Check the selection and zoom workflow with `python tests/scan_browser.py http://127.0.0.1:4319/`. Use --fixture with the pinned local Muwaṭṭaʾ PDF for a repeatable desktop and phone test.

## Next priorities

1. Have Arabic reviewers audit the static prompts and map passages to named print editions. Prioritize unlinked pages and exported feedback. Add reviewed model answers and test the agreement of independent reviewers.
2. Grade topic relevance, factual support and distractor quality using a held-out set of natural reader questions. Include indirect questions and refusals. Keep AI drafts subject to review.
3. Build a full-page OCR benchmark with manually transcribed historical pages, marginalia, diacritics and varied print quality. Report character and word accuracy per edition.
4. Add opt-in cross-device sync and reviewer feedback only after defining authentication, data retention and hosting costs. Keep personal notes private by default.
