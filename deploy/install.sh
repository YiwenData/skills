#!/bin/sh
# Yiwen DataAgent | new, loopback-only installation. Never upgrade or delete.
set -eu
umask 077
expected='05ee39cdd907572a52e4b3dfbc03a4c76fa04bfd67b17ebb922df26c284b245d'
project=yiwen-quickstart
dest=./yiwen-dataagent
file=
json=no
interactive=yes
fail() { printf '%s\n' "DataAgent: $*" >&2; exit 1; }
while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir) [ "$#" -ge 2 ] || fail 'Missing directory'; dest=$2; shift 2 ;;
    --compose) [ "$#" -ge 2 ] || fail 'Missing Compose path'; file=$2; shift 2 ;;
    --json) json=yes; shift ;;
    --non-interactive) interactive=no; shift ;;
    --help) echo 'Usage: sh install.sh [--dir NEW_DIRECTORY] [--compose LOCAL_FILE] [--non-interactive] [--json]'; exit 0 ;;
    *) fail 'Unknown option; run with --help.' ;;
  esac
done
case "$dest" in ''|-*) fail 'Use an absolute or ./relative deployment path.' ;; esac
unset CDPATH
# Do not let another project's settings pick up overlays or silently change targets.
[ -z "${COMPOSE_FILE:-}${COMPOSE_PROJECT_NAME:-}${DATAAGENT_ORIGIN:-}${DATAAGENT_PORT:-}${COMPOSE_ENV_FILES:-}" ] || fail 'Use a clean shell or the manual Compose instructions for custom settings.'
docker info >/dev/null 2>&1 || fail 'Start Docker and check access to the intended daemon.'
docker compose version >/dev/null 2>&1 || fail 'Install Docker Compose with configs.content support.'
if command -v sha256sum >/dev/null 2>&1; then
  digest() { sha256sum < "$1" | cut -d ' ' -f 1; }
elif command -v shasum >/dev/null 2>&1; then
  digest() { shasum -a 256 < "$1" | cut -d ' ' -f 1; }
else
  fail 'Install sha256sum or shasum.'
fi
[ ! -L "$dest" ] || fail 'Do not use a symlink as the installation directory.'
if [ -e "$dest" ]; then
  [ -d "$dest" ] && [ ! -L "$dest/compose.yaml" ] && [ -f "$dest/compose.yaml" ] &&
    [ "$(digest "$dest/compose.yaml")" = "$expected" ] && [ ! -e "$dest/.env" ] ||
    fail 'Directory exists with a different configuration. Nothing was overwritten.'
  echo 'Matching installation found. Checking status only; use docker compose up -d there to resume.' >&2
else
  used=$(docker ps -aq --filter "label=com.docker.compose.project=$project")
  volumes=$(docker volume ls -q --filter "name=^${project}_")
  [ -z "$used$volumes" ] || fail 'Existing project or volumes found. Locate the original directory; do not reinitialize.'
  mkdir "$dest" || fail 'Choose a new directory under an existing writable parent.'
  tmp=$(mktemp "$dest/.compose.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  if [ -n "$file" ]; then
    cat < "$file" > "$tmp"
  else
    curl -fsSL --proto '=https' --max-time 90 --retry 2 https://raw.githubusercontent.com/YiwenData/skills/v0.1.0-preview.3/deploy/compose.yaml -o "$tmp" ||
      fail 'Could not download Compose. Use --compose with a verified copy from this release.'
  fi
  [ "$(digest "$tmp")" = "$expected" ] || fail 'Compose checksum mismatch. Get install.sh and compose.yaml from the same release.'
  docker compose --env-file /dev/null -p "$project" -f "$tmp" config --quiet ||
    fail 'Check Docker Compose support for inline configs.'
  mv "$tmp" "$dest/compose.yaml"
  trap - EXIT
  docker compose --env-file /dev/null -p "$project" -f "$dest/compose.yaml" up -d >&2 ||
    fail 'Startup failed. Inspect docker compose ps -a in the installation directory. Preserve all volumes.'
fi
cd "$dest"
n=0
while [ "$n" -lt 45 ]; do
  if status=$(docker compose --env-file /dev/null -p "$project" -f compose.yaml exec -T dataagent node /start.mjs --status 2>/dev/null); then
    case "$status" in
      *'"needs_admin"'*|*'"web_ready"'*) break ;;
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
  case "$status" in
    *'"needs_admin"'*)
      if [ "$interactive" = yes ] && [ -t 1 ]; then
        echo 'Private administrator setup link (do not share):'
        docker compose --env-file /dev/null -p "$project" -f compose.yaml exec -T dataagent node /start.mjs --setup-link
      else
        echo 'Get the private administrator setup link in the deployment directory:'
        echo 'docker compose exec -T dataagent node /start.mjs --setup-link'
      fi ;;
    *) echo 'Web ready. Verify sign-in, model and data access separately.' ;;
  esac
fi
