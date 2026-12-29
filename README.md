# DataAgent 部署技能

[English](README.en.md) · [部署 Skill](skills/dataagent-deploy/SKILL.md) · [单文件 Compose](https://github.com/YiwenData/skills/blob/main/deploy/compose.yaml) · [安装脚本](https://github.com/YiwenData/skills/blob/main/deploy/install.sh)

让 AI 助手协助企业 IT 部署一套独立的数据库问答系统。部署后由企业管理员配置统一的对话模型、数据源和权限，业务同事用自己的账号登录。这里发布安装工具，**不包含 DataAgent 产品源码**。

**仅用于全新单机试用。** 新安装默认拉取 `yiask/dataagent3:latest`，国内 OSS 使用同一发布渠道。免费版无需许可证，最多 3 个启用的人员账号（含管理员）。企业需准备对话模型和调用额度，无需另外准备 Embedding。已有实例请勿用此流程升级。

默认安装 PostgreSQL（含 pgvector）和 Redis，无需另配地址或密码。Redis 只用于语义查询结果缓存，不保存聊天记录，不向宿主机发布端口。缓存上限为 256 MiB，容器内存上限为 384 MiB。Redis 重启后缓存清空，后续查询会重新填充。

首次启动时由应用自动启用 **DataAgent Local Embedding**（BGE-small-zh-v1.5，512 维），用于业务概念检索。模型随镜像提供，在服务器 CPU 上运行，不用 GPU、外部向量 API 或密钥。推理服务不开放宿主机端口，最多使用 1 核、512 MiB 内存。此模型不负责生成聊天回答。

## 安装方式，三选一

**国内网络推荐用 AI 助手或安装脚本。** 默认先从 Docker Hub 拉取，遇到连接超时或限流时自动从国内 OSS 下载对应架构的镜像。直接运行单文件 Compose 不会自动切换。

### A. 让 AI 助手安装

在运行 AI 助手的电脑上执行（不是在目标服务器上）：

```sh
npx skills add YiwenData/skills --skill dataagent-deploy
```

这只安装技能，不会创建服务器或启动应用。然后告诉助手：

> 请使用 dataagent-deploy 在我指定的服务器上安装亿问 DataAgent。缺少 Docker 或 Docker Compose 时，请直接安装，无需再次询问。发现已有亿问实例或相关数据卷时，先停下来问我，不要覆盖。不要开放公网端口。完成后请检查服务，告诉我登录地址、初始用户名和密码、改密入口，以及如何配置企业大模型。

也可以直接让具有终端和网络访问能力的助手阅读[原始 SKILL.md](https://raw.githubusercontent.com/YiwenData/skills/main/skills/dataagent-deploy/SKILL.md)。不需要在服务器安装 Node.js。

### B. 直接用 Docker Compose

需要 Linux 容器（amd64 或 arm64）、支持内联配置的 Docker Compose（2.23.1+）和镜像下载权限。首次拉取镜像可能较慢。**确认 Docker 上没有同名项目或历史卷**，然后在新目录中运行：

```sh
mkdir yiwen-dataagent && cd yiwen-dataagent &&
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/main/deploy/compose.yaml &&
docker compose pull --policy always &&
docker compose up -d --pull never
```

不需要手写配置或准备 PostgreSQL。单文件 Compose 要求 Docker 引擎提供可只读挂载的 `/etc/machine-id`。端口冲突时，在第一次启动前为该目录创建只含 `DATAAGENT_PORT=13001` 的 `.env`，之后保留它。不要混用其他项目的环境变量。

### C. 使用安装脚本

**Windows 电脑**：打开 PowerShell，在可写的空目录下载并审阅[安装脚本](https://github.com/YiwenData/skills/blob/main/deploy/install.ps1)，不需要 Git Bash：

```powershell
Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/YiwenData/skills/main/deploy/install.ps1' -OutFile .\install.ps1
.\install.ps1
```

已有 Docker 会优先复用。缺少 Docker Desktop 时，脚本会从官网下载并校验签名，再打开安装程序。按系统提示确认；如需重启，重启后在原目录重新运行 `.\install.ps1`。确定 WSL 不可用时可加 `-WslUnavailable`，直接使用国内镜像可加 `-Source oss`。若公司策略限制安装，请联系 IT，不要关闭安全策略。

**Linux / macOS**：在装好 Docker 和 Compose 的主机上，先下载并审阅脚本，再执行：

```sh
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/main/deploy/install.sh
sh install.sh
```

脚本默认创建 `./yiwen-dataagent`。如果目标机缺少 Docker 或 Docker Compose，让 AI 助手直接安装；脚本本身只负责部署，不会替你安装系统软件。支持 `--dir 新目录`、`--source auto|hub|oss`、`--compose 已下载的文件` 和 `--non-interactive --json`。默认先从 Docker Hub 拉取，连接失败或限流时自动切换到国内 OSS；重复执行只检查已有目录，不重置配置。如果服务器无法访问 GitHub，在可信电脑上下载脚本并传到目标机，执行 `sh install.sh --source oss`。

OSS 模式无需配置密钥。安装器每次读取对应架构的 `latest` 清单，四个镜像包并行下载，核对大小和镜像标签后逐个导入。下载中断时，保留 `.download`，在原位置重新执行同一条安装命令即可续传。若发布期间版本发生变化，重新运行脚本即可，不要混用不同批次的文件。

## 首次登录

远程安装时，先在自己的电脑上运行 `ssh -N -L 13000:127.0.0.1:13000 HOST` 并保持连接，HOST 换成获授权的 SSH 主机。

服务就绪后打开 `http://localhost:13000/`，使用用户名 `admin`、初始密码 `admin123` 直接登录。默认密码是公开的，请在开放外部访问前点**右上角头像 → 个人设置 → 账号与安全 → 修改密码**。重启不会重置密码。

登录后配置企业对话模型，接入限定范围的只读数据账号，给指定同事分配角色和资源。使用普通账号分别验证允许和禁止的查询。

## 部署实例码

安装脚本用应用镜像在临时容器里检查 Docker 引擎的 `/etc/machine-id`，不读取业务卷。Windows 和 macOS 也用 Docker Desktop 的 Linux 引擎，不用本地目录代替。文件缺失或标识无效时，新安装会提示只能使用免费版，不能获取实例码或激活。请先让 IT 检查原引擎，不要创建同名文件或重置 Docker。

旧部署不会自动更新。若「产品授权」提示无法识别宿主机，先检查原引擎能否提供有效标识。确认可用后，备份部署文件和五个卷，只在原 `compose.yaml` 的 `services.dataagent.volumes` 列表末尾追加缺少的挂载，保留 `settings`、`storage` 和 `tmpfs`：

```yaml
- type: bind
  source: /etc/machine-id
  target: /run/yiwen/machine-id
  read_only: true
  bind:
    create_host_path: false
```

确认项目名和本地镜像未变，运行 `docker compose config --quiet`。成功后执行 `docker compose up -d --no-deps --pull never --force-recreate dataagent`，等待启动，在「产品授权」刷新并核对实例码。不要重新安装或删卷。

## 状态与数据安全

```sh
docker compose ps -a
docker compose exec -T dataagent node /start.mjs --status
```

- `bootstrap` 正常退出 0 是预期行为。`starting` 表示正在启动，`web_ready` 表示 Web 可用。容器健康不代表模型和业务数据已配置。
- 初始化完成后可用 `docker compose exec -T dataagent node /app/dist/docker/healthcheck.mjs` 检查 Web、Worker 和 OpenCode。命令成功时无输出。失败时按服务查看日志，分享前先脱敏。
- 使用 `docker compose stop` 停止，回到原目录用 `docker compose start` 恢复。保留 Compose 项目名 `yiwen-quickstart`，停止写入并一致备份 `settings`、`pg-auth`、`redis-auth`、`postgres-data`、`storage` 五个卷和部署文件。`redis-auth` 保存认证配置，不含查询结果。密钥和备份必须受保护。不要删除卷，不要重新生成密钥。卷缺失时停止并成套恢复。
- 团队访问需另配 HTTPS 反向代理、WebSocket 和流式转发，在部署目录的 `.env` 指定 `DATAAGENT_ORIGIN=https://your-domain.example`（不含路径或尾斜杠）并重建应用容器。请勿直接暴露数据库、Redis 或 Embedding。

## 维护

管理员创建和 Embedding 注册均由 DataAgent 应用负责。发布产品时同步更新 Docker Hub 和 OSS 的 `latest`，无需修改 Skill。不要移动已发布的 Git 标签。

本地推理镜像的构建、模型来源和许可见[维护说明](embedding/README.md)。修改 `src/` 后运行 `node src/build.mjs` 生成 Compose 并同步内置安装脚本。运行 `node tests/smoke.mjs` 在随机隔离的 Compose 项目中做真实启动、重建和缺失密钥测试，测试结束只清除该项目。发布流程见[离线包维护说明](scripts/README.md)。
