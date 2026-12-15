# Sources, copyright, TTS and recognizable voices

**This is a product due-diligence checklist, not legal advice.** Confirm licensing for the intended country, deployment model, and business model with rightsholders and counsel where appropriate.

## Classical literature and editions

Original ancient works may be public domain while modern editions, editorial introductions, translations, critical footnotes, scanned facsimiles, software, databases and audio retain distinct rights. Never assume that a PDF's public availability means commercial redistribution is permitted.

| Potential source | Use | Rights issue to resolve |
|---|---|---|
| OpenITI (`openiti.org`, `github.com/OpenITI/RELEASE`) | Machine-readable corpus, metadata, known versions | Corpus release is CC BY-NC-SA 4.0. Non-commercial and share-alike restrictions matter for commercial apps; check edition data separately. |
| Sunnah.com (`sunnah.com/developers`) | Hadith API/metadata, referencing canonical records | API key required; website explicitly disallows scraping and mass reproduction. Do not bulk copy the website. Obtain appropriate API/redistribution permission. |
| Al-Maktaba al-Shamela and related libraries | Broad catalogue of Islamic classical works | Trace the exact version and edition, publisher and digitization rights; no blanket rights assumed. |
| Wikisource | Publicly accessible historical excerpts with source history | Check the license and rights notices for each text and jurisdiction, even for public-domain originals. |
| Quran Foundation API | Quran text and licensed audio where authorized | Quran text must not be altered. API terms limit redistribution and derived materials. Check cache/audio/AI terms carefully. |
| Contemporary scholars / translators | Modern commentaries and translations | Written licensing is normally required. |

Sources checked during design:
- OpenITI documentation: https://github.com/OpenITI/documentation/blob/master/index.md
- OpenITI copyright policy: https://openiti.org/docs/Copyright_Questions.html
- Sunnah.com reproduction policy: https://sunnah.com/about
- Sunnah.com API: https://sunnah.com/developers
- Quran Foundation terms: https://api-docs.quran.com/legal/developer-terms/

## Voice and audio stack

1. **Prototype:** Browser `speechSynthesis` (no hosted synthesis bill). Actual language/voice availability varies with browser and device; it may fail to pronounce unvowelled classical Arabic correctly.
2. **Offline experimentation:** Meta MMS Arabic TTS (`facebook/mms-tts-ara`) can be evaluated but is **CC BY-NC 4.0** and not automatically available for commercial usage: https://huggingface.co/facebook/mms-tts-ara
3. **Arabic-focused model research:** `IbrahimSalah/Arabic-F5-TTS-v2` is listed as a **non-commercial research** model and requires fully diacritized input; commercial deployment needs permission: https://huggingface.co/IbrahimSalah/Arabic-F5-TTS-v2
4. **A possible commercially compatible research candidate:** `oddadmix/lahgtna-chatterbox-v1` is listed as MIT on its Hugging Face card, but verify the underlying model/data obligations, quality for fusha, deployment performance and commercial-use suitability before adopting: https://huggingface.co/oddadmix/lahgtna-chatterbox-v1
5. **Hosted commercial Arabic TTS:** Consider a licensed provider if on-device voices fail. Evaluate pronunciation of Qur'anic citations, hadith chains, names of narrators and fiqh terminology; costs should be compared per synthesized minute.

### Voices of influential scholars

Use recognizable voices only when permission/licensing is documented, or where a valid other legal basis has been verified. Living people should explicitly authorize their voices. A deceased person's voice can also have post-mortem or estate/other legal constraints depending on jurisdiction. Label the track **AI-synthesized**, identify the actual original *author* separately from the *reader/voice*, and **never** make it appear that a scholar spoke new content they did not actually say.

For example, ElevenLabs' current policy restricts unauthorized recognizable voice cloning; professional voice clones must be verified by the voice owner, who can then choose to share access. Sources:
- https://elevenlabs.io/use-policy
- https://help.elevenlabs.io/hc/en-us/articles/36842751624209-Can-I-create-a-Professional-Voice-Clone-of-someone-else-s-voice

Start with generic, high-quality, licensed narrators or commissioned professional readers. Distinctively recognizable scholars' synthetic voices should be a later, explicitly authorized feature, never a hidden launch dependency.

## Content ingest acceptance checklist

- [ ] Work and author IDs are correct.
- [ ] Legal permission for original work, edition/digitization, translation and display are recorded separately.
- [ ] Every structural unit has a stable reference with edition context and hash.
- [ ] Arabic text is compared with a reliable edition; OCR errors are fixed and logged.
- [ ] Search normalization never changes displayed canonical text.
- [ ] Fiqh passages are labeled with their school and historical context where appropriate.
- [ ] Narration grading and scholar attribution are unambiguous or clearly identified as disputed.
- [ ] Quiz evidence spans and answer keys are independently reviewed.
- [ ] Audio voice rights, source text pronunciation corrections and audio quality are checked.
- [ ] A working correction and takedown pathway exists.

## 2026-10 addendum: physical book viewing

The Al-Ajurrumiyyah digital facsimile example is specifically the **1866** printed volume catalogued at https://commons.wikimedia.org/wiki/File:المقدمة_الآجرومية_(1283_هـ).pdf, image from page **10**, which contains the lesson's opening grammar definition. Wikimedia Commons records it as **public domain** and credits NYU Arabic Collections Online as the scanned source. Attribution and external browse links accompany the inline viewing image. The image remains remotely hosted and is not part of the downloadable static app. Other book entries intentionally say 'scanned edition not imported yet'. Do not display an arbitrary scan from one book as though it were the cited volume in another.

Printed books often have several editions with pagination differences. Model printed-page number, PDF image index, textual passage ID and edition identifier separately. Never assume machine OCR is authoritative. Tie note IDs and quiz evidence to a canonical passage, then optionally map that passage to edition-specific page scans after manual verification.

Habibi code is MIT; its MSA-specialized model is listed as Apache-2.0, but its unified model is **noncommercial CC BY-NC-SA**. Original ArTST weights are **CC BY-NC**. These differences matter if the site takes paid subscriptions or receives sponsorship. Individual voice prompts/samples have their own permissions. See VOICE_INTEGRATION.md.
