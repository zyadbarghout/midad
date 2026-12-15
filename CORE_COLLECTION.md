# Islamic collection and local accounts

Verified on 22 October 2026: **18 selected works, 31 original PDFs, 15,797 scan pages, 1,647,590,389 bytes** (1.53 GiB). This is a starting selection reflecting the requested subjects and examples, not an exhaustive or universally ranked canon.

| Subject | Work | PDFs | Coverage |
| --- | --- | ---: | --- |
| حديث | الأربعون النووية — النووي | 1 | Short text, Dar al-Salam; 32 scan pages |
| حديث | رياض الصالحين — النووي | 1 | Complete source scan, AUB |
| حديث | صحيح البخاري — البخاري | 1 | IslamHouse edition; 1,672 scan pages |
| حديث | صحيح مسلم — مسلم بن الحجاج | 2 | Two-volume source edition, Columbia |
| حديث | الموطأ — مالك بن أنس | 1 | Columbia source edition |
| حديث | بلوغ المرام من أدلة الأحكام — ابن حجر | 1 | Columbia source edition |
| حديث | عمدة الأحكام — عبد الغني المقدسي | 1 | Columbia source edition |
| حديث | الأدب المفرد — البخاري | 1 | AUB source edition |
| فقه | الفقه على المذاهب الأربعة — عبد الرحمن الجزيري | 3 | **Partial: volumes 1–3, not the complete five-volume set** |
| فقه | بداية المجتهد ونهاية المقتصد — ابن رشد | 1 | Both parts in one 824-page AUC scan |
| فقه | مختصر القدوري — القدوري | 1 | Hanafi primer, Columbia |
| فقه | عمدة الفقه — ابن قدامة | 1 | Hanbali primer, Columbia |
| السيرة | السيرة النبوية لابن هشام | 4 | Four-volume AUB source edition |
| السيرة | مختصر الشمائل المحمدية | 1 | An abridgment; Princeton |
| قصص الأنبياء | قصص الأنبياء — ابن كثير | 1 | IslamHouse edition; 747 scan pages |
| قصص الأنبياء | قصص الأنبياء — عبد الوهاب النجار | 1 | A separate work by al-Najjar, Columbia |
| الصحابة | أسد الغابة في معرفة الصحابة — ابن الأثير | 5 | Cornell five-volume source edition |
| الصحابة | الإصابة في تمييز الصحابة — ابن حجر | 4 | Parts 1–8 bound in four files, Columbia |

Exact edition IDs, source URLs and coverage are in [www/essential-books.json](www/essential-books.json). Prepared metadata and original cover thumbnails are in `www/core-library.json` and `www/assets/core/`. [artifacts/core-library-downloads.json](artifacts/core-library-downloads.json) records byte counts, page counts and SHA-256 hashes. Every listed file was successfully downloaded and parsed.

## Sources

[NYU Arabic Collections Online](https://aco.dlib.nyu.edu/about) is the primary searchable source. Its [viewer API](https://sites.dlib.nyu.edu/viewer/api/v1/books/aub_aco000277) supplies edition metadata, rights statements and PDF qualities. Import checks collection membership, exact identifiers, supported public-domain statements and provider download hosts/redirects. Search accepts Arabic and English titles, authors and subjects. ACO includes broader Arabic scholarship; results are not an editorial endorsement.

IslamHouse supplies the exact short [Forty Nawawi Hadith](https://islamhouse.com/ar/books/5271/), [Sahih al-Bukhari](https://islamhouse.com/ar/books/72992/) and [Ibn Kathir's Stories of the Prophets](https://islamhouse.com/ar/books/2430/). These are publisher-offered free downloads, **not a claim of public-domain status or unrestricted redistribution**. Only these pinned external records are accepted. Source attribution and rights remain in the imported document and library backup. No reverse engineering was needed.

Originals live in `.midad-data/collection/originals/`, outside the static web root. Import copies a prepared original into the signed-in account without modifying it or contacting the provider again. Exact duplicates preserve corrections and title edits. These PDFs are not automatically bundled into a hosted static build. Another installation can download editions from their providers or prepare the collection with:

```powershell
.\.venv-voice\Scripts\python.exe tools/prepare-core-library.py
```

Normal uploads and broader live-search imports retain the 100 MiB/1,000-page limits. Only the curated edition IDs can use 256 MiB/10,000 pages, needed for the complete Ibn Rushd scan and Bukhari edition. Downloads remain bounded and PDFs are parsed before import.

## Reading and listening

Create an account in **My account** (`/#account`), then open **Discover books** (`/#discover`). Filter by subject, inspect coverage, and add a book or all available volumes. Offline saving is checked by default for signed-in users. The first account can copy the existing shared library and this browser's study data; originals remain intact. Later accounts start separately.

Books, extracted text, corrections and revisions belong to the account. Notes, highlights, favorites, drafts, bookmarks and reading/listening progress save on the device and synchronize to the local account service. Library shelves and the existing Read / Read & listen / Study & notes workspace remain integrated.

Use **Extraction & exports** to extract text/OCR and check it against the scan before narration. Read & listen supports sequential passages, active-passage highlighting and optional next-page continuation. Newly downloaded PDFs do not come with professionally recorded audiobooks or verified transcripts. Recorded audio is an edition-specific resource.

Save a book offline again after extraction/corrections to refresh its text snapshot. Cached generated narration replays offline; generating new local narration needs the running local model service. The app shell/covers cache automatically; the 1.53 GiB source collection is not automatically copied into browser storage. Failed offline saves are reported explicitly.

## Accounts and backups

Accounts live on this computer's Midad service, as requested; they are not cloud accounts. Passwords use unique salts and scrypt. Random sessions are stored as hashes and issued as HttpOnly/SameSite cookies. Documents use separate account directories/databases. Creating the first account enables sign-in requirements for the library API.

Browser study storage, document catalogs and media caches are separated by account. Account IDs reject stale requests; other open tabs reload when the account changes. Sign-out prevents active app access to account downloads, retaining them for the next sign-in. Offline reopening uses the last signed-in account. This does not protect against someone controlling the browser profile or filesystem.

Study saves use optimistic revisions. Conflicting device/service copies remain until the user chooses which copy to keep in My account. Notes are not automatically merged. Offline changes retry after connectivity returns. Legacy browser study data is archived locally before migration.

Retain both the **Library ZIP** (originals, text and revisions) and **Settings JSON** (study data). For complete account migration, back up `.midad-data` while the service is stopped, including `accounts.sqlite3`, `accounts/` and `collection/`. Email recovery, cloud deployment and guided complete backup restoration are not implemented.

## Validation

40 Node and 30 Python checks cover storage isolation, password/session behavior, document ownership, first-account migration, stale requests/revisions, origin restrictions, source limits, bounded downloads and existing reader/data behavior. `tests/account_library_browser.py` uses an isolated service, temporary users and a real Nawawi PDF for registration, import, sync, offline reading/notes, sign-out protection, separate accounts, restoration, multiple tabs and desktop/390/320-pixel layouts. No real workspace account was fabricated.

Existing smoke, document, reader, Hoopla-style features and catalog/read-listen browser suites cover continuing workflows. Evidence/screenshots are in `artifacts/`. Historical Arabic OCR still requires manual review; download validation and page counts do not certify transcription or religious accuracy.
