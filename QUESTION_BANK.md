# Additional Arabic practice bank

Open [بنك الأسئلة](https://midad-reading-room.zyadbarghout.chatgpt.site/#practice) or run `node tools/serve.mjs` and open [the local question bank](http://127.0.0.1:4173/reading-room/#practice). Choose a book, then browse by **الفصول** or **الصفحات**. The search field matches questions and chapter titles within that book. Expand any question to read its source or choose **ابدأ الاختبار** to practice first.

During a quiz, the numbered buttons let you move between questions. Draft answers last until you leave the quiz. Choose **عرض الشاهد** to compare your answer with the cited passage. Choose **أحتاج إلى مراجعة** to revisit the question. Feedback under **ملاحظة على السؤال** is stored in this browser and included in notebook exports.

## Coverage

In **الصفحات**, enter one page or an inclusive range such as [27–30 in Riyad](https://midad-reading-room.zyadbarghout.chatgpt.site/#pages/riyad/pdf27-30). PDF numbering includes the cover. Only questions with a single-page match in that range appear, including matching chapter questions. Counts vary. Switch to **طبعة الدراسة** for all four exercises per study page.

**اقرأ المزيد** opens the matching scan with a temporary highlight. The overlay uses page-relative rectangles and stays separate from personal annotations. Unmatched study or chapter questions link to the study PDF. OCR can miss passages or misidentify similar text. These matches have not had expert review.

To refresh the index, place each original PDF from `reading-room/scans.json` in `.tools/print-source/<id>_ocr.pdf` and run `uv run --with pymupdf --with rapidfuzz python tools/index-answers.py`. The script checks source hashes, compares normalized quotations to OCR, checks both boundaries and skips uncertain matches. Rebuild after changing quotes, question ordering or PDF sources. Only page numbers and rectangles in ten-thousandths of the page are published.

| Scope | New questions | How they are used |
| --- | ---: | --- |
| 3,235 study pages across 24 books | 12,940 | Four extra questions per page, in addition to the three original comprehension questions and four multiple-choice exercises |
| 363 chapters and study units | 733 | Two or three questions written specifically for each unit |
| Total | 13,673 | Each chapter round also draws from the page bank to reach five questions. Those references count only once in the total. |

Page references use the [study editions](reading-room/collection.json). Scan links use the reader’s existing approximate mapping. Some texts have many short chapters on one study page, shared boundary pages, or few explicit divisions. The chapter lists group related sections and use editorial titles in those cases. A page may include material from an adjacent unit.

## Sources and method

All questions are Arabic drafts for self-assessment. The [Nawawi exam](https://www.almotaqeen.net/mak/play.php?catsmktba=234) and [analytical question index](https://d1.islamhouse.com/data/ar/ih_books/single4/ar_Index_for_Forty_Nawawi_Hadith.pdf#page=151) illustrate prompts asking for evidence, explanations and lessons. [Al-Waraqat in questions and answers](https://almukaimi.com/archives/3630) illustrates the use of definitions and distinctions. The bank uses those formats with evidence from Midad’s own editions. No online answer keys were imported.

| Subject group | Units | Dedicated questions | Sources and limitations |
| --- | ---: | ---: | --- |
| Hadith collections | 140 | 286 | [Hadith teaching and quiz references](tools/chapter-hadith.md) |
| History and fiqh | 144 | 289 | [History and fiqh references](tools/chapter-history.md) |
| Short texts, ethics and study manuals | 79 | 158 | [Text and teaching references](tools/chapter-texts.md) |

Where a title-specific quiz could not be verified, the drafts draw on teaching material or a related subject’s assessment format. The chapter questions were individually drafted using the local texts. Of the additional page questions, 98 were individually drafted, including questions for short endings. The remaining 12,842 use [Arabic patterns](tools/page-practice.mjs) that locate a passage, for example a question followed by a response, a contrast between opinions, or an exception. The builder selects different cues across the page. These prompts can repeat a style, clip a phrase, or miss a qualification. Exact quotation checks cannot establish meaning, authenticity, or the correctness of an interpretation. All items await expert review.

## Updating the bank

Each [practice file](reading-room/practice) is a static per-book JSON object with draft status, page rows and chapters. A page row is indexed by study page minus one. Chapter ranges are inclusive. Each chapter contains its own questions and a list of IDs pointing to page questions. IDs are derived from book, page, type and prompt. Reordering keeps feedback attached to the same question. Replacing the prompt gives it a new ID.

1. For a page-specific edit, use [practice-edits.mjs](tools/practice-edits.mjs). Specify the prompt and the literal opening and closing fragments of its evidence. For a chapter edit, use [hadith](tools/chapter-hadith.mjs), [history and fiqh](tools/chapter-history.mjs), or [other study texts](tools/chapter-texts.mjs).
2. Run `node tools/build-practice.mjs` to regenerate the JSON. Direct changes to generated files will be overwritten.
3. Run `node tools/build-practice.mjs --check` and `node --test tests/reading-room.test.mjs` to check reproducibility, distinct prompts, complete unit ranges, question references and exact same-page excerpts.
4. For browser checks, run `python tests/reading_room_browser.py http://127.0.0.1:4173/reading-room/` with the local server running, Chrome and Python Playwright installed. The reading-room release builder also checks the bank before copying it into the static distribution.

The study texts and adapted exercises follow the collection’s [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) terms.
