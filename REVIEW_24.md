> Historical evaluation. See the [current release](RELEASE.md) for the 24 typeset PDFs, question bank and latest model tests.

# Midad release and code review · 15 December 2026

[Public Arabic reading room](https://midad-reading-room.zyadbarghout.chatgpt.site/) · [Local full app](http://localhost:4173/#prototype) · [Study corpus ZIP](artifacts/midad-24-book-study-corpus.zip)

## What reviewers can do

The public site runs independently of the laptop. It serves the 24 study PDFs, Arabic page text and source references. It has no private API, account setup, uploads, remote inference, analytics integration or paid model calls. The earlier owner-only beta is separate. The public site is an Arabic reading and review edition of Midad. It shares normalized search and quotation generation with the main app.

1. Choose a book or search by Arabic title or author. Each page has a direct link, a PDF link and an edition panel.
2. Select **أنهيت دراسة الصفحة** for a page you studied. Visiting a page only saves your place.
3. Choose **مراجعة ما درست** for up to five quotation questions. Check each answer with its passage and source page.
4. Type comments next to a page. Open **دفتر الملاحظات** and choose **تصدير الملاحظات** to download a text file with page links. Send it to the project owner separately. Notes and progress stay in the current browser profile. Shared devices can expose them, and clearing site storage removes them.

The full Windows app uses **Start-Midad.cmd** on port 4173 with FastAPI on loopback port 8001 and Ollama on 11434. Set MIDAD_SERVICE_PORT before starting to override the service port. On this PC, port 8000 belongs to another application. Use the same browser and origin for saved local study data. Sign in, open **Library → Arabic study editions**, and use **Add and read** or the bulk button. The public site and the full app keep separate progress. Never expose the local proxy or private data directory as a public site.

## Content and integrity

24 works, 3,235 newly numbered pages, 1,430,783 normalized words. The previous ten study IDs and page maps were preserved. The extra 14 works include al-Waraqat, al-Alfiyya, al-Shama’il, al-Tibyan and Bidayat al-Hidaya. [Manifest with all versions and hashes](prototype/corpus.json) · [per-book checks](artifacts/study-corpus-24-report.json).

The builder checked glyph order against retained transcription words on every page of the new editions. The release step checked the source, metadata, PDF and page-map hashes, page numbering and concatenated word order for all 24. This comparison excludes punctuation, layout and combining marks. These are digital transcriptions with new pagination. They provide no OCR ground truth for unrelated scans.

The OpenITI metadata for al-Arba'in al-Nawawiyya records missing introductory material and the conclusion. This is flagged in both libraries. Some titles lack source page references, including parts of al-Muwatta. Umdat al-Ahkam lacks a recorded upstream review. Review these editions against named authorities before citing or presenting them as definitive.

Source credit goes to the listed authors, editions and [OpenITI RELEASE 2025.1.9](https://github.com/OpenITI/RELEASE/tree/cfc4157a3cf2054c0888f133970a4eaa3e22e58c). Midad removes corpus tags and explicitly marked editor sections, reflows and typesets the retained text, and maps the extracted words to new pages. These adaptations are shared under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). See [OpenITI's rights guidance](https://openiti.org/docs/Copyright_Questions.html). No commercial clearance has been established. The public reader uses [Noto Naskh Arabic](https://github.com/google/fonts/tree/main/ofl/notonaskharabic) with its bundled SIL OFL.

## Local OCR

Open a scanned book and choose **OCR options**. Under **Compare independent local OCR engines**, choose **Select a region** and drag over the body of the page, or set edge percentages. **Preview Absir Mini** runs recognition without saving. Check the output against the scan. Use the correction editor to incorporate chosen passages. To process an entire page, choose **Absir Mini** under Scan recognition, then **Extraction & exports → Retry current page**. Whole-book processing is slower and should follow a spot check. Auto retains its faster path and word coordinates. Absir supplies text without word boxes or a confidence estimate.

[Absir Mini model card](https://huggingface.co/g3ida/absir-arabic-ocr-mini) · [Pinned model files](voice_service/absir_files.json) · [Raw outputs and edit counts](artifacts/absir-evaluation.json)

| Body crops | Normalized characters | EasyOCR character accuracy | Absir character accuracy | Absir word accuracy |
| --- | ---: | ---: | ---: | ---: |
| Modern Nawawi, 3 | 1,518 | 93.21% | 99.60% | 99.34% |
| Historical Ajurrumiyyah, 3 | 1,201 | 69.44% | 93.59% | 69.19% |
| All 6 | 2,719 | 82.71% | 96.95% | 86.99% |
| Four additional samples only | 1,793 | 82.82% | 96.99% | 87.43% |

The target is interpreted as 1 minus pooled Levenshtein character error rate. Absir made 83 character edits and 67 word edits across 515 reference words. EasyOCR made 470 character edits and 236 word edits. Normalization uses tools/score_ocr.py, including compatibility decomposition, combining mark and tatweel removal, alef and ya folding and whitespace normalization. Punctuation acts as a separator. A normalized character score cannot certify vocalization, exact quotations, page completeness or word accuracy.

Two existing reference crops informed preprocessing. Four more body regions were transcribed from two modern and two historical pages before scoring. The newer references are provisional and have no independent second transcription. The same two editions appear throughout. Model training overlap is unknown. The pilot clears 95% for pooled normalized characters only. It falls short for historical print and pooled words. There is no full-book accuracy estimate.

The CUDA pipeline uses test-time image augmentation. It stretches grayscale contrast with 1% clipping, scales proportionally into the trained visual canvas, then retries incomplete or looping decodes on an RGB view with a repetition penalty. No training or fine-tuning was performed. On the original 1866 development crop, unadjusted Absir scored 85.38% and contrast normalization reached 93.76%. Padding trials did not improve this result. Recognition receives only pixels and a fixed format prompt. The first six-crop run took 2.3–23.84 seconds per crop including initial model loading. [One full-page run](artifacts/absir-full-page.json) took 24.05 seconds and still contained transcription errors. That job also confirmed the correction guard. It was excluded from the scored crops.

### Reproduce on the prepared Windows machine

The model is already installed here. For another compatible installation, first install the document and CUDA stack described in README. The tested environment used Python 3.12.3, PyTorch 2.8.0+cu126, torchvision 0.23.0+cu126, Transformers 5.20.2, timm 1.0.32 and Pillow 12.3.0 on a 6 GB RTX 3060 Laptop. The optional download is about 1.42 GB. The adapter loads the model repository's custom Python implementation after verifying the pinned local files.

```powershell
.\.venv-voice\Scripts\python.exe -m pip install timm==1.0.32
.\.venv-voice\Scripts\python.exe tools/setup_absir.py
.\.venv-voice\Scripts\python.exe tools/benchmark-absir.py
.\.venv-voice\Scripts\python.exe tools/verify-absir-page.py
.\.venv-voice\Scripts\python.exe tests/absir_browser.py
```

The benchmark uses six existing PNG inputs in .tools, including Nawawi pages 5 and 7 and the page 6 reference crop. The historical images can be regenerated by tools/prepare_ocr_benchmark.py. The project keeps the Nawawi evaluation scans locally, outside the public release. See [additional regions](tests/arabic_print_samples.json) and the raw report for pixel hashes. New machines need matching evaluation inputs. Repeat runs overwrite the respective reports.

## Code review and acceptance checks

| Area | Finding and action |
| --- | --- |
| Corpus imports | Removed hard-coded ten-book expectations. Search, individual import, retry and bulk import respect the active account. The prepared files remain outside user libraries. The signed-in reader can retain earlier corrections. |
| Reader | Corrected a 320-pixel overflow in the OCR selector. Bundled book registration now defers extraction until the chosen engine is supplied. The preview route bounds the crop before processing and never saves it as a complete page. |
| OCR | Integrated local pinned weights under the existing GPU lock. Paused, truncated and repetitive results abort without a replacement. The backend still needs extensive testing on low-contrast pages, marginalia and complex layouts. |
| Quiz | Shared the quotation engine between public and local builds. Studied-page quotation mode now works independently of Gemma, with explicit page sampling, checked-page filtering and offline support for saved pages. The strict answer gate remains in place. |
| Sharing | The public build copies only allowlisted assets. [Anonymous verification](artifacts/public-room-check.json) checked 57 responses, including byte comparisons for all 48 PDFs and page maps. The host appends a script to HTML, so the entry document was checked through its application module. The live reader opened Riyad al-Salihin without a sign-in prompt. |
| Operations | Preserved private libraries, previous reports, backups and the private hosted project. The launcher and guarded stop helper now agree on 8001. The source root still lacks a Git history. The new public Site has its own repository. |

**Test results** — 71 Node and 84 Python tests passed. The workflow and reliability browser suites passed, including 42 route and viewport combinations. [The expanded prototype browser run](artifacts/expanded-prototype-browser.json) tested 24 imports, explicit progress, quotation questions, live AI generation, review, scoring and small screens. The real Absir browser test exercised a crop on page 15 of the bundled scan, checked the original revision stayed untouched and tested a 320-pixel viewport. The public preview was exercised through search, notes after reload and five scored questions. Physical phones were not tested.

[Live Gemma evaluation](artifacts/expanded-prototype-validation.json) — all 24 imports, studied-page retrieval checks and off-topic refusals passed. Eight of 24 single-question requests passed mechanical evidence checks. Sixteen were rejected because the answer did not appear verbatim in the selected evidence. Median request time was 6.49 seconds. The check can reject wording differences, and accepted drafts may still have bad distractors or unsupported implications. No expert accuracy score is available.

### Release and regression commands

```powershell
.\.tools\node.exe tools/build-beta.mjs
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/workflows_browser.py
.\.venv-voice\Scripts\python.exe tests/reliability_browser.py
.\.venv-voice\Scripts\python.exe tests/study_prototype_browser.py
.\.venv-voice\Scripts\python.exe tools/verify-study-prototype.py
.\.venv-voice\Scripts\python.exe tools/build-reading-room.py
.\.venv-voice\Scripts\python.exe tools/verify-reading-room.py
```

The static source lives under sites/midad-reading-room/dist. Rebuild from the prepared corpus and run tools/preview-room.py for local inspection on port 4319. Publishing requires a separate Sites deployment. The hosted check compares local assets to the deployed URL. The corpus ZIP contains the named texts, metadata, study PDFs, page maps, manifest and checks. Extract its study-corpus directory under a fresh data root or point MIDAD_STUDY_CORPUS_DIR at it. Never overwrite a private account directory.

## Next steps in priority order

1. **Validate difficult scans.** Obtain independent double transcriptions of entire pages across distinct books, print periods, layouts and fonts. Separate development and test books. Score full-page CER, WER, missing lines, reading order and diacritics separately before promoting a new default. Evaluate layout segmentation and training augmentation on the development split only.
2. **Verify editions and questions.** Resolve missing sections and source-page gaps. Commission a reviewer-authored set of quiz items. Measure answer entailment, ambiguity, distractors and rejection by title, including rejected drafts that differ only in text formatting.
3. **Decide which reviewer features need a server.** Browser-only notes have no sync, recoverable account or automated feedback submission. For shared uploads or GPU jobs, add authenticated storage, resource quotas, isolated PDF parsing, cancellation, restore drills and a hosting budget. The free public reader has no hosted GPU.
4. **Make releases reproducible.** Put the main source under version control after excluding private and generated material. Lock optional dependencies, automate clean installs and test real phones, keyboard navigation and screen readers. Confirm rights for any planned commercial distribution.
