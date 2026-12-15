# Bundled media and third-party provenance

Source records checked 2026-10-19. Files are unmodified source downloads. Cover thumbnails are derived from the first PDF page using PDF.js; they are not invented manuscript illustrations. Hashes are in [asset-manifest.json](./www/asset-manifest.json).

## Al-Ajurrumiyyah · 1866

- Author: Muhammad ibn Muhammad Ibn Ajurrum.
- Edition: al-Jaza'ir, 1283 AH / 1866; publisher unidentified in catalogue.
- Complete scan: **38 pages**, 2,812,778 bytes.
- Local file: `www/assets/books/ajurrumiyya-1866.pdf`.
- [Source metadata and rights statement](https://sites.dlib.nyu.edu/viewer/books/columbia_aco003142/1).
- [Original low-resolution PDF](https://mc.dlib.nyu.edu/files/books/columbia_aco003142/columbia_aco003142_lo.pdf).
- Credit: Columbia University Libraries / NYU Arabic Collections Online. NYU identifies these materials as public domain; the catalogue has a takedown pathway.

## Al-Dimyati on Al-Waraqat · 1315 AH

- Arabic title: حاشية الدمياطي على شرح الورقات.
- Author: Ahmad al-Dimyati, with al-Mahalli's commentary in the margins.
- Edition: Al-Matba'ah al-Maymaniyyah, Egypt, 1315 AH (1897–1898).
- Complete scan: **24 pages**, 2,487,364 bytes.
- Local file: `www/assets/books/dimyati-waraqat-1315.pdf`.
- [Arabic Wikisource metadata and public-domain notice](https://ar.wikisource.org/wiki/ملف:حاشية_الدمياطي_على_شرح_الورقات.pdf).
- [Original PDF](https://upload.wikimedia.org/wikisource/ar/f/f7/حاشية_الدمياطي_على_شرح_الورقات.pdf).
- This is the commentary edition, not a standalone printing of the Al-Waraqat matn. No recording is bundled for this edition.

## Actual Arabic narration · Al-Ajurrumiyyah

- Reader: **Nicholas James Bridgewater**. LibriVox, 2013. These are human recordings, not synthetic or cloned voices.
- [LibriVox catalogue](https://librivox.org/al-adjrumiieh-by-abdillah-muhammad-ibn-ajurrum-al-sinhaji/).
- [Internet Archive item and CC0 declaration](https://archive.org/details/aladjrumiieh_1307_librivox).
- [LibriVox public-domain policy](https://wiki.librivox.org/index.php/Copyright_and_Public_Domain).
- Chapter audio follows the 1852 Perowne source edition. It must not be advertised as synchronized to the 1866 PDF. No new pronunciation/scholarly certification is claimed.

| Local file | Original Arabic track |
| --- | --- |
| `www/assets/audio/ajurrumiyya-1.mp3` | [Chapters 1–8](https://archive.org/download/aladjrumiieh_1307_librivox/aladjrumiieh_04_alsinhaji_64kb.mp3) |
| `www/assets/audio/ajurrumiyya-2.mp3` | [Chapters 9–16](https://archive.org/download/aladjrumiieh_1307_librivox/aladjrumiieh_05_alsinhaji_64kb.mp3) |
| `www/assets/audio/ajurrumiyya-3.mp3` | [Chapters 17–26](https://archive.org/download/aladjrumiieh_1307_librivox/aladjrumiieh_06_alsinhaji_64kb.mp3) |

## ACO starter catalogue thumbnails

Added 2026-10-22. `www/assets/catalog/*.jpg` contains original first-page thumbnails served by NYU's IIIF image API for `aub_aco000964`, `columbia_aco003142`, `columbia_aco000354`, `princeton_aco001081`, `columbia_aco003569`, and `columbia_aco001018`. Source URLs follow `https://sites.dlib.nyu.edu/viewer/api/image/books/{edition}/1/full/240,/0/default.jpg`. Metadata, providers, source links and rights statements are recorded in `www/catalog-seed.json`. These are actual source scans, not generated covers. `tools/refresh-catalog.py` refreshes their metadata and integrity records without changing the user's library.

The Bayquniyyah commentary PDF from `aub_aco000964` was imported into the local document service (24 pages, 1,971,486 bytes); it is not added as a static bundled PDF. See [LIBRARY_SOURCES.md](LIBRARY_SOURCES.md).

## PDF.js provenance

Mozilla PDF.js **6.4.299**, Apache-2.0. Vendored build, worker, character maps, standard fonts and WASM assets are in `www/vendor/pdfjs/`; licenses are retained. [Official documentation](https://mozilla.github.io/pdf.js/getting_started/) and [source](https://github.com/mozilla/pdf.js).

The npm distribution tarball integrity was verified against the registry's SHA-512 before extraction: `sha512-AVl138zALtfaAPvADulE0PZThbYzCBS79nL4pOSL/6Sm/4AH5A21BD9VHt97OlCuzJuCpmeZtAtkinisF4Vb1g==`.
