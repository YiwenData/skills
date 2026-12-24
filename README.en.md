# DataAgent deployment skill

[简体中文](README.md) · [Agent instructions](skills/dataagent-deploy/SKILL.md) · [Docker Compose](https://github.com/YiwenData/skills/blob/v0.1.0-preview.10/deploy/compose.yaml)

Deploy an independent database Q&A service for your team. This repository distributes installation tools, not the application source. **v0.1.0-preview.10 is for new, isolated trials only**; it pins preview images by digest. The free edition supports three enabled people including the administrator without a license key. Bring your own chat model and inference credits. Local embedding is included.

PostgreSQL with pgvector and a private Redis instance are included. Credentials are generated automatically. Redis caches eligible semantic query results, not chat history. It has no published port, a 256 MiB cache budget and a 384 MiB container limit. Redis restarts with an empty cache.

The application automatically enables **DataAgent Local Embedding** (BGE-small-zh-v1.5, 512 dimensions) for business concept retrieval. It runs on CPU with bundled weights, a private network, no published ports and limits of one CPU and 512 MiB. No GPU, external embedding service or API key is needed. It is not a chat model. See [model and image details](embedding/README.md).

The Skill and installer try Docker Hub first and automatically use the matching OSS bundle on connection failures or rate limits. Raw Compose alone does not switch sources. If GitHub is blocked, transfer the verified installer and run `sh install.sh --source oss`. Use `--source hub` to disable fallback. OSS requires no credentials. The installer downloads four packages in parallel, verifies all checksums and image contents, then imports images one at a time. After an interrupted download, keep `.download` and rerun the same command from the same directory. Never bypass a checksum failure; obtain an installer matching the current mirror.

## Agent-assisted installation

On the agent workstation, not the server:

```sh
npx skills add YiwenData/skills --skill dataagent-deploy
```

This installs the skill, not the application. Alternatively, provide the [raw Skill](https://raw.githubusercontent.com/YiwenData/skills/main/skills/dataagent-deploy/SKILL.md) directly. No server-side Node.js installation is required. Tell your agent:

> Use dataagent-deploy to install DataAgent on the server I specified. If Docker or Docker Compose is missing, install it without asking again. If you find an existing DataAgent instance or related volumes, stop and ask me before proceeding. Do not overwrite data or expose public ports. Verify the services and tell me the login URL, initial username and password, where to change the password, and how to configure the company chat model.

## Windows installation

In a writable, empty folder, download and review the [PowerShell installer](https://github.com/YiwenData/skills/blob/v0.1.0-preview.10/deploy/install.ps1). Git Bash is not required.

```powershell
Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.10/deploy/install.ps1' -OutFile .\install.ps1
.\install.ps1
```

The script reuses local Docker, or downloads and verifies the official Docker Desktop installer when missing. Complete the Windows and Docker prompts. If a restart is requested, rerun the script from the same folder afterwards. Add `-WslUnavailable` if WSL is unavailable, or `-Source oss` to use the mirror directly. Respect organization policies; contact IT if approval is needed.

## Linux / macOS standalone installation

Use Linux containers on amd64 or arm64 and Docker Compose with inline configurations (2.23.1+). Check that no existing `yiwen-quickstart` project or volumes exist. In a fresh directory, download and inspect the [Compose file](https://github.com/YiwenData/skills/blob/v0.1.0-preview.10/deploy/compose.yaml), verify its [checksum](https://github.com/YiwenData/skills/blob/v0.1.0-preview.10/deploy/compose.yaml.sha256), then start:

```sh
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.10/deploy/compose.yaml &&
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.10/deploy/compose.yaml.sha256 &&
(if command -v sha256sum >/dev/null; then sha256sum -c compose.yaml.sha256; else shasum -a 256 -c compose.yaml.sha256; fi) &&
docker compose up -d
```

Alternatively, review and run [install.sh](https://github.com/YiwenData/skills/blob/v0.1.0-preview.10/deploy/install.sh) from a writable parent directory. It checks the Compose and image digests and creates `./yiwen-dataagent`. The script does not provision system packages; an agent may install missing Docker or Compose before running it. It never upgrades existing deployments.

For a remote machine, first run `ssh -N -L 13000:127.0.0.1:13000 HOST` locally. Open `http://localhost:13000/` and sign in as `admin` with `admin123`. Change this public password under **profile menu → Personal settings → Account & security → Change password** before allowing network access. Restarting will not reset an existing account.

Configure your enterprise chat model, connect a scoped read-only database and explicitly assign access to your users. See [verification and handoff](skills/dataagent-deploy/SKILL.md#first-administrator-and-handoff).

Stop with `docker compose stop` and resume with `docker compose up -d` in the same directory. Back up the deployment files and all five volumes consistently: `settings`, `pg-auth`, `redis-auth`, `postgres-data`, `storage`. The Redis volume contains authentication settings only. Protect backups and keys. Do not delete volumes, reinitialize missing keys or use this quickstart to upgrade another deployment.

Before team access, configure an HTTPS reverse proxy with WebSocket and streaming support. Set `DATAAGENT_ORIGIN` to the external HTTPS origin without a path or final slash in the deployment directory's `.env`, then recreate the app container. Do not expose PostgreSQL, Redis or Embedding.

Maintainers: verify both platforms and update the image digests in `src/compose.in` before running `node src/build.mjs` and `node tests/smoke.mjs`. Never move a published release tag.
