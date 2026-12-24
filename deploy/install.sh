#!/bin/sh
# DataAgent | new, loopback-only installation. Never upgrade or delete.
set -eu
umask 077
expected='6ce742d5187657f3ae297acb2c748aa9fadbab9567a1b060e1e3de8d7eb16f28'
project=yiwen-quickstart
dest=./yiwen-dataagent
file=
json=no
source=auto
oss=https://cri-ibdb5pbv650vc2yk-registry.oss-cn-shanghai.aliyuncs.com/docker/dataagent
fail() { printf '%s\n' "DataAgent: $*" >&2; exit 1; }
while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir) [ "$#" -ge 2 ] || fail 'Missing directory'; dest=$2; shift 2 ;;
    --compose) [ "$#" -ge 2 ] || fail 'Missing Compose path'; file=$2; shift 2 ;;
    --source) [ "$#" -ge 2 ] || fail 'Missing image source'; source=$2; shift 2 ;;
    --json) json=yes; shift ;;
    --non-interactive) shift ;;
    --help) echo 'Usage: sh install.sh [--dir NEW_DIRECTORY] [--source auto|hub|oss] [--compose LOCAL_FILE] [--non-interactive] [--json]'; exit 0 ;;
    *) fail 'Unknown option; run with --help.' ;;
  esac
done
case "$source" in auto|hub|oss) ;; *) fail 'Expected --source auto, hub or oss.' ;; esac
case "$dest" in ''|-*) fail 'Use an absolute or ./relative deployment path.' ;; esac
unset CDPATH
# Do not let another project's settings pick up overlays or silently change targets.
[ -z "${COMPOSE_FILE:-}${COMPOSE_PROJECT_NAME:-}${DATAAGENT_ORIGIN:-}${DATAAGENT_PORT:-}${COMPOSE_ENV_FILES:-}" ] || fail 'Use a clean shell or the manual Compose instructions for custom settings.'
docker info >/dev/null 2>&1 || fail 'Start Docker and check access to the intended daemon.'
docker compose version >/dev/null 2>&1 || fail 'Install Docker Compose with configs.content support.'
command -v tar >/dev/null 2>&1 || fail 'Install tar before running the DataAgent installer.'
if command -v sha256sum >/dev/null 2>&1; then
  digest() { sha256sum < "$1" | cut -d ' ' -f 1; }
  digest_stream() { sha256sum | cut -d ' ' -f 1; }
elif command -v shasum >/dev/null 2>&1; then
  digest() { shasum -a 256 < "$1" | cut -d ' ' -f 1; }
  digest_stream() { shasum -a 256 | cut -d ' ' -f 1; }
else
  fail 'Install sha256sum or shasum.'
fi
# Use the Docker server, not the workstation running this script.
platform=$(docker info --format '{{.OSType}}/{{.Architecture}}')
case "${DOCKER_DEFAULT_PLATFORM:-$platform}" in
  linux/amd64|linux/x86_64) arch=amd64 ;;
  linux/arm64|linux/arm64/v8|linux/aarch64) arch=arm64 ;;
  *) fail 'Expected a Linux amd64 or arm64 Docker server.' ;;
esac
# BEGIN generated OSS pins
case "$arch" in
  amd64)
    oss_compose='compose-3.0.0-alpha.1-amd64.yaml'
    oss_hash='8f2b7b3f774210ccf9537f70b11038af56baa9a285d234b3bd3df3ba0738ec06'
    archives='dataagent-3.0.0-alpha.1-amd64.tar.gz c1d6be3e17450c5a7e7c24fb95892ab9958dcc3f5967d5002004c01e31f4e78a dataagent-offline/dataagent:3.0.0-alpha.1-amd64-108a6ebcd3a6 sha256:b6e5fc23df2f471a42c6a916a5a15d10c0d5204584be87a17879989034d1badb 1496700154
pgvector-pg17-trixie-amd64.tar.gz 36cc0fa91673c43c5ff8f8e3b845fea50c334dfddae834336029ba7140527937 dataagent-offline/pgvector:pg17-trixie-amd64-5b07d56d9dff sha256:25a59eecd5c6c754984ff5d2517a951d08a6d26911992e8a0579ac276a42b18d 187689866
redis-7.4-alpine-amd64.tar.gz 0c2a9dea30c53d3067ebcafff0c2d44db9ca3fc7a2b63f89c0dfe7fec01db57b dataagent-offline/redis:7.4-alpine-amd64-7f7d30b7fdd0 sha256:bb8953020f6597e47d5d699a9910a25d77a69608dbd58e0f722940598ed85fc0 17442561
embedding-bge-small-zh-v1.5-int8-1-amd64.tar.gz 69bc1dd8e9da2352eb73e67ebd098f3745dae8523775d37fb6c2e923ee8ef7d9 dataagent-offline/embedding:embedding-bge-small-zh-v1.5-int8-1-amd64-4b02443f17ee sha256:28fa09cf77520fe3e45739dd76fe864b864d280626bd826764a55e88bdcc5aa8 126897589' ;;
  arm64)
    oss_compose='compose-3.0.0-alpha.1-arm64.yaml'
    oss_hash='fee06b8b4b4a8b9ea89b9b828bef605aa12fab7e474da766efb0301f19a49154'
    archives='dataagent-3.0.0-alpha.1-arm64.tar.gz 7dc24fa5e4a6641202f998f277025b78b08d24cf028f5e8f5a4f732e92bf1c67 dataagent-offline/dataagent:3.0.0-alpha.1-arm64-108a6ebcd3a6 sha256:2155799dcabc8e6a5187a8ce4a208cc063250756583df5e5e2ad73b7e9c97803 1467130097
pgvector-pg17-trixie-arm64.tar.gz d6a9bd4243bf8e55e03a8fc885aafbb20c7f0fb798877ac8ccdbeec3c92bc311 dataagent-offline/pgvector:pg17-trixie-arm64-5b07d56d9dff sha256:c5f237d9901d28ee60f1619eda8f0546c26e7d2429933d14364becee78eae9b9 185206312
redis-7.4-alpine-arm64.tar.gz c618c2dc6d5627561f37863701dbd0a8f1cca84bfddaf15d24af80a52220beaf dataagent-offline/redis:7.4-alpine-arm64-7f7d30b7fdd0 sha256:eab78b9649d5ca8b91192621c91136c9c1465a81338fb686fbc02bac4dd851ae 17890540
embedding-bge-small-zh-v1.5-int8-1-arm64.tar.gz ab82f6e4c996d96cdc59fa573b2bbf03054bc40370a225aab4b745c11e38173e dataagent-offline/embedding:embedding-bge-small-zh-v1.5-int8-1-arm64-4b02443f17ee sha256:d8356aed31684b11fd1a709095b41567b92e538d8ad6f01556cb5a6fc51ee24c 120318988' ;;
esac
# END generated OSS pins

check_project() {
  used=$(docker ps -aq --filter "label=com.docker.compose.project=$project")
  volumes=$(docker volume ls -q --filter "name=^${project}_")
  [ -z "$used$volumes" ] || fail 'Existing project or volumes found. Locate the original directory; do not reinitialize.'
}
check_compose() {
  [ "$(digest "$tmp")" = "$1" ] ||
    fail 'Compose checksum mismatch. Obtain the matching release; do not mix mirror generations.'
  docker compose --env-file /dev/null -p "$project" -f "$tmp" config --quiet ||
    fail 'Check Docker Compose support for inline configs.'
}
archive_content_digest() {
  archive=$1
  config=$(tar -xOf "$archive" manifest.json 2>/dev/null |
    sed -n 's/.*"Config":"\([^"]*\)".*/\1/p' | head -n 1)
  case "$config" in
    blobs/sha256/*) ;;
    *) return 1 ;;
  esac
  blob=${config##*/}
  actual=$(tar -xOf "$archive" "$config" 2>/dev/null | digest_stream) || return 1
  [ "$actual" = "$blob" ] || return 1
  printf 'sha256:%s' "$actual"
}
verify_loaded_image() {
  expected=$1
  image=$2
  current=$(docker image inspect --format '{{.Id}}' "$image" 2>/dev/null || :)
  [ "$current" = "$expected" ] && return 0
  verify_tar=$work/verify-image.tar
  if ! docker image save "$image" -o "$verify_tar" >/dev/null 2>&1; then
    rm -f "$verify_tar"
    return 1
  fi
  actual=$(archive_content_digest "$verify_tar" 2>/dev/null || :)
  rm -f "$verify_tar"
  [ "$actual" = "$expected" ]
}
# Forward cancellation even when the agent signals only the installer process.
# A retry must not race an orphaned curl writing the same partial archive.
oss_transfer() {
  curl "$@" &
  transfer_pid=$!
  trap 'kill "$transfer_pid" 2>/dev/null || :; wait "$transfer_pid" || :; exit 1' HUP INT TERM
  result=0
  wait "$transfer_pid" || result=$?
  trap 'exit 1' HUP INT TERM
  return "$result"
}
download_oss() {
  echo "DataAgent: downloading $1 from OSS" >&2
  url=$oss/$1
  output=$2
  set -- -fsSL --proto '=https' --connect-timeout 15 --retry 5 --retry-delay 2 --retry-connrefused --max-time 1800 "$url" -o "$output"
  if [ -s "$output" ]; then
    oss_transfer "$@" -C - && return 0
    result=$?
    [ "$result" = 33 ] || fail "Could not resume $url (curl $result). Check connectivity and free space."
    echo "DataAgent: resume unavailable; restarting $url." >&2
    : > "$output"
  fi
  oss_transfer "$@" || fail "Could not download $url (curl $?). Check connectivity and free space."
}
download_image() {
  path=$image_dir/$1
  [ ! -L "$path" ] || fail "Refusing a symlink for $1."
  if [ -f "$path" ]; then
    # Size is only a transfer hint. Always check both digests in the next phase.
    size=$(wc -c < "$path")
    if [ "$size" -eq "$2" ]; then
      echo "DataAgent: reusing completed $1 download" >&2
      return 0
    fi
    if [ "$size" -gt "$2" ]; then
      : > "$path"
    fi
  fi
  download_oss "$1" "$path"
}
use_oss() {
  : > "$tmp"
  download_oss "$oss_compose" "$tmp"
  image_dir=$work/images
  mkdir -p "$image_dir"
  pids=
  trap 'for pid in $pids; do kill "$pid" 2>/dev/null || :; done; wait; exit 1' HUP INT TERM
  while read -r name sum image id bytes; do
    download_image "$name" "$bytes" &
    pids="$pids $!"
  done <<EOF
$archives
EOF
  download_failed=no
  for pid in $pids; do
    if ! wait "$pid"; then
      download_failed=yes
    fi
    pids=${pids#*"$pid"}
  done
  trap 'exit 1' HUP INT TERM
  [ "$download_failed" = no ] || fail 'One or more OSS image downloads failed. Retry the installer to resume partial downloads.'
  echo 'DataAgent: verifying all downloaded image packages...' >&2
  check_compose "$oss_hash"
  while read -r name sum image id bytes; do
    image_path=$image_dir/$name
    if [ "$(digest "$image_path")" != "$sum" ]; then
      rm -f "$image_path"
      fail "OSS checksum mismatch: $name. Get a matching installer or retry after mirror publication."
    fi
    [ "$(archive_content_digest "$image_path")" = "$id" ] ||
      fail "Image content digest mismatch: $name. Get a matching installer or retry after mirror publication."
    if docker image inspect "$image" >/dev/null 2>&1; then
      verify_loaded_image "$id" "$image" ||
        fail "Local image content does not match the pinned release: $image. No tags were replaced."
    fi
  done <<EOF
$archives
EOF
  echo 'DataAgent: importing verified images...' >&2
  while read -r name sum image id bytes; do
    if docker image inspect "$image" >/dev/null 2>&1; then
      continue
    fi
    image_path=$image_dir/$name
    docker image load -i "$image_path" >&2 || fail "Could not load $name. Check Docker storage."
    verify_loaded_image "$id" "$image" ||
      fail "Loaded image content does not match the pinned release: $name. Installation stopped."
  done <<EOF
$archives
EOF
}
use_hub() {
  if [ -n "$file" ]; then
    cat < "$file" > "$tmp" || fail 'Cannot read the provided Compose file.'
  elif curl -fsSL --proto '=https' --connect-timeout 10 --max-time 90 --retry 1 https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.10/deploy/compose.yaml -o "$tmp"; then
    :
  else
    result=$?
    case "$result" in 5|6|7|18|22|28|35|52|55|56|92) return 1 ;; esac
    fail "Could not fetch Compose (curl $result). Check TLS, permissions and disk space."
  fi
  check_compose "$expected"
  echo 'DataAgent: checking pinned Docker Hub images...' >&2
  if docker compose --env-file /dev/null -p "$project" -f "$tmp" pull --policy missing --quiet >"$work/pull.log" 2>&1; then
    return 0
  fi
  cat "$work/pull.log" >&2
  # A broken daemon, local storage failure or invalid content is not a mirror outage.
  if grep -Eiq 'permission denied|access denied|unauthorized|no space left|disk quota|read-only file system|cannot connect to the docker daemon|failed to register layer|checksum|digest mismatch|x509:' "$work/pull.log"; then
    fail 'Docker pull failed. Resolve the error above before retrying.'
  fi
  if grep -Eiq 'timeout|timed out|deadline exceeded|connection (reset|refused|aborted)|unreachable|no such host|no route to host|temporary failure|network is down|EOF|too many requests|toomanyrequests|rate limit|429|50[0234]|service unavailable|bad gateway|proxyconnect|unexpected status.*(forbidden|403)|dial tcp' "$work/pull.log"; then
    return 1
  fi
  fail 'Docker pull failed. Check the error above; use --source oss only for registry connectivity issues.'
}

[ ! -L "$dest" ] || fail 'Do not use a symlink as the installation directory.'
if [ -e "$dest" ]; then
  if [ -d "$dest/.download" ] && [ ! -L "$dest/.download" ] &&
     [ -f "$dest/.download/.dataagent" ] && [ ! -e "$dest/.env" ] &&
     [ ! -e "$dest/compose.yaml" ] && [ ! -L "$dest/compose.yaml" ]; then
    check_project
    work=$dest/.download
    for entry in images compose.yaml pull.log verify-image.tar; do
      [ ! -L "$work/$entry" ] || fail 'Refusing symlinks in the download directory.'
    done
    if [ "$source" = auto ] && [ -d "$work/images" ]; then
      source=oss
    fi
    tmp=$work/compose.yaml
    echo 'Resuming the previous incomplete download.' >&2
  else
    [ -d "$dest" ] && [ ! -L "$dest/compose.yaml" ] && [ -f "$dest/compose.yaml" ] && [ ! -e "$dest/.env" ] ||
      fail 'Directory exists with a different configuration. Nothing was overwritten.'
    case "$(digest "$dest/compose.yaml")" in
      "$expected"|"$oss_hash") ;;
      *) fail 'Directory exists with a different configuration. Nothing was overwritten.' ;;
    esac
    echo 'Matching installation found. Checking status only; use docker compose up -d there to resume.' >&2
    work=
  fi
else
  check_project
  mkdir "$dest" || fail 'Choose a new directory under an existing writable parent.'
  work=$dest/.download
  mkdir "$work" || { rmdir "$dest"; fail 'Cannot stage downloads.'; }
  : > "$work/.dataagent"
  tmp=$work/compose.yaml
fi
if [ -n "$work" ]; then
  keep_downloads=yes
  cleanup() {
    if [ "$keep_downloads" = yes ]; then
      echo "DataAgent: partial downloads retained in $work; retry to resume." >&2
    else
      rm -rf "$work"
    fi
  }
  trap cleanup EXIT
  trap 'exit 1' HUP INT TERM
  if [ "$source" = oss ]; then
    use_oss
  elif ! use_hub; then
    [ "$source" = auto ] || fail 'GitHub or Docker Hub unavailable. Check connectivity or use --source oss.'
    echo "DataAgent: GitHub or Docker Hub unavailable; switching to OSS (linux/$arch)." >&2
    use_oss
  fi
  check_project
  mv "$tmp" "$dest/compose.yaml"
  keep_downloads=no
  cleanup
  trap - EXIT HUP INT TERM
  docker compose --env-file /dev/null -p "$project" -f "$dest/compose.yaml" up -d --pull never >&2 ||
    fail 'Startup failed. Inspect docker compose ps -a in the installation directory. Preserve all volumes.'
fi
cd "$dest"
n=0
while [ "$n" -lt 45 ]; do
  if status=$(docker compose --env-file /dev/null -p "$project" -f compose.yaml exec -T dataagent node /start.mjs --status 2>/dev/null); then
    case "$status" in
      *'"web_ready"'*) break ;;
    esac
  fi
  n=$((n+1))
  sleep 2
done
[ "$n" -lt 45 ] || fail 'Not ready. Inspect docker compose ps -a and the application logs. Do not delete volumes.'
if [ "$json" = yes ]; then
  printf '%s\n' "$status"
else
  printf 'Directory: %s\nURL (local): http://localhost:13000/\n' "$PWD"
  echo 'Web ready. Fresh installation: admin / admin123. Change this public password before allowing network access.'
fi
