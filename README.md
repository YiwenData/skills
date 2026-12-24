# Yiwen DataAgent · 亿问部署技能

[English](README.en.md) · [部署 Skill](skills/dataagent-deploy/SKILL.md) · [单文件 Compose](https://github.com/YiwenData/skills/blob/v0.1.0-preview.4/deploy/compose.yaml) · [安装脚本](https://github.com/YiwenData/skills/blob/v0.1.0-preview.4/deploy/install.sh)

让 AI 助手协助企业 IT 部署一套独立的数据库问答系统。部署后由企业管理员配置统一的对话模型、数据源和权限，业务同事用自己的账号登录。这里发布安装工具，**不包含 DataAgent 产品源码**。

**v0.1.0-preview.4 · 仅用于全新单机试用。** 使用按摘要固定的预览镜像，免费版无需许可证，最多 3 个启用的人员账号（含管理员）。企业需准备对话模型和调用额度，使用业务概念检索还需配置 Embedding。已有实例请勿用此流程升级。

默认安装 PostgreSQL（含 pgvector）和 Redis，无需另配地址或密码。Redis 只用于语义查询结果缓存，不保存聊天记录，不向宿主机发布端口。缓存上限为 256 MiB，容器内存上限为 384 MiB。Redis 重启后缓存清空，后续查询会重新填充。

**候选版 preview.5 尚未发布，以下安装命令仍使用 preview.4。** 候选版首次创建管理员时会自动启用 **Yiwen Local Embedding**（BGE-small-zh-v1.5，512 维），用于业务概念检索。模型随镜像提供，在服务器 CPU 上运行，不用 GPU、外部向量 API 或密钥。推理服务不开放宿主机端口，最多使用 1 核、512 MiB 内存。此模型不负责生成聊天回答。

## 安装方式，三选一

### A. 让 AI 助手安装

在运行 AI 助手的电脑上执行（不是在目标服务器上）：

```sh
npx skills add YiwenData/skills --skill dataagent-deploy
```

这只安装技能，不会创建服务器或启动应用。然后告诉助手：

> 请使用 dataagent-deploy 在我指定的空白服务器上安装亿问 DataAgent。先检查环境，如需安装 Docker 请先确认。不要开放公网端口。完成后在私聊里给我一次性创建管理员的链接，告诉我如何配置企业大模型和验证服务。

也可以直接让具有终端和网络访问能力的助手阅读[原始 SKILL.md](https://raw.githubusercontent.com/YiwenData/skills/main/skills/dataagent-deploy/SKILL.md)。不需要在服务器安装 Node.js。

### B. 直接用 Docker Compose

需要 Linux 容器（amd64 或 arm64）、支持内联配置的 Docker Compose（2.23.1+）和镜像下载权限。首次拉取镜像可能较慢。**确认 Docker 上没有同名项目或历史卷**，然后在新目录中运行：

```sh
mkdir yiwen-dataagent && cd yiwen-dataagent
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.4/deploy/compose.yaml
docker compose up -d
```

不需要手写配置、准备 PostgreSQL 或挂载宿主机身份文件。可用[校验文件](https://github.com/YiwenData/skills/blob/v0.1.0-preview.4/deploy/compose.yaml.sha256)核对下载内容。端口冲突时，在第一次启动前为该目录创建只含 `DATAAGENT_PORT=13001` 的 `.env`，之后保留它。不要混用其他项目的环境变量。

### C. 使用安装脚本

在装好 Docker 和 Compose 的主机上，先下载并审阅脚本，再执行：

```sh
curl -fsSLO https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.4/deploy/install.sh
sh install.sh
```

脚本校验 Compose 的 SHA-256，默认创建 `./yiwen-dataagent`，不自动安装系统软件。支持 `--dir 新目录`、`--compose 已下载的文件` 和 `--non-interactive --json`。重复执行只检查同版本的已有目录，不重置配置。下载受限时，可在可信工作站获取同一版本的文件后传到目标机。

## 创建管理员

1. 在私聊里打开 AI 助手发来的「创建管理员账号」链接。交互式安装脚本也会在终端显示链接。远程安装时，先在自己的电脑上运行 `ssh -N -L 13000:127.0.0.1:13000 HOST` 并保持连接，HOST 换成获授权的 SSH 主机。自定义端口时同步调整隧道。
2. 在浏览器直接设置用户名、工作邮箱和密码，不需要复制初始化码。不要转发链接或把管理员密码发给 AI。链接不按时间过期；预览不会消耗，首次成功提交即失效。提交前在原标签页刷新后仍可直接填写，无需重新打开链接。若应用容器重启，请重新获取链接。
3. 等待启动后登录。初始化凭据只在首次创建账号时使用，初始化成功后清除暂存的初始密码。已初始化的实例不会再次开放设置向导。
4. 在 Welcome 配置企业自己的对话模型，按需通过 Chat 配置向量模型；接入业务数据库时优先使用限定范围的只读账号。给指定同事分配角色和资源，使用普通账号分别验证允许和禁止的查询。

使用单文件 Compose、非交互脚本或需要重新获取链接时，在服务器部署目录的私密终端执行：

```sh
docker compose exec -T dataagent node /start.mjs --setup-link
```

普通状态输出和 `--json` 不含链接。若聊天工具截断链接，可访问 `http://localhost:13000/`，在部署目录运行 `docker compose exec dataagent cat /run/yiwen/setup-code` 并手动输入初始化码。

无人值守初始化见 [Skill 的首次管理员步骤](skills/dataagent-deploy/SKILL.md#first-administrator-and-handoff)。不要在命令行参数或聊天里传密码。

## 状态与数据安全

```sh
docker compose ps -a
docker compose exec -T dataagent node /start.mjs --status
```

- `bootstrap` 正常退出 0 是预期行为。状态 `needs_admin` 表示向导可用，`starting` 表示正在启动，`web_ready` 表示 Web 可用。容器健康不代表模型和业务数据已配置。
- 初始化完成后可用 `docker compose exec -T dataagent node /app/dist/docker/healthcheck.mjs` 检查 Web、Worker 和 OpenCode。命令成功时无输出。失败时按服务查看日志，分享前先脱敏。
- 使用 `docker compose stop` 停止，回到原目录用 `docker compose up -d` 恢复。保留 Compose 项目名 `yiwen-quickstart`，停止写入并一致备份 `settings`、`pg-auth`、`redis-auth`、`postgres-data`、`storage` 五个卷和部署文件。`redis-auth` 保存认证配置，不含查询结果。密钥和备份必须受保护。不要删除卷，不要重新生成密钥。卷缺失时停止并成套恢复。
- 团队访问需另配 HTTPS 反向代理、WebSocket 和流式转发，在部署目录的 `.env` 指定 `DATAAGENT_ORIGIN=https://your-domain.example`（不含路径或尾斜杠）并重建应用容器。请勿直接暴露数据库、Redis 或初始化端口。

## 维护

首次管理员页面与服务由 DataAgent 的 `scripts/docker/setup/` 维护。构建候选版需要相邻的 `../dataagent3` 源码仓库（或设置 `DATAAGENT_ROOT`）。新镜像优先加载内置实现；兼容旧镜像的 Compose 内嵌文件也由同一份源码生成，安装时无需源码。发布镜像和标签并完成验证后，再切换 Skill 和使用手册的默认版本。

本地推理镜像的构建、模型来源和许可见[维护说明](embedding/README.md)。修改 `src/` 后运行 `node src/build.mjs` 生成 Compose 并刷新脚本与 Skill 中的校验值。运行 `node tests/smoke.mjs` 在随机隔离的 Compose 项目中做真实启动、重建和缺失密钥测试，测试结束只清除该项目。发布新预览版时同步更新下载地址、镜像摘要与版本标签。
