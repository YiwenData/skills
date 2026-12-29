# DataAgent deployment skill

[简体中文](README.md) · [Agent instructions](skills/dataagent-deploy/SKILL.md) · [Docker Compose](https://github.com/YiwenData/skills/blob/main/deploy/compose.yaml)

Deploy an independent database Q&A service for your team. This repository distributes installation tools, not the application source. **For new, isolated trials only.** Fresh installs pull `yiask/dataagent3:latest` or the corresponding OSS latest bundle. The free edition supports three enabled people including the administrator without a license key. Bring your own chat model and inference credits. Local embedding is included.

PostgreSQL with pgvector and a private Redis instance are included. Credentials are generated automatically. Redis caches eligible semantic query results, not chat history. It has no published port, a 256 MiB cache budget and a 384 MiB container limit. Redis restarts with an empty cache.

The application automatically enables **DataAgent Local Embedding** (BGE-small-zh-v1.5, 512 dimensions) for business concept retrieval. It runs on CPU with bundled weights, a private network, no published ports and limits of one CPU and 512 MiB. No GPU, external embedding service or API key is needed. It is not a chat model. See [model and image details](embedding/README.md).

The Skill and installer try Docker Hub first and automatically use the matching OSS bundle on connection failures or rate limits. Raw Compose alone does not switch sources. If GitHub is blocked, transfer the official installer and run `sh install.sh --source oss`. Use `--source hub` to disable fallback. OSS requires no credentials. The installer downloads four packages in parallel, checks file sizes and image tags, then imports images one at a time. After an interrupted download, keep `.download` and rerun the same command from the same directory. If latest changes mid-download, retry after publication. Do not mix releases.

## License identity

Fresh installs probe the Docker Linux engine’s `/etc/machine-id` with the application verifier in an isolated container. This includes Docker Desktop on Windows and macOS. An absent or invalid ID triggers a free-only warning; activation and installation codes require a working host identity. Direct Compose requires the read-only bind. Do not create a substitute file, reset Docker Desktop or delete volumes.

Existing installations are never rewritten. After checking the original engine, back up the deployment and all five volumes. If missing, append the following entry under `services.dataagent.volumes`, keeping the other mounts and tmpfs:

```yaml
- type: bind
  source: /etc/machine-id
  target: /run/yiwen/machine-id
  read_only: true
  bind:
    create_host_path: false
```

Keep the same project and image. Run `docker compose config --quiet`, then `docker compose up -d --no-deps --pull never --force-recreate dataagent` only on success. Refresh Product License and verify the installation code.

## Agent-assisted installation

On the agent workstation, not the server:

```sh
npx skills add YiwenData/skills --skill dataagent-deploy
```

This installs the skill, not the application. Alternatively, provide the [raw Skill](https://raw.githubusercontent.com/YiwenData/skills/main/skills/dataagent-deploy/SKILL.md) directly. No server-side Node.js installation is required. Tell your agent:

> Use dataagent-deploy to install DataAgent on the server I specified. If Docker or Docker Compose is missing, install it without asking again. If you find an existing DataAgent instance or related volumes, stop and ask me before proceeding. Do not overwrite data or expose public ports. Verify the services and tell me the login URL, initial username and password, where to change the password, and how to configure the company chat model.

## Windows installation

In a writable, empty folder, download and review the [PowerShell installer](https://github.com/YiwenData/skills/blob/main/deploy/install.ps1). Git Bash is not required.

```powershell
Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/YiwenData/skills/main/deploy/install.ps1' -OutFile .\install.ps1
.\install.ps1
```

The script reuses local Docker, or downloads and verifies the official Docker Desktop installer when missing. Complete the Windows and Docker prompts. If a restart is requested, rerun the script from the same folder afterwards. Add `-WslUnavailable` if WSL is unavailable, or `-Source oss` to use the mirror directly. Respect organization policies; contact IT if approval is needed.

## Linux / macOS standalone installation

Use Linux containers on amd64 or arm64 and Docker Compose with inline configurations (2.23.1+). Check that no existing `yiwen-quickstart` project or volumes exist. In a fresh directory, download and inspect the [Compose file](https://github.com/YiwenData/skills/blob/main/deploy/compose.yaml), then start:

```sh
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/main/deploy/compose.yaml &&
docker compose pull --policy always &&
docker compose up -d --pull never
```

Alternatively, review and run [install.sh](https://github.com/YiwenData/skills/blob/main/deploy/install.sh) from a writable parent directory. It pulls latest and creates `./yiwen-dataagent`. The script does not provision system packages; an agent may install missing Docker or Compose before running it. It never upgrades existing deployments.

For a remote machine, first run `ssh -N -L 13000:127.0.0.1:13000 HOST` locally. Open `http://localhost:13000/` and sign in as `admin` with `admin123`. Change this public password under **profile menu → Personal settings → Account & security → Change password** before allowing network access. Restarting will not reset an existing account.

Configure your enterprise chat model, connect a scoped read-only database and explicitly assign access to your users. See [verification and handoff](skills/dataagent-deploy/SKILL.md#first-administrator-and-handoff).

Stop with `docker compose stop` and resume with `docker compose start` in the same directory. Back up the deployment files and all five volumes consistently: `settings`, `pg-auth`, `redis-auth`, `postgres-data`, `storage`. The Redis volume contains authentication settings only. Protect backups and keys. Do not delete volumes, reinitialize missing keys or use this quickstart to upgrade another deployment.

Before team access, configure an HTTPS reverse proxy with WebSocket and streaming support. Set `DATAAGENT_ORIGIN` to the external HTTPS origin without a path or final slash in the deployment directory's `.env`, then recreate the app container. Do not expose PostgreSQL, Redis or Embedding.

Maintainers: publish the same `latest` to Docker Hub and OSS for both platforms. Product releases do not require a Skill update. For installer changes, run `node src/build.mjs` and test the new installers. See [packaging](scripts/README.md).
