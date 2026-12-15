# Midad 0.11.0 · 15 December 2026

[Public reader](https://midad-reading-room.zyadbarghout.chatgpt.site/) · [First page](https://midad-reading-room.zyadbarghout.chatgpt.site/#read/riyad/1) · [First quiz](https://midad-reading-room.zyadbarghout.chatgpt.site/#quiz/riyad/1) · [Practice by topic](https://midad-reading-room.zyadbarghout.chatgpt.site/#topic/riyad)

## Reading and practice

The public site opens a real PDF in PDF.js. Select Arabic text, zoom, use the left arrow for the next page, change the page number or open the entire file. **النص المرن** switches to adjustable text, particularly useful on a phone. Search uses the matching page map. Pages retain their study numbers and browser storage keys across this release.

Choose **اختبر نفسك** for the current page. Each choice gets immediate feedback with a quote and page link. **المراجعة** offers studied-page drills and missed fixed exercises. **أسئلة حسب الموضوع** retrieves passages from the entire book or marked pages only. Use a short Arabic phrase from the book. Browser search folds common Arabic variants, requires every requested word in the visible prompt and ranks candidates with BM25. It can return fewer than four questions or decline an unsupported query. The exercises use templates and run without a model.

The 12,940 prebuilt questions include 28 manually written questions, 608 source-attribution prompts and 12,304 text recall, sequence and completion exercises. The latter are generated mechanically and may be repetitive. The automatic checks cover distinct options, literal evidence and page boundaries. An Arabic editor still needs to assess the teaching value and ambiguity of the questions. Public answer keys are visible to the browser. Use these for practice only.

The local app provides a separate account library. Mark pages studied, choose **Quiz my studied pages**, pick **Local AI question drafts** and optionally specify a topic. It searches only the selected account's studied pages. Check every draft against the PDF before accepting it. Qwen3 4B Instruct runs on local Ollama. Override the name with `MIDAD_AI_MODEL`. The public site has no connection to that service. The page-quiz shortcut opens a separate browser-local reader with its own notes and scores.

## Validation and code review

- The book manifest pins OpenITI source and metadata hashes. The 24 adapted [study editions](reading-room/collection.json) contain 1,430,783 normalized words. Noto Naskh Arabic outlines are shaped with HarfBuzz and mapped to Unicode. PDFium extracted each page body in order, compared with the checked page map. [PDF checksums and layout results](artifacts/print-editions.json) · [source comparison](artifacts/study-corpus-24-report.json). Pagination and line breaks are new. This check excludes punctuation and combining marks. These are digital transcriptions, with known gaps in the Nawawi Forty Hadith edition. They are unsuitable as evidence for scan OCR accuracy.
- New installations can import the bundled PDFs and text by hash. Existing prepared local libraries retain their own files to protect page corrections and document identities. The Arabic reader shortcut always opens the latest typeset edition. A fresh browser/account run imported all 24, excluded an unmarked page, generated and scored a cited draft, and checked mobile layouts. [Local browser run](artifacts/expanded-prototype-browser.json).
- The public site serves only the reader distribution, including the PDF.js and font licenses. [Anonymous verification](artifacts/public-room-check.json) covers all 85 assets. Chrome tests exercised the hosted PDF, selectable text layer, zoom, reflow, notes, scoring, mistakes, topic retrieval, refusal and book switching at 390 and 1,366 pixels. Notes and history remain in site storage. Export notes before clearing it. The separate historical hosted API test fixture in `deploy/hosted-api` has no credentials, provisioning or customer data.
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

## Next priorities

1. Have Arabic reviewers replace repetitive exercises with comprehension questions, flag ambiguous options and check citations against named editions, starting with the incomplete text.
2. Grade topic relevance, factual support and distractor quality using a held-out set of natural reader questions. Include indirect questions and refusals. Keep AI drafts subject to review.
3. Build a full-page OCR benchmark with manually transcribed historical pages, marginalia, diacritics and varied print quality. Report character and word accuracy per edition.
4. Add opt-in cross-device sync and reviewer feedback only after defining authentication, data retention and hosting costs. Keep personal notes private by default.
