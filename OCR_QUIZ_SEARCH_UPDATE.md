# Independent OCR, quizzes and search — 0.9.0

Implemented and tested on 23 October 2026. All page recognition described below runs on this computer. The existing optional Mistral connection remains opt-in and was not used for these experiments.

## What to use

- In the reader, choose **Scan recognition** and **Extract whole book**. Tesseract best, Paddle PP-OCRv5 Arabic on CPU, EasyOCR Arabic/English on CPU, Qari and PaddleOCR-VL are selectable. **Compare independent local OCR engines** runs three CPU recognizers on the current page without changing its saved text. Choose an engine before a whole-book run; pause an active job before changing engines. Reviewed pages and saved corrections remain protected.
- **Auto local** tries Tesseract and Paddle CPU before using Qari. It accepts the CPU result only when both confidence estimates are at least 85%, normalized word-order agreement is at least 90%, and relative text coverage is at least 85%. Otherwise the existing Arabic vision/region fallback runs. On a CPU-only installation, Auto uses EasyOCR when the required vision model or CUDA is unavailable. Agreement is a routing heuristic, not verification against the original. Every OCR page still needs checking.
- In **Review & quizzes**, build quotation quizzes from included excerpts, a book/page range, highlights, or pasted text. In the reader, **Build quiz from this page** preserves the book and PDF page. Choose multiple choice or recall and up to 30 questions. Included source excerpts are ready to study; generated scan questions are unchecked drafts until checked against the scan. The generator masks exact words and uses other passage phrases as distractors. It does not invent or grade theological explanations.
- Scored quizzes show answer feedback and the original quotation, save progress across reloads/offline use, record results in the account, schedule missed questions sooner and allow immediate retries. Manual question/card authoring and the 12 editorial comprehension questions remain available. The four included-excerpt review pools are grouped under a separate expandable section.
- In **My books**, open **Search inside all my books**. Search all words, any word, an exact phrase, or word beginnings; optionally restrict to checked text. Results link to the exact PDF page and show text status. A per-account SQLite FTS5 index updates incrementally after extraction, corrections and deletion. Offline, the same controls search page text explicitly saved on this device. Book quiz generation can also use saved page text offline.
- In **Discover**, choose NYU ACO, Open Library or both, and search by title, author, subject or everything. All-word, any-word and exact-phrase modes are available. Federation preserves each source's ordering and reports partial failures. Open Library records remain clearly distinguished from freely importable ACO PDFs.

## Actual OCR results

Lower character error rate (CER) is better. Scoring removes diacritics, punctuation and selected Arabic letter variations; it does **not** measure accurate vowel marks. These small samples are diagnostic examples, not general accuracy claims. Manually transcribed references are never supplied to recognition.

| Engine / configuration | Historical Ajurrumiyyah body crop | Nawawi 40, actual PDF page 6 body crop | Controlled modern Arial Arabic |
| --- | ---: | ---: | ---: |
| Tesseract `tessdata_best`, PSM 3, Sauvola | 60.6% | 19.1% | 0.0% |
| Paddle PP-OCRv5 Arabic, ONNX CPU | 81.3% | 83.7% | 0.0% |
| EasyOCR 1.7.2, greedy, corrected RTL ordering | 33.1% | 2.8% | 0.5% |
| Surya 0.17.1, isolated CPU experiment | 23.9% | Not tested | Not tested |
| Qari NF4, previous measured result | 13.5% | Not tested | Not tested |
| PaddleOCR-VL 1.6, previous measured result | 20.0% | Not tested | Not tested |

The CPU models work independently of CUDA. On the tested modern religious page, EasyOCR was much better than Tesseract and lightweight Paddle. It remains poor on the historical lithograph. Qari therefore remains the fallback for difficult Arabic rather than being replaced by a model that performed worse on that sample.

A concrete EasyOCR bug was fixed: detector fragments were previously returned in a grouping order that broke Arabic sentences. They are now grouped by overlapping baselines and ordered right to left within each row. On the controlled sample, this reduced CER from 43.1% to 0.5%. Greedy CTC decoding gave the same controlled-sample result with less time and avoided numerical-overflow warnings from beam search. Complex columns and marginal notes can still confuse this baseline ordering.

Tesseract was tested with PSM 3/4/6, normal/Sauvola thresholding, and both Arabic language and Arabic script models. Sauvola improved the historical sample from 69.5% to 60.6% in the current run. On Nawawi, PSM 4 with standard thresholding reached 14.8%; no tested Tesseract profile beat EasyOCR. The alternative script model and Paddle v4 recognizer were not promoted: they did not provide a dependable improvement. Tesseract read the clean English control without errors.

Measured time depends strongly on CPU contention. EasyOCR's Nawawi run took 92.8 seconds while other tests were active. Surya took 85.1 seconds for inference plus 11.8 seconds of cached setup. The comparison interface exposes elapsed time and labels model confidence as **not measured accuracy**.

## Setup and reproducibility

This workspace has the Tesseract language data, Paddle CPU ONNX models and EasyOCR models installed. New installations use:

```powershell
powershell -ExecutionPolicy Bypass -File tools/setup-documents.ps1
powershell -ExecutionPolicy Bypass -File tools/setup-local-ocr.ps1
```

Runtime OCR does not download models. Setup downloads public weights explicitly and records local model hashes. The Paddle CPU adapter uses official Paddle recognition models exported through RapidOCR/ONNX; it is separate from the existing PaddleOCR-VL adapter.

Reproducible scripts and results:

- `tools/benchmark-local-ocr.py` → `artifacts/local-ocr-comparison.json`
- `tools/benchmark-modern-arabic.py` → `artifacts/modern-arabic-comparison.json`
- `tools/benchmark-easyocr-decoding.py` → `artifacts/easyocr-decoding-comparison.json`
- `tools/benchmark-book-ocr.py` → `artifacts/nawawi-ocr-comparison.json`
- `tools/benchmark-tesseract-book.py` → `artifacts/tesseract-nawawi-profiles.json`
- `tools/benchmark-paddle-v4.py` → `artifacts/paddle-v4-comparison.json`
- `tools/benchmark-surya.py` → `artifacts/surya-benchmark.json`

The Nawawi script uses the prepared public collection PDF. The historical scripts use the public bundled-book crop prepared by `tools/prepare_ocr_benchmark.py`. References are in `tests/ocr_reference.json` and `tests/nawawi_ocr_reference.json`. Surya is an isolated experiment under `.tools/surya-runtime`, not an application dependency; that v1 code and model have separate GPL/model-license terms.

## Research and implementation sources

- [Tesseract quality and segmentation guidance](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) and [best trained models](https://github.com/tesseract-ocr/tessdata_best): thresholding, resolution and segmentation experiments.
- [PaddleOCR official recognition documentation](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/module_usage/text_recognition.en.md): Arabic recognizer families; the measured results here are our own, not the vendor's benchmark figures.
- [EasyOCR](https://github.com/JaidedAI/EasyOCR): independently executable Arabic/English CPU recognition and detector coordinates.
- [Surya current repository](https://github.com/datalab-to/surya) and [the tested v0.17.1 release](https://github.com/datalab-to/surya/tree/v0.17.1): current Surya 2 uses a vLLM or llama.cpp inference server; the measured native-PyTorch experiment is v1, not Surya 2.
- [TII Falcon OCR Arabic announcement](https://www.tii.ae/news/tii-launches-falcon-emirati-alongside-new-arabic-ai-models-speech-and-visual-text): a promising alternative, but no separately downloadable Arabic-adapted checkpoint was found in this investigation. It was not benchmarked or integrated.
- [OCRmyPDF cookbook](https://ocrmypdf.readthedocs.io/en/latest/cookbook.html): useful deskew/searchable-PDF packaging; it relies on recognition engines such as Tesseract rather than independently fixing Arabic recognition. Not added as a second copy of the same recognizer.
- [Anki studying documentation](https://docs.ankiweb.net/manual/studying): answer reveal, feedback, Again/Good and due-deck organization informed the interaction. Midad's interval scheduler is simple and is not Anki's FSRS implementation.
- [SQLite FTS5](https://www.sqlite.org/fts5.html) and [Open Library Search API](https://openlibrary.org/dev/docs/api/search): indexed word/phrase/prefix matching, provider fields and bounded pagination.

## Validation

51 Node checks and 51 Python checks pass (102 total), together with the existing five browser regression suites, the account-library suite, the workflow suite and the new quiz/search suite.

Automated checks cover question reconstruction, distinct choices, source references, normalization, offline matching, saved scored sessions, index updates/deletion, account separation, source filters, non-mutating OCR comparisons and CPU agreement routing. Chrome checks exercise generated Arabic quizzes, wrong-answer retries, offline reloads, account sync, reader-to-quiz references, actual Tesseract comparison, full-text search, offline saved-text search/generation, live catalog federation and 320/390px layouts. Existing reader, account, catalog, document and audio suites are rerun against disposable services; they do not create accounts or upload fixtures into the user's library.
