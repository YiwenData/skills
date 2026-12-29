#!/bin/sh
# DataAgent | new, loopback-only installation. Never upgrade or delete.
set -eu
umask 077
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
# Use the Docker server, not the workstation running this script.
platform=$(docker info --format '{{.OSType}}/{{.Architecture}}')
case "${DOCKER_DEFAULT_PLATFORM:-$platform}" in
  linux/amd64|linux/x86_64) arch=amd64 ;;
  linux/arm64|linux/arm64/v8|linux/aarch64) arch=arm64 ;;
  *) fail 'Expected a Linux amd64 or arm64 Docker server.' ;;
esac

# The public mirror emits pretty-printed JSON with one field per line. Accept
# only the four canonical records; never execute manifest data or accept paths.
oss_archives() {
  awk -F '"' -v arch="$arch" '
    BEGIN { split("dataagent pgvector redis embedding", names, " ") }
    $2 == "platform" { platform = $4 }
    $2 == "composeFile" { compose = $4 }
    $2 == "file" { file = $4 }
    $2 == "image" { image = $4 }
    $2 == "bytes" {
      bytes = $0
      sub(/^ *"bytes": */, "", bytes)
      sub(/,? *$/, "", bytes)
      name = names[++n]
      if (n > 4 || bytes !~ /^[1-9][0-9]*$/ || length(bytes) > 14 ||
          file !~ ("^" name "-[A-Za-z0-9._-]+-" arch "[.]tar[.]gz$") ||
          (n == 1 && file != "dataagent-latest-" arch ".tar.gz") ||
          image !~ ("^dataagent-offline/" name ":[A-Za-z0-9._-]+-" arch "-[a-f0-9]+$")) {
        bad = 1; exit
      }
      print file, image, bytes
      file = image = ""
    }
    END {
      if (bad || n != 4 || platform != "linux/" arch ||
          compose != "compose-latest-" arch ".yaml") exit 1
    }
  ' "$1"
}
check_project() {
  used=$(docker ps -aq --filter "label=com.docker.compose.project=$project")
  volumes=$(docker volume ls -q --filter "name=^${project}_")
  [ -z "$used$volumes" ] || fail 'Existing project or volumes found. Locate the original directory; do not reinitialize.'
}
check_compose() {
  docker compose --env-file /dev/null -p "$project" -f "$tmp" config --quiet ||
    fail 'Check Docker Compose support for inline configs.'
}
check_archive() {
  [ "$(wc -c < "$1")" -eq "$3" ] || return 1
  manifest=$(tar -xOf "$1" manifest.json 2>/dev/null) || return 1
  tags=$(printf '%s' "$manifest" | tr -d '[:space:]' | sed -n 's/.*"RepoTags":\["\([^"]*\)"\].*/\1/p')
  [ "$tags" = "$2" ] && [ "$(printf '%s' "$manifest" | grep -o '"RepoTags"' | wc -l)" -eq 1 ]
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
  set -- -q -fsSL --proto '=https' --connect-timeout 15 --retry 5 --retry-delay 2 --retry-connrefused --max-time 1800 -H 'Cache-Control: no-cache' "$url" -o "$output"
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
  # latest can change between retries, even if the size stays the same.
  stamp=$path.tag
  [ ! -L "$path" ] && [ ! -L "$stamp" ] || fail "Refusing a symlink for $1."
  if [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$3" ]; then
    rm -f "$path"
    printf '%s\n' "$3" > "$stamp"
  fi
  if [ -f "$path" ]; then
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
  command -v tar >/dev/null 2>&1 || fail 'Install tar to import OSS images.'
  : > "$work/manifest.json"
  : > "$tmp"
  download_oss "manifest-latest-$arch.json" "$work/manifest.json"
  archives=$(oss_archives "$work/manifest.json") || fail "Invalid OSS latest manifest for linux/$arch. Retry after publication."
  download_oss "compose-latest-$arch.yaml" "$tmp"
  image_dir=$work/images
  mkdir -p "$image_dir"
  pids=
  trap 'for pid in $pids; do kill "$pid" 2>/dev/null || :; done; wait; exit 1' HUP INT TERM
  while read -r name image bytes; do
    download_image "$name" "$bytes" "$image" &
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
  echo 'DataAgent: checking downloaded packages...' >&2
  check_compose
  while read -r name image bytes; do
    case "$name" in
      dataagent-*) expected="x-app: &app $image" ;;
      *) expected="    image: $image" ;;
    esac
    grep -Fxq "$expected" "$tmp" || fail "OSS latest changed during download. Rerun the installer."
    if ! check_archive "$image_dir/$name" "$image" "$bytes"; then
      rm -f "$image_dir/$name"
      fail "Incomplete or mismatched OSS package: $name. Retry to refresh latest."
    fi
  done <<EOF
$archives
EOF
  echo 'DataAgent: importing images...' >&2
  while read -r name image bytes; do
    if docker image inspect "$image" >/dev/null 2>&1; then
      continue
    fi
    docker image load -i "$image_dir/$name" >&2 || fail "Could not load $name. Check Docker storage."
    docker image inspect "$image" >/dev/null 2>&1 || fail "Image missing after import: $image."
  done <<EOF
$archives
EOF
}
use_hub() {
  if [ -n "$file" ]; then
    cat < "$file" > "$tmp" || fail 'Cannot read the provided Compose file.'
  elif curl -q -fsSL --proto '=https' --connect-timeout 10 --max-time 90 --retry 1 https://raw.githubusercontent.com/YiwenData/skills/main/deploy/compose.yaml -o "$tmp"; then
    :
  else
    result=$?
    case "$result" in 5|6|7|18|22|28|35|52|55|56|92) return 1 ;; esac
    fail "Could not fetch Compose (curl $result). Check TLS, permissions and disk space."
  fi
  grep -Fxq 'x-app: &app yiask/dataagent3:latest' "$tmp" || fail 'Use the official latest Compose file.'
  check_compose
  echo 'DataAgent: pulling yiask/dataagent3:latest from Docker Hub...' >&2
  if docker compose --env-file /dev/null -p "$project" -f "$tmp" pull --policy always --quiet >"$work/pull.log" 2>&1; then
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
    for entry in images compose.yaml pull.log manifest.json; do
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
    grep -Fxq 'name: yiwen-quickstart' "$dest/compose.yaml" ||
      fail 'Directory exists with a different configuration. Nothing was overwritten.'
    echo 'Matching installation found. Checking status only; use docker compose up -d --pull never there to resume.' >&2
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
  # Check the same verifier as the app without touching real deployment state.
  app_image=$(sed -n 's/^x-app: &app //p' "$tmp")
  case "$app_image" in
    yiask/dataagent3:latest|dataagent-offline/dataagent:*) ;;
    *) fail 'Unexpected application image in Compose.' ;;
  esac
  mount='      - {type: bind, source: /etc/machine-id, target: /run/yiwen/machine-id, read_only: true, bind: {create_host_path: false}}'
  code=0
  probe=$(printf '%s\n' '{"protocolVersion":1,"id":"probe","method":"license.installation","params":{}}' |
    docker run --rm -i --pull=never --network=none --read-only --tmpfs /tmp \
      --mount type=bind,src=/etc/machine-id,dst=/run/yiwen/machine-id,readonly \
      -e YIWEN_LICENSE_DIR=/tmp/license --entrypoint /app/dist/node_modules/semanticdb-alisa/alisa-resolver "$app_image" 2>&1) || code=$?
  case "$code:$probe" in
    0:*LICENSE_HOST_REQUIRED*|125:*'bind source path does not exist'*machine-id*)
      echo 'WARNING: Docker has no usable /etc/machine-id. Free edition only; installation code and activation unavailable. Ask IT to check the Docker host before licensing.' >&2
      wanted=no ;;
    0:*)
      printf '%s\n' "$probe" | grep -Eq '"installationId":"YW-[0-9A-F]{32}"' ||
        fail 'Unexpected host check result. Verify the DataAgent image and Docker engine.'
      wanted=yes ;;
    *) fail "Host check failed (exit $code). Check Docker, /etc/machine-id sharing and the DataAgent image." ;;
  esac
  # Older mirrors have the same storage and tmpfs lines but no machine-id.
  present=no
  if grep -Fxq "$mount" "$tmp"; then present=yes; fi
  if [ "$wanted" != "$present" ]; then
    updated=$(awk -v mount="$mount" -v wanted="$wanted" '
      $0 == mount { next }
      $0 == "    tmpfs:" && prev == "      - storage:/app/storage" {
        if (wanted == "yes") print mount
        found++
      }
      { print; prev=$0 }
      END { if (found != 1) exit 1 }
    ' "$tmp") || fail 'Unexpected storage layout. Download the current Compose file.'
    printf '%s\n' "$updated" > "$tmp"
    check_compose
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
  if [ -n "$work" ]; then
    echo 'Web ready. Fresh installation: admin / admin123. Change this public password before allowing network access.'
  else
    echo 'Web ready. Sign in with your existing credentials.'
  fi
fi
