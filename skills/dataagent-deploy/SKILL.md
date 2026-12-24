---
name: dataagent-deploy
description: Install Yiwen DataAgent (亿问) on a fresh Docker host, guide first administrator setup, or verify an existing quickstart. 用于部署亿问、首次初始化、检查部署状态。Not for upgrading, replacing a live database, or configuring company permissions without approval.
---

# Yiwen DataAgent · single-server quickstart

Use the user's language. The target is an independent service for IT to hand to business users. Installing this Skill does **not** install DataAgent.

## Before writing anything

- Confirm the authorized machine, Docker context and directory, and that this is a **new** instance. Inspect architecture, available disk/memory, port 13000, Docker/Compose versions, containers and volumes. Target Linux containers on amd64/arm64. The images are substantial; check actual space rather than promising a fixed install time.
- If Docker is missing, identify the distribution. Get permission before package or daemon changes, then follow the matching [official installation guide](https://docs.docker.com/engine/install/) including the Compose plugin. Stop on conflicting runtimes. Do not run a convenience script as root, add users to privileged groups, change a firewall or expose a public port by default.
- Check for the project `yiwen-quickstart` and its named volumes, including stopped installations. If found, **do not reinstall**. Locate the original deployment folder and do read-only verification there. If ownership or location is unclear, stop and ask. Never remove volumes or regenerate missing secrets.
- This is a pinned preview build, not an automatic production upgrade. IT supplies the company's chat model access and business database permissions later. No license key is needed for the three-person free edition, administrator included.

## Fresh install

Use a clean shell on the intended host. Obtain installation approval first. From a writable parent directory:

```sh
set -e
umask 077
mkdir yiwen-dataagent
cd yiwen-dataagent
curl -fSL --proto '=https' https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.4/deploy/compose.yaml -o compose.yaml
printf '%s  compose.yaml\n' '5412c87ff9b6254441b36ec3bf35ac148be80d5f56431e2a487fee2197525420' | sha256sum -c -
docker compose config --quiet
docker compose up -d
```

The above public installation uses **preview.4** (Redis, no bundled Embedding). The following **preview.5** candidate is for maintainers only, not the default. Only after the tag and both image pins have been published and verified, and with explicit approval for preview.5, substitute these two lines for the download and checksum above. Never mix versions.

```sh
curl -fSL --proto '=https' https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.5/deploy/compose.yaml -o compose.yaml
printf '%s  compose.yaml\n' '25341220d381ee3b7498457a348d98d0ce9bfe24d83315061ca1e977907967ae' | sha256sum -c -
```

Use `shasum -a 256 -c -` instead on macOS. Stop on checksum mismatch; obtain this Skill and Compose from the same reviewed release. Do not bypass TLS or retry with an unverified file. If GitHub is unavailable on the host, transfer the verified file from a trusted workstation. No Node installation on the host is needed.

If startup fails, inspect `docker compose ps -a` and limited, redacted logs for the failing service. Bootstrap should exit 0. For unsupported inline configs update Compose with approval. Check volume integrity, free space, image access and port conflicts. Do not repeatedly initialize or remove the database.

PostgreSQL with pgvector and Redis are included. Verify both are healthy in Compose before handoff. Redis is a private, authenticated semantic query cache (256 MiB maxmemory, 384 MiB container limit). Do not request credentials, publish port 6379, or attach an external Redis. Cache contents are disposable and reset on Redis restart. Earlier previews through preview.3 do not include Redis; do not reinstall them.

On preview.5, also verify the private `embedding` service is healthy. Its image bundles the CPU model (BGE-small-zh-v1.5; 1 CPU and 512 MiB limit). It is automatically selected for business concept retrieval on first administrator setup. Do not ask for an Embedding key, install additional runtimes, expose port 8080 or change an existing selection. The operator can verify **Yiwen Local Embedding** via the system status check after sign-in. This does not supply a chat model.

## First administrator and handoff

Run from the installation directory:

```sh
docker compose ps -a
docker compose exec -T dataagent node /start.mjs --status
```

For `needs_admin`, the setup page, **not the business app**, is ready. For this fresh installation, hand off a one-time link:

1. For remote loopback deployments, first explain or establish an authorized SSH tunnel on the user's computer: `ssh -N -L 13000:127.0.0.1:13000 HOST` (adapt both ports to the installation). Do not replace localhost with the server IP or publish the port.
2. In a private conversation with the authorized installer, run the command below on the deployment host. Return its output as **one clickable link** labeled “创建管理员账号” (or “Create administrator”). Preserve the exact origin and the entire `#setup=…` fragment. Only deliver it to that operator. Do not open or test the link on their behalf, copy it into logs or reports, or ask for their password.

   ```sh
   docker compose exec -T dataagent node /start.mjs --setup-link
   ```

3. The operator clicks and sets their username, work email and password in the browser. There is no timer. Previewing the link does not consume it. The first accepted submission invalidates it; a restart before setup rotates it. Refreshing the same tab before submission keeps setup active (on preview.2, reopen the original link instead). In a shared or uncertain channel, **do not fetch or post the link**: give the command for the operator's private terminal instead.

For older projects (preview.1), do not run the new flag. Direct the operator to open the local URL and privately read the code using `docker compose exec dataagent cat /run/yiwen/setup-code`.

- Alternatively, only if the operator explicitly supplies an approved protected JSON file with fields `username`, `email`, `password`, feed it directly without reading or logging the contents: `docker compose exec -T dataagent node /start.mjs --admin-stdin < "$ADMIN_FILE"`. Never put secrets in prompts, process arguments, source control or reports. Do not reset existing accounts.
- `starting`: allow migrations to finish; poll with a bounded timeout. `web_ready`: check `docker compose exec -T dataagent node /app/dist/docker/healthcheck.mjs` and `curl -fsS http://localhost:13000/api/healthz` for a successful application response. Check sign-in with the operator. A healthy setup page is not evidence of successful sign-in.
- Ask IT to connect and test their company chat model in Welcome and authorize the intended read-only data source. For team rollout, have IT grant only the agreed resources to explicit accounts. Verify a known answer and a denied query as an ordinary user, not just as administrator. Never assume the installing agent's own model credentials are usable by the product.

Report the host, directory, local URL or tunnel, pinned images, checks completed, and remaining operator tasks. Back up all named volumes (`settings`, `pg-auth`, `redis-auth` from preview.4, `postgres-data`, `storage`) together with a consistent database snapshot and the Compose file before any maintenance. Do not claim a successful business handoff if model, data, or permission checks are pending.
