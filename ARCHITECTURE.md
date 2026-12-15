# Midad Production Architecture — v1 specification

This document describes the production target. Current code uses a vanilla JavaScript frontend, a local Node proxy, FastAPI and account-scoped SQLite libraries. Public infrastructure and native projects are not implemented. See [CODEBASE_REVIEW.md](CODEBASE_REVIEW.md) for verified current behavior.

## Product principles

1. Classical source texts are authoritative **records**, not mutable LLM-generated strings.
2. Every displayed excerpt has work, author, edition, section, canonical reference, content hash, and provenance URL.
3. Explanations, modern summaries, translations, AI assistance, and differing scholarly opinions are explicitly separated from the original text.
4. Question generation may be assisted by models but **answers and citations must be validated**. The system abstains where evidence is inadequate.
5. Reading, listening, and revision history are **user-controlled**, exportable and private.
6. The platform does not issue automated fatwas or imply scholarly consensus where multiple legal schools differ.

## Proposed system

```text
                  Web (responsive PWA)
                            | 
                   Capacitor mobile
                   (Android & iOS)
                            |
                     HTTPS / API
                            |
             FastAPI or NestJS backend
              /       |         |      \
       Identity     Study      Search   Content/admin
       & sync       & notes     service  ingestion
          |            |           |       |
                 PostgreSQL
           full-text + pgvector
                   |      \
           object storage  Redis/jobs
               audio       | 
                       TTS workers
                       & quiz pipeline
```

The local application uses one shared frontend (`www/`) with a working FastAPI/SQLite service. The diagram above is the proposed public system; hosted identity, private object storage, durable workers and internet synchronization still need implementation and validation.

## Suggested API surface

```
GET   /v1/categories
GET   /v1/books?category=&q=&cursor=
GET   /v1/books/{bookId}/editions
GET   /v1/editions/{editionId}/passages?cursor=
GET   /v1/passages/{passageId}
GET   /v1/passages/{passageId}/audio?voiceId=
GET   /v1/me/progress
PUT   /v1/me/progress/{passageId}
GET   /v1/me/notes
POST  /v1/me/notes
PATCH /v1/me/notes/{noteId}
DELETE /v1/me/notes/{noteId}
GET   /v1/me/reviews/due
POST  /v1/me/quiz-sessions
POST  /v1/me/quiz-sessions/{id}/answers
GET   /v1/me/quiz-history
GET   /v1/me/export
```

Authentication by short-lived access tokens (Supabase Auth, OIDC, or another audited identity provider). Apply strict database row-level access controls and user-specific ownership on progress/notes/attempts. Rate-limit AI and audio job endpoints.

## Core relational schema

- `works(id, title_ar, title_en, author_id, science, work_uri)`
- `editions(id, work_id, editor, imprint, year, source_uri, source_version, content_license_id, status)`
- `passages(id, edition_id, chapter_id, display_text, arabic_search_text, ordinal, page_or_hadith_ref, sha256)`
- `content_licenses(id, holder, permission_scope, commercial_allowed, modifications_allowed, attribution, expires_at, evidence_url)`
- `audio_tracks(id, passage_id, voice_id, voice_version, text_sha256, storage_url, qc_status, duration_ms)`
- `voice_licenses(id, owner_id, type, consent_reference, permitted_uses, display_notice, expiry)`
- `notes(id, user_id, passage_id, encrypted_body, created_at, updated_at)`
- `reading_events(id, user_id, passage_id, event_type, occurred_at, device_id)`
- `questions(id, source_passage_id, version, prompt, choices_json, correct_index, explanation, evidence_spans_json, review_status)`
- `quiz_attempts(id, user_id, question_id, answer_index, is_correct, completed_at)`
- `review_states(user_id, question_id, stability, difficulty, due_at, last_review_at)`

Text provenance should be modeled at **edition** and **passage** level. Canonical hadith numbering may vary across editions; store both the reference scheme and number, not merely an integer.

## Reading and listening

- Full Arabic RTL support using fonts such as Amiri (only bundle if the license allows), diacritic-safe typography, accessible line spacing, independent text/audio highlighting and footnotes.
- Paginate by stable passage IDs, not screen pixels; ensure notes and audio timestamps remain attached to passages as layouts change.
- Support user selected collections and interpretive traditions with provenance, including Shafiʿi, Hanafi, Maliki and Hanbali works (without erasing differences).
- Text-to-speech: normalize punctuation and apply **reviewed, independent TTS reading text**. Never silently modify the canonical displayed source. Chunk on sentence/passage boundaries. Batch synthesize with reproducible model/voice versions, quality check, store playable audio and optionally align spoken segment timestamps to passage IDs.
- Qur'an content needs exact Uthmani orthography where applicable and **licensed human recitation** for tilawah; do not represent ordinary speech synthesis as recitation or as a named qari.
- For recognizable scholar voices, require verifiable rights/consent, disclosure that the audio is synthesized, and policies against fabricating statements or endorsement.

## Quiz / RAG pipeline: two distinct jobs

### A. Editorially verified bank (ship first)

1. Human editors or scholars select atomic facts from licensed primary text and its established explanation.
2. Every question record contains `source_passage_id`, evidence span, exact reference, correct answer, and clarification.
3. Editors approve distractors and ensure the quiz tests a fact found in the source, not a hidden extra assumption.
4. The learning engine selects questions **only from eligible passages already read or listened to**, then schedules repeat reviews.

### B. RAG-assisted question authoring (after A is trusted)

```text
Eligible passage IDs from the user's reading history
       ↓
Retrieve authoritative edition text and adjacent context
       ↓
Hybrid Arabic search (BM25 / Postgres FTS + multilingual embeddings)
       ↓
Rerank + require trusted provenance and school metadata
       ↓
Structured question generation, JSON schema:
{question, answers[4], correct, explanation,
 passage_id, exact_evidence_span, school_context,
 difficulty, unanswerable_flag}
       ↓
Non-LLM checks: exact span exists, question cites allowed passage,
 answer occurs/is entailed, no duplicates, distractors plausible
       ↓
Independent model judge / NLI consistency checks
       ↓
Scholar/editor sign-off (at least for fiqh, aqeedah, contested rulings)
       ↓
Versioned accepted question bank
       ↓
Daily personalized quiz / spaced repetition
```

**RAG alone does not make a religious answer reliable.** Retrieval can produce the wrong edition, drop qualifiers, or merge disagreement across schools. Some checks require scholarly editorial review and abstention, not a confidence score. On-screen feedback should link **back to the exact original context** so learners can independently verify the answer.

### Operational QA rules

- Never generate a hadith from model weights. Retrieve only a canonical hadith text/record.
- Store `grading_authority`, `grading_method`, and `grade` separately for hadith where applicable; do not flatten contested assessments into universal grades.
- When generating a question from fiqh, include `madhhab` and optional issue/date context. Distinguish *“according to this author's manual”* from *“all Muslims hold”*.
- Exclude questions that demand a ruling not clearly established by the original material.
- Use an Arabic-diacritic-insensitive index for **search** but preserve original Arabic, including diacritics, for the reader.
- In analytics, track incorrect assertions caught by reviewers, citation validity, accepted-question percentage, disagreement/abstention frequency, and actual 7- and 30-day recall improvement.

## Adaptive learning

The prototype uses a small fixed interval sequence; it is only a demonstration. For production use FSRS or an evaluated SM-2 variant on each user's history. Each question has an independent review state. Use content-aware sibling question suppression so users are not shown near-duplicate questions in a session.

- **Today:** newly read and recently studied passages.
- **Past days:** previously read passages.
- **Due:** spaced-repetition items whose scheduled time has arrived.
- **Mixed:** a balanced blend of recent, old and weak topics.

The user should be able to opt out of streaks and notifications. Prefer meaningful retention over maximizing time spent in the app.

## Privacy, rights and operations

- Access controls, encrypted backups, account deletion, EU privacy review and exports are prerequisites to launch.
- A commercially usable corpus requires a documented chain of rights at each edition and each audio asset.
- Accessibility: screen-reader semantics, dynamic text scaling, RTL/LTR, recorded audio captions and large tap targets.
- Offline downloadable book *packages* should be signed/versioned and license-scoped; offline notes should be queued for conflict-safe sync.
- Monitoring: latency, quiz provenance errors, rendering mismatches, TTS pronunciation flags, broken links, copyright takedown flow.

## Next engineering move

Implement a publisher/content ingestion admin service, import 3–5 rights-cleared complete classical works with structural metadata and hand-reviewed samples, and launch 30–50-person private testing **before** paying for a large GPU audio pipeline or AI-generated quiz service.

## v0.2 original-edition layer and TTS selection

The user-facing reader now has two separated modes. `book` produces responsive typesetting of the application's verified short excerpt. `source` retrieves a **true edition scan if mapped and available**, or displays a clear external-source fallback. The current scan match is `ajurr-1 → Al-Ajurrumiyyah 1866 → PDF page 10/38`. Store such mappings in `edition_page_scans(edition_id, passage_id, scan_page, scan_asset_url, metadata_url, rights_id, verification_status)` rather than mixing edition-specific pagination into the canonical text.

The reader settings persist `speechProvider` (`device`, `habibi`, `artst`), `speechEndpoint` and `readerMode`. `device` uses `speechSynthesis`. Neural providers invoke `POST {speechEndpoint}/v1/tts/synthesize` and demand an audio MIME response. The included `voice_service` is a non-deployed FastAPI adapter intended to be connected with tested inference drivers. It uses trusted configured scripts and explicitly returns 503 if the model is missing. **Do not publish the development service without authentication, rate limiting, GPU concurrency controls and authorized checkpoints.**
