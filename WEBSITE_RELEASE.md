# Midad website release

Updated 27 October 2026. This release adds a hosted application to the existing local/Docker edition. The selected Site is `appgprj_6ad557b4637881919937cf508aa5e0e5`. Its existing owner-only audience is preserved. The deployment result supplies the live URL; sign in with the same ChatGPT account to test it.

## Available features and capacity

| Feature | Website behavior | Capacity / boundary |
| --- | --- | --- |
| Accounts | ChatGPT sign-in, private libraries, device-independent saved study data, sign-out and data deletion. | No separate Midad password. Site access remains private to its owner. Concurrent study changes show a choice of which copy to keep. |
| PDF library | Upload, deduplicate, rename, download, remove, browse and resume PDF books. Originals stay unchanged. | 25 MB and 1,000 pages per PDF; 100 books / 1 GB of PDFs per account. Encrypted/password-protected PDFs are not supported by the upload checker. |
| PDF marking | Select native PDF words or recognize a scan and select detected words; highlight, underline, change appearance, link notes, remove and undo. | Marks sync as Midad study data. They are not embedded in downloaded original PDFs. Precise character selection depends on OCR/layout quality. |
| Recognition | Embedded PDF text first; Arabic/English Tesseract.js recognition on the reader's device with stored normalized word positions. Page corrections, reviewed flags and prior versions persist online. | Initial recognition downloads its engine/languages. Whole-book recognition continues while this tab stays open; resume from saved pages after closure. Each page has a two-minute recognition budget. Historical Arabic needs review; Mac-equivalent accuracy is not established. |
| Listening | Installed device voices, a selectable system voice, explicit consent for online system voices, available recorded audio, and optional hosted VoiceTut. Pause/resume and followed passages work. | Device voices need the relevant language installed. Online system voices may send text to the operating-system provider. Hosted VoiceTut sends selected text to its author's Hugging Face service, has variable queues, and is limited to six passages/minute per running instance. Device speech has no downloadable audio or seeking. |
| Discovery | Search NYU ACO and Open Library, inspect source/edition/rights and privately import supported source PDFs. | Open Library records do not guarantee a free PDF. Source availability varies. Downloads must fit the website PDF limit. No private desktop collection or downloaded provider books are publicly redistributed. |
| Search | Search recognized/corrected text across the account, with Arabic normalization, word/phrase/prefix matching and checked-page filters. | Pages awaiting recognition are not searchable. Saved text supports offline fallback. |
| Study | Notes, drafts, bookmarks, reading history, passage quizzes, source-linked flashcards and scheduled revision. | Quotation questions and manually checked cards work without a language model. AI answer/question generation is hidden on this hosted edition because no model service is configured. |
| Offline | Installable web app shell; explicitly downloaded books, text, recordings and generated audio can reopen offline. | First sign-in and downloads need a connection. Browser storage may be evicted. Offline changes sync later; conflicts remain visible. |
| Recovery | Download a complete library ZIP containing original PDFs, text, geometry, correction history and synced study data; restore through Account. Settings also exports/imports study JSON. | Restore into an empty library or resume the same backup. Existing saved page work is retained. Keep the tab open. Website ZIPs are supported; the desktop SQLite ZIP is a different format. Restore currently bounds each archive member to 30 MB and 100 historical revisions per page. |

## Hosting and source

The hosted source lives in `sites/midad-beta`. It preserves the Sites/Vinext integration, uses platform-owned identity, D1 records and private R2 objects, and serves the existing web app. Database schema is in `db/schema.ts`; its generated migration is tracked under `drizzle/`. The dependency lockfile is included. Hosted source and archives exclude local environments, `.midad-data`, model weights, credentials and test runtime storage.

The reusable web application remains under `www/`. `tools/build-beta.mjs --package` copies it into the Site's `public/` directory and updates the offline version. Build and publish the Site through the Sites skill. The Docker edition remains separately available through [DEPLOYMENT.md](DEPLOYMENT.md); it retains server OCR/local-model integration and its separate password accounts.

Recognition assets are self-hosted, versioned and accompanied by `www/vendor/tesseract/SOURCES.json`; their package archives were checked against registry integrity values. Recognition assets download on first use and are cached separately, so installing the basic app does not download every engine variant. See the [Tesseract.js documentation](https://github.com/naptha/tesseract.js/tree/master/docs) and [Cloudflare static asset header documentation](https://developers.cloudflare.com/workers/static-assets/headers/).

## Validation

- 65 JavaScript tests and 74 Python tests pass, including account ownership, API errors, study revision conflicts, protected corrections, byte ranges and data deletion.
- The real hosted application passes browser checks in development and the built Worker preview: PDF upload/rendering, browser OCR, word selection, persistent highlights, corrections, search, two-device notes/library sync, streaming ZIP integrity and complete restore.
- The production service worker was installed and a saved private PDF, reviewed text and highlights reopened after disabling the network. A static-host redirect issue found during that check was fixed.
- A real historical Arabic page produced stored OCR positions; this checks operation, not transcription accuracy. A selected Islamic book imported from its actual source into the private test library.
- Fresh hosted VoiceTut returned an 86,444-byte WAV in 3.56 seconds during a live check. This is one measurement, not a latency/pronunciation guarantee. Device voice lifecycle tests use voice fixtures.

The local Sites previews use disposable developer data and local sign-in fixtures; they are not the published account database. Physical iPhone/Android behavior, accessibility with a screen reader, sustained multi-user load and difficult-edition OCR accuracy still need reader testing. Published access is enforced by Sites; the deployment workflow verifies publication. No user private library has been uploaded to production automatically.

## Next improvements

1. Benchmark recognition and pronunciation against manually checked pages from the editions readers use, then choose a stronger optional engine where it helps.
2. Export standard annotated PDFs so highlights can travel to Preview and other readers.
3. Merge independent study changes across devices instead of choosing between complete copies.
4. Expand backup import to larger text archives and the desktop SQLite format; add scheduled off-site recovery checks.
5. Configure and evaluate a hosted model for supported book answers and quiz drafts before enabling those controls.
6. Validate physical phones, screen readers, storage pressure and long reading sessions. Native Android/iOS releases remain a separate build/signing/device-testing milestone.
