---
name: dataagent-deploy
description: Install DataAgent on a fresh Windows, macOS or Linux host with Docker Hub, OSS fallback or an air-gapped bundle, guide first login, or verify an existing quickstart. 用于部署亿问、离线安装、内网隔离部署、首次初始化、检查部署状态。Not for upgrading, replacing a live database, or configuring company permissions without approval.
---

# DataAgent · single-server quickstart

Use the user's language. The target is an independent service for IT to hand to business users. Installing this Skill does **not** install DataAgent.

**Choose the network path first.** For offline packages or a disconnected target, follow **Air-gapped installation / 完全离线部署** instead of the online installers and online prerequisite setup. Do not test external connectivity from an isolated host.

**Windows Server:** Do not install Docker Desktop on Server. Ask IT for a Linux container host, preferably a Linux VM. Running a VM inside a Windows Server VM requires nested virtualization support and approval from the underlying platform. A physical Windows Server alone is not sufficient.

**Windows client (including Git Bash, WorkBuddy or a Windows terminal): use native PowerShell for the selected network path.** Linux containers do not require a Linux host. Do not require Git Bash, an administrator shell, a working `wsl.exe` command, or Docker already on PATH. Never run the shell installer on Windows.

## Before writing anything

- Confirm the authorized machine, Docker context and directory, and that this is a **new** instance. Inspect architecture, available disk/memory, port 13000, and any available Docker/Compose versions, containers and volumes. If Docker is not ready, defer its checks until the engine starts; the installer then checks for existing containers and volumes before creating a project. Target Linux containers on amd64/arm64. The images are substantial; check actual space rather than promising a fixed install time.
- **Online Linux/macOS only**: If Docker or Compose is missing, identify the OS and install it directly using the matching [official installation guide](https://docs.docker.com/engine/install/) including the Compose plugin. Stop on conflicting runtimes. Do not run a convenience script as root, add users to privileged groups, change a firewall or expose a public port by default.
- Check for the project `yiwen-quickstart` and its named volumes, including stopped installations. If found, **do not reinstall**. Locate the original deployment folder and do read-only verification there. If ownership or location is unclear, stop and ask. Never remove volumes or regenerate missing secrets.
- For every fresh installation use `yiask/dataagent3:latest` or the corresponding OSS latest bundle. Never substitute a cached release, use a version from an old Skill, or upgrade an existing installation. IT supplies the company's chat model access and business database permissions later. No license key is needed for the three-person free edition, administrator included.

## Air-gapped installation / 完全离线部署

Use this path for an isolated network, a request for offline packages, or a target without internet access. **OSS is an online download source, not an offline installer.** If only Docker Hub or GitHub is blocked but OSS is reachable and approved, the normal installer with `--source oss` (PowerShell: `-Source oss`) is sufficient when Docker is ready.

For a plan or download request, do not install anything. Give the operator two separate sets of commands in their language: **联网电脑下载** and **内网服务器安装**. Confirm the target architecture and both operating systems. If you cannot access the target, provide a self-contained runbook to transfer with the files; no AI, GitHub or package registry access is needed inside.

### 1. Prepare on a trusted connected workstation

- Use the **target Docker server**, not the download computer: `docker info --format '{{.OSType}}/{{.Architecture}}'`. Map Linux x86_64/amd64 to `amd64`, aarch64/arm64 to `arm64`. Ask IT if unknown. The workstation need not run Docker.
- The bundle includes DataAgent, PostgreSQL with pgvector, Redis and local Embedding. It does **not** install Docker, Compose or a chat model. If needed, have IT separately stage approved offline Docker and Compose packages with their OS dependencies for the target distribution, release and CPU. Require Linux containers and Compose **2.23.1+** with inline configs. For chat, arrange a model endpoint reachable from the isolated network.
- Use this public Aliyun OSS base (no credentials). Replace `<arch>` with the confirmed architecture. Give the user the six exact URLs and total archive bytes from the manifest when available; never guess filenames, versions or sizes.

```text
https://cri-ibdb5pbv650vc2yk-registry.oss-cn-shanghai.aliyuncs.com/docker/dataagent
```

1. Fetch `<base>/manifest-latest-<arch>.json` once over HTTPS into a fresh directory. Require `platform` = `linux/<arch>`, `composeFile` = `compose-latest-<arch>.yaml`, and exactly four `images` entries: `dataagent`, `postgres`, `redis`, `embedding`. Record `buildVersion`.
2. Download `<base>/<composeFile>` and `<base>/<file>` for each image. Accept only `<component>-<tag>-<arch>.tar.gz` and `dataagent-offline/<component>:<tag>-<arch>-<hex>` with alphanumeric, dot, underscore or hyphen tags. The `postgres` component is named `pgvector` in filenames and tags; the DataAgent archive uses `latest` for its file tag. Reject paths or alternate URLs. Keep the original names. **Do not use the GitHub Compose file**: its registry references differ from the offline tags.
3. Verify the original Compose bytes against `composeSha256` and each archive against its `bytes` and `sha256`. Check the four offline image references against the manifest's `image` fields. If publication changed mid-download, stop and fetch a consistent set from a new manifest. Never mix builds.
4. Transfer the six files (manifest, Compose, four archives) via the approved channel. Supply the manifest's SHA-256 separately through a trusted channel for the receiving operator. Do not transfer credentials, host identifiers or data volumes.

### 2. Install on the isolated target

Do **not** run either online installer, use `--source oss`, pull images or attempt online dependency installation here. Use native PowerShell on Windows clients. Stop on any failed check, including nonzero native command exits.

1. Confirm the manifest digest, repeat all file checks after transfer and verify the target Docker platform. Repeat the fresh-install checks above, including `docker ps -a --filter label=com.docker.compose.project=yiwen-quickstart` and `docker volume ls --filter name=^yiwen-quickstart_`. Stop if either lists resources. Use an empty deployment directory, a clean shell without Compose overrides and no `.env`.
2. Copy the verified OSS YAML to the deployment directory as `compose.yaml`. Preserve the original. Check `docker compose config --quiet` and compare the distinct `docker compose config --images` results with the four manifest tags before importing. For each verified archive, run `docker image load -i "<file>"` sequentially, then `docker image inspect "<image>"` to confirm the expected tag and Linux architecture. Do not compare local image IDs across storage backends.
3. Reproduce the installer's **License host check** below using the imported DataAgent tag, not the registry. Include the probe in the runbook before transfer. As in [install.sh](scripts/install.sh) and [install.ps1](scripts/install.ps1), send this single JSON line to the command's standard input and capture the response privately:

   ```text
   {"protocolVersion":1,"id":"probe","method":"license.installation","params":{}}
   ```

   ```sh
   docker run --rm -i --pull=never --network=none --read-only --tmpfs /tmp --mount type=bind,src=/etc/machine-id,dst=/run/yiwen/machine-id,readonly -e YIWEN_LICENSE_DIR=/tmp/license --entrypoint /app/dist/node_modules/semanticdb-alisa/alisa-resolver "<images.dataagent.image>"
   ```

   On exit 0 with an `installationId` matching `^YW-[0-9A-F]{32}$`, ensure this entry appears exactly once under `services.dataagent.volumes` in the working copy only (older OSS files may lack it):

   ```yaml
   - {type: bind, source: /etc/machine-id, target: /run/yiwen/machine-id, read_only: true, bind: {create_host_path: false}}
   ```

   Only a missing machine-id bind source (exit 125) or the verifier's `LICENSE_HOST_REQUIRED` (exit 0) permits omitting that mount with a **Free edition only** warning. Stop on other errors or if activation is required but unavailable. Never print the probe response.
4. Recheck the project and volumes immediately before startup. From the deployment directory run each command only if the preceding check passed:

   ```sh
   docker compose config --quiet
   docker compose up -d --pull never --no-build
   docker compose ps -a
   ```

If an image is missing, resolve the archive/tag mismatch from the verified bundle; never fall back to an online pull. Continue directly to **Verification and handoff**, report the offline build and platform, and test the internal chat endpoint separately. Do not run the online installation steps below.

## Online Windows fresh install (PowerShell 5.1 or later)

Use [install.ps1](scripts/install.ps1) from this Skill or download it as shown. Start in a writable parent folder. Run in native Windows PowerShell even if your default terminal is Git Bash. Use a fresh script path and the official HTTPS origin. Do not weaken execution policy, bypass blocked commands or run a second installer.

```powershell
$ErrorActionPreference = 'Stop'
# Skip this download if using the bundled file.
Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/YiwenData/skills/main/deploy/install.ps1' -OutFile .\install.ps1
# If WSL is known to be unavailable, use .\install.ps1 -Json -WslUnavailable instead.
.\install.ps1 -Json
Set-Location .\yiwen-dataagent
```

- If WSL is already known to be unavailable or `wsl.exe` is blocked, append `-WslUnavailable` to the installer command. Do **not** probe WSL, bypass restrictions, or assume Docker is impossible. Respect organizational restrictions on Docker and virtualization. A running local Linux engine takes priority. When Hub is known to be blocked add `-Source oss`; use `-Source hub` to prohibit fallback.
- The installer discovers or starts Docker Desktop and, if missing, downloads and validates the [official Windows installer](https://docs.docker.com/desktop/setup/install/windows-install/). It prefers an available per-user backend, can use Hyper-V when supported, and waits for Docker. Do not separately install a runtime or change an existing backend. If Windows or Docker asks for approval, agreement, or a restart, tell the user just the required step; never auto-accept or reboot. After restart rerun the installer from the same parent folder. If blocked by policy, refer to IT.
- Continue directly to **Verification and handoff** below. Use `curl.exe` rather than the PowerShell alias for HTTP checks. Do not run the Linux/macOS steps.

## Online Linux / macOS fresh install

Use the release installer, **not** a bare `docker compose up`. For an authorized installation, start in a writable parent directory with a clean shell. Prefer the [bundled installer](scripts/install.sh) next to this Skill; copy it to the target as `install.sh`. If you only have the raw Skill, download it using the first command below. If GitHub is blocked, transfer the file from a trusted workstation. Use only the official HTTPS origin or the bundled copy.

```sh
set -e
umask 077
# Skip this download only if the bundled installer has already been copied.
curl -fsSL --proto '=https' https://raw.githubusercontent.com/YiwenData/skills/main/deploy/install.sh -o install.sh
sh install.sh --non-interactive --json
cd yiwen-dataagent
```

No Node.js or OSS credentials are needed. The default `--source auto` pulls `latest` from Docker Hub even if a local tag exists before creating containers. If GitHub or Docker Hub is unreachable or rate limited, it switches to the matching Linux amd64/arm64 OSS bundle. OSS image packages download in parallel with resumable transfers, then file sizes and image tags are checked before sequential Docker import. After a network interruption, wait for the installer to exit, keep `.download` and rerun the same command from the same parent directory to resume. Do not start concurrent installers. The installer handles Docker's supported image storage backends automatically and never changes the Docker daemon configuration. Do not expose backend names, local image-ID differences or daemon workarounds in the user-facing handoff; summarize this as automatic compatibility handling. If Hub is known to be blocked, use `--source oss` from the start. Use `--source hub` when mirror access is not authorized. Report the selected source.

## License host check

The installer checks the Linux engine’s read-only `/etc/machine-id` → `/run/yiwen/machine-id` bind with the actual verifier, also on Windows and macOS. Report any **Free edition only** warning even when Web is ready. Free use needs no activation, but do not promise a deployment code or activation until the administrator verifies Product License. On older installs check the mount with `docker compose exec -T dataagent sh -c 'grep /run/yiwen/machine-id /proc/self/mountinfo'` without printing the file contents. If absent, ask IT to check the original engine and follow the repository README repair steps with approval. Never generate a machine ID, use a volume as the host ID, reinstall, reset Docker Desktop or change the engine.

## Verification and handoff

For online installs only, let the download and verification complete. If interrupted, rerun from the same parent directory, keeping the partial downloads. Report the selected source without exposing storage backend details. Do not claim Windows is unsupported solely because the agent cannot run a command.

Stop on TLS, image, disk, permission or startup errors. If OSS is being updated, retry the same installer when publication is complete. Never mix releases or switch to an older tag. An existing installation is status-only. Do not retry a startup failure as a new install.

If startup fails, inspect `docker compose ps -a` and limited, redacted logs for the failing service. Bootstrap should exit 0. For unsupported inline configs update Compose with approval. Check volume integrity, free space, image access and port conflicts. Do not repeatedly initialize or remove the database.

PostgreSQL with pgvector and Redis are included. Verify both are healthy in Compose before handoff. Redis is a private, authenticated semantic query cache (256 MiB maxmemory, 384 MiB container limit). Do not request credentials, publish port 6379, or attach an external Redis. Cache contents are disposable and reset on Redis restart. Earlier previews through preview.3 do not include Redis; do not reinstall them.

Also verify the private `embedding` service is healthy. Its image bundles the CPU model (BGE-small-zh-v1.5; 1 CPU and 512 MiB limit). It is automatically selected for business concept retrieval by DataAgent on first startup. Do not ask for an Embedding key, install additional runtimes, expose port 8080 or change an existing selection. The operator can verify **DataAgent Local Embedding** via the system status check after sign-in. This does not supply a chat model.

## First administrator and handoff

Run from the installation directory:

```sh
docker compose ps -a
docker compose exec -T dataagent node /start.mjs --status
```

For remote installations, have the operator run `ssh -N -L 13000:127.0.0.1:13000 HOST` locally, replacing HOST with the authorized SSH target. Keep the service loopback-only.

- **Only for a fresh installation with the default administrator**, include the following in the final handoff when Web is ready. Use the operator's language and actual reachable URL. Do not make them search the manual. For an existing installation, tell them to use their current credentials instead. Never request the changed password or reset an account.

  - 登录地址：http://localhost:13000/
  - 初始用户名：`admin`
  - 初始密码：`admin123`
  - 默认密码是公开的。请先点击「右上角头像 → 个人设置 → 账号与安全 → 修改密码」，再开放外部访问。

  English menu: **profile menu → Personal settings → Account & security → Change password**.

- `starting`: allow migrations to finish; poll with a bounded timeout. `web_ready`: check `docker compose exec -T dataagent node /app/dist/docker/healthcheck.mjs` and `curl -fsS http://localhost:13000/api/healthz` for a successful application response. Check sign-in with the operator.
- Ask IT to connect and test their company chat model in Welcome and authorize the intended read-only data source. For team rollout, have IT grant only the agreed resources to explicit accounts. Verify a known answer and a denied query as an ordinary user, not just as administrator. Never assume the installing agent's own model credentials are usable by the product.

Report the host, directory, local URL or tunnel, installed images, checks completed, and remaining operator tasks. Back up all named volumes (`settings`, `pg-auth`, `redis-auth` since preview.4, `postgres-data`, `storage`) together with a consistent database snapshot and the Compose file before any maintenance. Do not claim a successful business handoff if model, data, or permission checks are pending.
