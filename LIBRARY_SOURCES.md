# Islamic book discovery and reading/listening

Implemented and checked on 22 October 2026. Open [Discover books](http://localhost:4173/#discover) in the running local app.

The later [Islamic collection and local account update](CORE_COLLECTION.md) adds 18 selected works in 31 prepared PDFs, pinned IslamHouse supplements, separate account libraries and account study synchronization. The six-edition starter shelf described below remains available alongside the larger essential collection.

## Source choice

**NYU Arabic Collections Online (ACO) is the primary PDF provider.** Its catalogue spans Arabic subjects, including Islamic studies. University-supplied scans, individual edition metadata, a source public-domain statement, smaller/high-resolution PDFs and documented discovery APIs make it a useful basis for this app. The collection reported 17,698 volumes when checked; these are Arabic volumes across disciplines, not 17,698 exclusively Islamic titles. [Collection description](https://aco.dlib.nyu.edu/about), [official API documentation](https://sites.dlib.nyu.edu/viewer/api/v1/image).

| Source | Role in Midad | Reason / boundary |
| --- | --- | --- |
| [Arabic Collections Online](https://aco.dlib.nyu.edu/) | Integrated search, edition details and PDF import | Institutional records, source rights statement and downloadable original scans. Historical typography and marginalia can be difficult; inspect the edition and review OCR. |
| [Waqfeya](https://waqfeya.net/) | Secondary source link in Discover | Broad Islamic PDF catalogue. This review did not establish reuse permission for every edition, so it is not an automatic redistribution/import backend. |
| [Shamela](https://shamela.ws/) | Secondary source link for text/reference work | Useful searchable Arabic text and bibliographic descriptions; a text edition is not necessarily the same edition as a scan. |
| [OpenITI](https://openiti.org/) | Complementary research/text source link | Useful machine-readable Islamicate material; not selected as the primary downloadable-PDF catalogue. |

No provider credentials or unofficial scraping service is required. ACO's collection public-domain classification is retained as the source's statement; it is not a new scholarly or universal legal certification by Midad.

## What is integrated

- **Discover books:** Arabic/English title, author and subject search; topic shortcuts; paginated results; source covers; original source links.
- **Edition details:** page count, library, authorship, publisher/date, source rights, and download size/quality before adding a PDF.
- **Add to my library:** downloads a real PDF, checks file limits and PDF validity, retains source metadata, deduplicates by hash, and opens it in the normal reader. Duplicate import preserves title changes and page corrections.
- **Source retention:** provenance is stored in SQLite, returned with document metadata, shown in the reader and included in the PDF library ZIP. Browser notes/progress remain in the existing separate study JSON backup.
- **Six starter editions:** a dated metadata snapshot plus local source thumbnails, visible even when live discovery is unavailable. Live search responses are cached for one hour; source metadata for one day; a failed provider request may show explicitly marked saved results. This is not a full mirrored catalogue.
- **PDF choice:** smaller and high-resolution files are offered when provided; the existing 100 MB and 1,000-page reader limits apply. Imports do not silently launch hours of OCR. Use Extract book text when ready.

The source API is queried using literal search terms and fixed collection filters. Import accepts an ACO edition ID and quality, not an arbitrary URL. Only the expected HTTPS provider download address is accepted; redirects are restricted. Size limits, incomplete declared-length downloads, edition identity and the source public-domain statement are checked before import. Originals remain unchanged.

One real book was added to this workspace's library: **طراز البيقونية في علم مصطلح الحديث**, 24 pages, 1,971,486 bytes, supplied by the American University of Beirut through ACO. [Original edition](https://sites.dlib.nyu.edu/viewer/books/aub_aco000964/1). The imported file is in the local library, not bundled into a newly published website.

## Reading and listening changes

The additional interactions adapt documented [Hoopla listening patterns](https://theloop.hoopladigital.com/articles/audiobooks/top-features-and-benefits-of-hoopla-audiobooks/) and [discovery organization](https://theloop.hoopladigital.com/support/articles/basics/how-to-find-content-in-your-online-library-hoopla/). No Hoopla code or content was copied.

- **My books / Discover books / Study excerpts** separate owned/imported material, finding books and editorial exercises. The personal upload form is collapsed under Add your own PDF.
- **Read / Read & listen / Study & notes** give the PDF reader explicit workspace choices. Read expands the scan; Read & listen shows listening tools alongside it; Study retains annotation tools.
- **Compact player:** playback/pause, back 15 seconds, forward 30 seconds, seek, elapsed/duration and source context remain available while reading and turning pages.
- **Human recording versus page narration:** the source is explicit. Al-Ajurrumiyyah's existing human recording follows another edition and is independently navigated; it is not page synchronized.
- **Listen to this page:** loads the current extracted/transcribed text, splits it into bounded passages and generates them sequentially. The active passage appears beside the original on desktop. Optional Continue to the next page turns and narrates the following page. Manual page navigation disables automatic continuation to prevent an unexpected jump back.
- **Stop and source switching:** stop cancels pending generation and pauses narration; a listener can switch back to the recorded audiobook. Missing page text and synthesis errors are explicit.

Highlighting is at passage boundaries, not word timing or forced alignment. Narration reads the stored text; OCR errors become narration errors. Reviewed text is labeled separately. VoiceTut's classical Arabic pronunciation still needs assessment. The compact player lives within the open book; cross-route/global background playback and native lock-screen controls remain future work. An active timer continues to apply to the recorded audiobook, not generated page narration.

Local generation is the default. Choosing the existing hosted VoiceTut option sends the passages being generated to that service; its existing disclosure and limits remain in place. Generated audio is cached for replay in the browser that requested it.

## Verification and artifacts

Validated: **39 Node tests, 23 Python service/document tests**, and five Chrome suites for this update: app smoke, reader experience, document workflows, Hoopla feature checks, and the new catalogue/read-listen suite. Tests cover actual live search/pagination, a real source PDF import, source retention/deduplication, invalid provider URLs/redirects, stale-cache behavior, incomplete downloads, actual upload/OCR/correction/export/offline workflows, recording continuity, narration order/highlighting/page continuation, and 390/320px layouts.

The sequencing test uses a deterministic audio fixture. A separate check generated **16.35 seconds of actual local VoiceTut audio from the current page-10 text**, then verified cached replay. This confirmed operation, not transcription or pronunciation accuracy. Artifacts: `artifacts/readalong-live.wav`, `artifacts/readalong-live.json`, `artifacts/readalong-real-desktop.png`, `artifacts/readalong-real-mobile.png`. UI previews: `artifacts/discover-desktop.png`, `artifacts/discover-mobile.png`, `artifacts/read-listen-desktop.png`, `artifacts/read-listen-mobile.png`.

The existing background OCR job was paused at a page boundary for the service restart, then resumed. Its saved text and corrections were retained. The local metadata snapshot taken before the change is `.tools/library-before-catalog.sqlite3`.

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p "*_test.py"
.\.venv-voice\Scripts\python.exe tests/catalog_readlisten_browser.py
.\.tools\node.exe tools/build-beta.mjs --package
```

Refresh the starter shelf and source thumbnails with `.\.venv-voice\Scripts\python.exe tools/refresh-catalog.py`, then rebuild. The tool uses a temporary metadata store and does not touch the user's library. The running local document service is required for live search/import; static hosting alone provides only the starter snapshot and static reader assets. No site was published or native build produced.
