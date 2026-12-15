> Historical evaluation. See the [current release](../RELEASE.md) for the 24 typeset PDFs, question bank and latest model tests.

# Arabic study collection

The current [24-book release](../REVIEW_24.md) adds 14 works to the pilot below. Use the [public reading room](https://midad-reading-room.zyadbarghout.chatgpt.site/) or start Midad locally at [Study editions](http://localhost:4173/#prototype). The [prepared archive](../artifacts/midad-24-book-study-corpus.zip) contains the study PDFs and transcriptions. See [the full manifest](corpus.json) for sources. The original ten-book measurements follow for comparison.

# Ten-book reading and quiz prototype

Assessment: 9 December 2026. A local content and progress prototype is feasible. Automatically publishing trustworthy comprehension questions is not yet demonstrated.

## Try it

Run `Start-Midad.cmd`, then open **http://localhost:4173/#prototype**. Sign in, choose **Add the ten study books**, open a book and mark some pages studied. **Quiz my studied pages** opens Review with that book and progress selected. Start with one question. Inspect the question, marked answer and original passage before checking the review box and starting the quiz.

For the measured demonstration, use Riyad al-Salihin study pages **2 and 5**, then request one multiple-choice question. Other pages can produce a safely rejected draft: an initial browser attempt on pages 1 and 3 returned a source-answer mismatch. The corpus is available as [a local archive with PDFs, page text, source files and attribution](../artifacts/midad-ten-book-study-corpus.zip).

Opening or scrolling to a page does not mark it studied. The progress request contains the explicit studied page numbers. Retrieval stays inside that book, those pages and the signed-in account. A missing focus match stops generation. With a focus, retrieval uses Arabic-normalized BM25; without one, it samples up to four studied pages evenly. Each retrieved excerpt is limited to 1,400 characters, so a quiz does not cover every word studied.

The prepared PDFs and extracted page text are in `.midad-data/study-corpus/pdfs/` and `pages/`. [corpus.json](corpus.json) pins the exact upstream files, source metadata, commit and SHA-256 hashes. `report.json` in that corpus directory records the PDF/text hashes and page checks. Existing scans and personal libraries remain separate. This pilot runs locally; it has not been published to the hosted website.

On this machine another application occupies service port 8000. The running demo uses 8001 behind the same localhost:4173 address. To restart with that port:

```powershell
$env:MIDAD_SERVICE_PORT='8001'
powershell -ExecutionPolicy Bypass -File tools/start.ps1
```

## Ten complete digital study editions

| Work | Study PDF pages | Normalized words |
| --- | ---: | ---: |
| رياض الصالحين — Riyad al-Salihin | 278 | 126,553 |
| الموطأ — al-Muwatta | 384 | 155,627 |
| الأدب المفرد — al-Adab al-Mufrad | 167 | 79,691 |
| عمدة الأحكام — Umdat al-Ahkam | 68 | 26,352 |
| بلوغ المرام — Bulugh al-Maram | 149 | 56,672 |
| مختصر القدوري — Mukhtasar al-Quduri | 95 | 42,722 |
| عمدة الفقه — Umdat al-Fiqh | 64 | 29,424 |
| بداية المجتهد ونهاية المقتصد — Bidayat al-Mujtahid | 660 | 306,426 |
| السيرة النبوية لابن هشام — Ibn Hisham's Sira | 621 | 281,440 |
| قصص الأنبياء — Ibn Kathir's Qisas al-Anbiya | 388 | 171,272 |
| **Total** | **2,874** | **1,276,179** |

These are full digital transcriptions of works selected from the existing core collection, typeset into new study PDFs. They are not OCR replacements with the original scans' pagination. The starting collection contained 31 scan PDFs: all 155 sampled pages had no embedded text. See [the source audit](../artifacts/corpus-source-audit.json).

The builder removes OpenITI metadata, structural tags and explicitly marked editor sections, then typesets the retained body. It extracts the actual PDF glyph runs and checks **every page and the complete book** against that retained transcription. All ten pass an exact comparison after NFKC normalization, removal of combining marks, and splitting into letters and numbers in order. Punctuation, diacritics, whitespace, layout and scholarly accuracy are outside that metric. Source files are retained for inspection.

The parser understands the glyph runs emitted by this builder. Generic PDF.js/PDFium extraction reordered some Arabic words, numbers and parentheses in experiments; arbitrary Arabic PDFs still need a separate quality gate. The application imports the checked extracted page text rather than re-running those generic extractors. Source page markers are retained where valid; zero or absent markers stay unknown. Several editions, particularly Muwatta, Bulugh and Umdat al-Ahkam, lack usable original page references for much of the text. Use **study PDF page** citations consistently.

## Evidence and limits

[The live ten-book evaluation](../artifacts/study-prototype-validation.json) records real imports, studied-page retrieval, no-evidence refusals, local Gemma outputs, rejected generations and request times. It uses a disposable library, not private account data. A successful response means the mechanical checks passed; it is not a score for scholarly or educational quality.

Final run, one question per book with `gemma3:4b`: **10/10 imports and scoped retrieval checks passed; 6/10 drafts passed the mechanical evidence checks; 4/10 were rejected because the answer was absent from its selected source.** Median request time was **8.28 seconds**, range **7.62–8.72 seconds** on this laptop. Accepted books were Riyad, Umdat al-Ahkam, Bulugh, Umdat al-Fiqh, Ibn Hisham and Qisas al-Anbiya. These are ten observations with a tuned prompt, not a held-out accuracy estimate. An earlier, less constrained prompt accepted 8/10 but produced several copied passages instead of meaningful questions; accepting more output did not make it reliable.

Earlier runs exposed fabricated quotations, wrong model-supplied answer indices, copied passages used as questions, incomplete answers and repeated distractors. Those runs are retained in `artifacts/study-prototype-model-*-before.json`. Multiple-choice generation now selects a source ID and a short literal answer; the server attaches the original retrieved passage, checks the answer exists as whole words, rejects duplicate alternatives, and computes the correct answer position itself. Unsupported drafts return an error. All generated cards remain unchecked. Recall questions and book answers still require exact quotation validation.

The final prompt asks a short, specific question about one explicit fact. This improves the format but does not prove that the question follows from its citation or that every distractor is false. No expert has graded this corpus or the generated questions, and no statistically meaningful accuracy rate has been established. A repeatable evaluation with a held-out, expert-written question set is the next gate.

Verification: **71 JavaScript tests and 82 Python tests passed**, alongside the existing workflow/reliability browser suites and the [live ten-book browser flow](../artifacts/study-prototype-browser.json). The browser flow checked import, explicit progress, live generation, manual review, scoring and 390/320-pixel layouts. Local and hosted builds passed; no deployment or physical-device checks were performed.

| Gate | Current evidence | Needed before a broader product |
| --- | --- | --- |
| Ten parseable editions | All 2,874 pages pass the defined normalized word comparison | Proofread representative difficult pages against authoritative editions; expand independently |
| Reading scope | Account/book boundaries, explicit studied pages and no-evidence refusal exercised | Evaluate larger reading histories and chapter coverage |
| Question grounding | Literal answers and original passages checked; invalid output rejected | Expert assessment of entailment, ambiguity and distractors |
| Arabic retrieval | Lexical BM25 works within studied pages | Measure paraphrases, morphology and cross-language queries before adding embeddings |
| Source authority | Pinned files, hashes, issue metadata and original-reference gaps visible | Review all editions; Umdat al-Ahkam has no recorded upstream review |
| Rights | Attributed OpenITI material under CC BY-NC-SA 4.0 | Resolve commercial licensing before a commercial release |
| Operations | Local model and laptop browser exercised | Multi-user hosting, queueing, capacity and native devices remain unmeasured |

Recommendation: continue with a small, human-reviewed study pilot. Do not treat free-form AI quizzes as automatically trustworthy or treat the original scan/OCR problem as solved.

## Rebuild and verify

The corpus is generated outside the web bundle. The existing document environment supplies FastAPI and the pinned pypdf dependency. Install the optional typesetting packages, then build:

```powershell
.\.venv-voice\Scripts\python.exe -m pip install --target .tools/corpus-python -r prototype/requirements.txt
.\.venv-voice\Scripts\python.exe tools/prepare-study-corpus.py
.\.venv-voice\Scripts\python.exe tools/verify-study-prototype.py
.\.venv-voice\Scripts\python.exe tests/study_prototype_browser.py
```

The first build downloads the pinned OpenITI text/metadata files and rejects hash mismatches. Windows Arial is used locally; another machine must supply an Arabic TrueType font with `--font` and appropriate font permissions. `--book riyad` rebuilds only that book. `MIDAD_STUDY_CORPUS_DIR` can point the service and validation tools at an existing prepared corpus. The corpus is not bundled into the application source packages or Docker image; make it available in the runtime data directory.

`verify-study-prototype.py` uses the real local Ollama model and overwrites its evaluation report. Run it after starting Ollama with `gemma3:4b` installed. It exercises one question per book, not a production benchmark. The browser check imports all ten editions into a disposable account, marks pages 2 and 5 studied, visits page 6, and verifies that the generated quiz excludes that merely visited page. It also checks the review gate, scoring and small-screen layout.

Regression commands:

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/workflows_browser.py
.\.venv-voice\Scripts\python.exe tests/reliability_browser.py
.\.tools\node.exe tools/build-beta.mjs --package
```

## Attribution and adaptations

Transcriptions and metadata: **OpenITI RELEASE 2025.1.9**, commit `cfc4157a3cf2054c0888f133970a4eaa3e22e58c`; individual version IDs, original edition metadata and file paths are in [corpus.json](corpus.json). Source links resolve as `https://github.com/OpenITI/RELEASE/blob/<revision>/<path>` using those exact fields. See [OpenITI documentation](https://openiti.org/documentation/) and [copyright guidance](https://openiti.org/docs/Copyright_Questions.html).

Source-derived study PDFs and page-text adaptations are provided under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Midad's adaptations remove corpus markup/editor sections, reflow and typeset the text, extract glyph runs, and assign new study pagination; they have not been independently proofread. Credit the named authors, source editions and OpenITI, preserve this attribution and license, and identify subsequent changes when redistributing these adaptations. The builder's use of a local system font does not grant permission to redistribute that font file.
