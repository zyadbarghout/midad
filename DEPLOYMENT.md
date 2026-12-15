# Portable HTTPS deployment

This package prepares **one server for an invitation-only Midad pilot**. It runs the web app and APIs on the same HTTPS origin, stores accounts/documents/study data in a private persistent Docker volume, and provides offline complete-server backup/restore.

The deployment is not published automatically. This Windows workspace has no Docker engine, so image build, TLS certificate issuance and a physical-phone internet test still need to run on the chosen host. Application contracts, account isolation, HTTPS cookie behavior, configuration guards, quotas and backup restoration were tested locally.

## Start on a Linux Docker host

Install Docker Engine and the Compose plugin using [Docker's official instructions](https://docs.docker.com/engine/install/). Use a persistent server with enough disk for uploaded books and backups. The supplied app is capped at two CPUs and 4 GiB RAM; it does not install neural model weights.

Upload/unzip `artifacts/midad-server.zip`, or copy the source files. From the project directory:

```sh
cp .env.example .env
docker run --rm python:3.12-slim python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Edit `.env`: set `MIDAD_DOMAIN` to your domain, without `https://` or a path. Set `MIDAD_SIGNUP_CODE` to the private generated invitation code. Point the domain's DNS at the server. Allow incoming TCP 80/443; UDP 443 is optional for HTTP/3. Publish only the proxy ports shown in Compose; leave the app/API port unpublished.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail 50 app proxy
```

Open `https://your-domain`, create an account with the invitation code, and upload a small PDF. Server accounts start with empty private libraries. The two bundled historical PDFs remain public sample assets.

Caddy handles certificate provisioning and HTTP-to-HTTPS redirection. The application receives the configured public origin, validates request hosts/origins, issues Secure/HttpOnly/SameSite cookies, requires sign-in for private APIs from the first startup, and limits registrations, uploads and inference. The API trusts proxy headers because it is isolated behind Caddy on the private Compose network. **Do not publish port 8000 or attach untrusted containers to that network.** See [FastAPI's HTTPS/proxy guidance](https://fastapi.tiangolo.com/deployment/https/) and [Caddy reverse proxy documentation](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).

The per-account defaults are 1 GiB and 100 PDFs. PDF limits remain 100 MiB/1,000 pages; selected curated editions retain their existing larger limits, bounded by the account quota. Caddy bounds complete request bodies to 105 MB. Adjust storage limits in `.env` before starting the app.

## OCR and listening on the server

- **Digital PDFs:** use their embedded text and positions directly.
- **Scans:** the base image includes Arabic/English Tesseract. Choose **Recognize page text** to create selectable text over the scan. Existing corrected/reviewed text is protected. The original PDF stays unchanged.
- **Stronger OCR:** **OCR options** opens local recognition choices and the existing optional Mistral workflow. Cloud processing requires the reader's provider key and explicit page/book consent. No cloud OCR was purchased or benchmarked in this update. Historical Arabic still needs evaluation and review.
- **Page listening:** the new hosted default is **Device voice**, using an installed local Arabic/English voice. The voice choice is beside **Listen to this page**. Missing voices produce an explicit installation/alternative message.
- **Hosted neural narration:** readers can explicitly choose hosted VoiceTut; text then goes to the model author's Hugging Face service and availability depends on that service. The base container has no local VoiceTut, CUDA or Ollama. Reliable dedicated neural inference needs a separately provisioned model service or an extended GPU image; CPU Docker deployment alone does not provide it.

The book's recorded audiobook and generated page narration are separate sources. Recordings are not aligned with PDF page numbers. AI book answers remain optional and unavailable without a separately configured local Ollama service.

## Persist and back up data

`midad-data` stores account credentials/session records, original PDFs, extracted text, word coordinates, correction history and synchronized study state. Container replacement preserves the named volume. Do not remove the volume when upgrading.

Run an operator backup from the project directory on the Linux host:

```sh
sh deploy/backup.sh /absolute/private/backup-directory
```

The helper stops the app, takes complete consistent SQLite snapshots plus documents, writes a private ZIP, and restarts the app even if backup fails. It excludes regenerable speech caches and prior maintenance backups. Keep a protected off-server copy and periodically test restoration. The ZIP contains private account/library data; it is not a source distribution.

To restore on a **new host or isolated recovery project with an empty data volume**, put the same source and `.env` in place, then run:

```sh
docker compose -p midad-recovery run --rm --no-deps -T --entrypoint python app \
  -m voice_service.backup --restore < /private/path/midad-backup.zip
docker compose -p midad-recovery up -d
```

Restore refuses a nonempty volume, rejects unsafe archive paths and checks SQLite integrity. A failed restore can leave partial files in the new recovery volume; the original volume remains untouched. Avoid binding the recovery proxy to a host already using ports 80/443. Verify recovery on an isolated host before changing production DNS.

Before migrating this computer's library, use **Save now** for each account, retain the browser study JSON exports, stop the local service, and take a complete server backup of `.midad-data`. Unsynchronized browser-only data is not present in a server backup. Do not upload `.midad-data` as public static files or include it in a source image.

## Pilot limits and acceptance check

Keep one app process and one app container: SQLite stores, rate limits, OCR gates and GPU ownership are designed for a single instance. This is not yet a distributed worker/database architecture. Password recovery, account deletion and conflict merging still need a fuller account lifecycle before unrestricted signup. PDF parsing/OCR also need stronger process isolation before accepting hostile public uploads.

Before inviting readers, verify on the real domain:

1. HTTPS works, containers restart cleanly, and only the proxy is exposed.
2. Two accounts on separate devices cannot access each other's PDFs or study state.
3. Digital and scanned PDFs support selection/highlights; reload and sign-in on another device retain saved work.
4. An actual phone can narrate with an installed voice or the selected configured neural service.
5. Downloads reopen offline, sign-out isolates account downloads, and storage failures remain visible.
6. A complete backup restores on a new volume with documents, corrections and notes intact.

To rebuild the portable source bundle locally:

```powershell
.\.tools\node.exe tools/build-beta.mjs
.\.venv-voice\Scripts\python.exe tools/package-server.py
```

The bundle and Docker build context exclude private libraries, credentials, local environments and model downloads. Core Python dependencies are pinned in `voice_service/requirements-server.txt`.
