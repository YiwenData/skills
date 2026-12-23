# Yiwen DataAgent deployment skill

[简体中文](README.md) · [Agent instructions](skills/dataagent-deploy/SKILL.md) · [Docker Compose](deploy/compose.yaml)

Deploy an independent database Q&A service for your team. This repository distributes installation tools, not the application source. **v0.1.0-preview.4 is for new, isolated trials only**; it pins preview images by digest. The free edition supports three enabled people including the administrator without a license key. Model access and inference credits are not included.

PostgreSQL with pgvector and a private Redis instance are included. Credentials are generated automatically. Redis caches eligible semantic query results, not chat history. It has no published port, a 256 MiB cache budget and a 384 MiB container limit. Redis restarts with an empty cache.

## Agent-assisted installation

On the agent workstation, not the server:

```sh
npx skills add YiwenData/skills --skill dataagent-deploy
```

This installs the skill, not the application. Ask your agent to use it on a new, authorized Docker host. Alternatively, provide the [raw Skill](https://raw.githubusercontent.com/YiwenData/skills/main/skills/dataagent-deploy/SKILL.md) directly. No server-side Node.js installation is required.

## Standalone installation

Use Linux containers on amd64 or arm64 and Docker Compose with inline configurations (2.23.1+). Check that no existing `yiwen-quickstart` project or volumes exist. In a fresh directory, download and inspect the [Compose file](deploy/compose.yaml), verify its [checksum](deploy/compose.yaml.sha256), then start:

```sh
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.4/deploy/compose.yaml
docker compose up -d
```

Alternatively, review and run [install.sh](deploy/install.sh) from a writable parent directory. It checks the Compose digest and creates `./yiwen-dataagent`. It does not provision system packages or upgrade existing deployments.

Open the private **Create administrator** link from your agent or interactive installer. For a remote machine, first run `ssh -N -L 13000:127.0.0.1:13000 HOST` locally. To retrieve the link yourself (including after manual Compose installation), run in a private terminal in the deployment folder:

```sh
docker compose exec -T dataagent node /start.mjs --setup-link
```

Enter your username, email and password in the browser. Never share the link or give the agent your password. There is no expiry timer. Opening the link does not consume it; the first accepted submission does. You can refresh the same tab before submitting without reopening the link. After an application restart, retrieve the new link. If a client truncates the link, open `http://localhost:13000/` and manually enter the code from `docker compose exec dataagent cat /run/yiwen/setup-code`. Status and JSON output omit the credential.

Initial passwords are temporarily staged until Web startup succeeds. Then sign in, configure your enterprise chat model, optionally configure embeddings, connect a scoped read-only database and explicitly assign access to your users.

See [verification and unattended setup](skills/dataagent-deploy/SKILL.md#first-administrator-and-handoff). A healthy setup page does **not** indicate a configured Q&A system. Stop with `docker compose stop` and resume with `docker compose up -d` in the same directory. Back up the deployment files and all five volumes consistently: `settings`, `pg-auth`, `redis-auth`, `postgres-data`, `storage`. The Redis volume contains authentication settings only. Protect backups and keys. Do not delete volumes, reinitialize missing keys or use this quickstart to upgrade another deployment.

Before team access, configure an HTTPS reverse proxy with WebSocket and streaming support. Set `DATAAGENT_ORIGIN` to the external HTTPS origin without a path or final slash in the deployment directory's `.env`, then recreate the app container. Do not expose PostgreSQL or Redis.
