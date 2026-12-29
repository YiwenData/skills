// Run the actual PowerShell installer on a Unix CI host with temporary CLI doubles.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createMirror } from "./oss-fixture.mjs";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const shell = process.env.PWSH || "pwsh";
execFileSync(shell, ["-NoProfile", "-File", "tests/windows.ps1"], {
  stdio: "inherit",
});
if (process.platform === "win32") process.exit(0);
const dir = mkdtempSync(join(tmpdir(), "DataAgent 测试 "));
const file = (name) => join(dir, name);
const write = (name, data) => writeFileSync(file(name), data, { mode: 0o700 });
const read = (name) => readFileSync(file(name), "utf8");
const names = ["dataagent", "pgvector", "redis", "embedding"];
try {
  createMirror(dir, "arm64");
  const script = readFileSync("deploy/install.ps1", "utf8")
    // The host may already run DataAgent. Isolate the listener inventory, not the guard.
    .replace(
      "[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port",
      "@(42)",
    );
  write("install.ps1", script);
  write("tar.exe", '#!/bin/sh\nexec tar "$@"\n');
  write(
    "curl.exe",
    `#!/bin/sh
set -eu
resume=no
while [ "$#" -gt 0 ]; do
  case "$1" in
    -o) shift; out=$1 ;;
    -C) shift; test "$1" = -; resume=yes ;;
    https:*) name=$(basename "$1") ;;
  esac
  shift
done
case "$name" in *.json|*.yaml) cp "$ROOT/$name" "$out"; exit ;; esac
echo "fetch $name $resume" >> "$ROOT/events"
if [ "$SCENARIO" = interrupt ]; then
  touch "$ROOT/$name.started"
  n=0
  while [ "$(ls "$ROOT"/*.started | wc -l)" -lt 4 ]; do
    n=$((n+1)); [ "$n" -lt 100 ] || exit 28
    sleep 0.03
  done
  if [ "$name" = embedding-test-arm64.tar.gz ]; then
    head -c 32 "$ROOT/$name" > "$out"
    sleep 0.1; exit 18
  fi
fi
if [ "$resume" = yes ]; then
  test "$(wc -c < "$out")" -eq 32
  tail -c +33 "$ROOT/$name" >> "$out"
else
  cp "$ROOT/$name" "$out"
fi
if [ "$SCENARIO" = corrupt ] && [ "$name" = embedding-test-arm64.tar.gz ]; then echo bad > "$out"; fi
`,
  );
  write(
    "docker.exe",
    `#!/bin/sh
set -eu
case "$*" in
  'context inspect '*) echo npipe:////./pipe/dockerDesktopLinuxEngine ;;
  'info '*) echo linux/arm64 ;;
  'compose version'|ps*|'volume ls '*) ;;
  'compose '*config*) echo verify >> "$ROOT/events" ;;
  'compose '*' pull --policy always --quiet')
    echo pull >> "$ROOT/events"
    case "$SCENARIO" in
      hub|missing|invalid|broken) exit 0 ;;
      denied) echo 'permission denied' >&2; exit 1 ;;
      *) echo 'connection timed out' >&2; exit 1 ;;
    esac ;;
  'compose '*up*) echo up >> "$ROOT/events" ;;
  'compose '*--status) echo '{"status":"web_ready"}' ;;
  'run --rm -i --pull=never --network=none --read-only --tmpfs /tmp --mount type=bind,src=/etc/machine-id,dst=/run/yiwen/machine-id,readonly '*)
    grep -q license.installation
    case "$SCENARIO" in
      missing) echo 'bind source path does not exist: /etc/machine-id' >&2; exit 125 ;;
      invalid) echo '{"error":{"message":"LICENSE_HOST_REQUIRED"}}' ;;
      broken) echo 'cannot connect to Docker' >&2; exit 125 ;;
      *) echo '{"result":{"installationId":"YW-11111111111111111111111111111111"}}' ;;
    esac ;;
  'image inspect '*)
    image=$(basename "$5" | cut -d: -f1)
    if [ ! -f "$ROOT/$image.loaded" ]; then echo "No such image: $5" >&2; exit 1; fi
    echo "store-specific-id" ;;
  'image load '*)
    image=$(basename "$4" | cut -d- -f1)
    echo "load $image" >> "$ROOT/events"
    touch "$ROOT/$image.loaded" ;;
  *) echo "Unexpected command: $*" >&2; exit 1 ;;
esac
`,
  );
  function run(scenario, error) {
    write("events", "");
    const result = spawnSync(
      shell,
      ["-NoProfile", "-File", file("install.ps1"), "-Json", "-WslUnavailable"],
      {
        cwd: dir,
        encoding: "utf8",
        timeout: 30000,
        env: {
          OS: "Windows_NT",
          LOCALAPPDATA: dir,
          ProgramFiles: dir,
          ROOT: dir,
          PATH: dir + ":" + process.env.PATH,
          SCENARIO: scenario,
          NO_COLOR: "1",
        },
      },
    );
    assert.ifError(result.error);
    const trace = result.stdout + result.stderr + read("events");
    assert.doesNotMatch(trace, /YW-1{32}/);
    if (["missing", "invalid"].includes(scenario))
      assert.match(result.stderr, /Free edition only/);
    if (error) {
      assert.notEqual(result.status, 0, trace);
      assert.match(trace, error);
      assert.doesNotMatch(read("events"), /load |^up$/m);
    } else {
      assert.equal(result.status, 0, trace);
      assert.equal(JSON.parse(result.stdout).status, "web_ready");
    }
    return read("events").trim().split("\n").filter(Boolean);
  }
  const reset = () => rmSync(file("yiwen-dataagent"), { recursive: true });
  assert.deepEqual(run("hub"), ["verify", "pull", "up"]);
  assert.deepEqual(run("hub"), []);
  reset();
  for (const mode of ["missing", "invalid"]) {
    assert.deepEqual(run(mode), ["verify", "pull", "verify", "up"]);
    assert.doesNotMatch(read("yiwen-dataagent/compose.yaml"), /machine-id/);
    assert.match(
      read("yiwen-dataagent/compose.yaml"),
      /storage:\/app\/storage/,
    );
    reset();
  }
  run("broken", /Host check failed/);
  reset();
  assert.deepEqual(run("denied", /permission denied/), ["verify", "pull"]);
  reset();
  run("corrupt", /Incomplete archive/);
  reset();
  const partial = run("interrupt", /Download failed/);
  assert.equal(partial.filter((line) => line.startsWith("fetch ")).length, 4);
  assert.ok(
    existsSync(file("yiwen-dataagent/.download/embedding-test-arm64.tar.gz")),
  );
  // Previously published OSS bundles had storage but no host identity.
  const old = "compose-latest-arm64.yaml";
  write(old, read(old).replace(/^.*machine-id.*\n/m, ""));
  assert.deepEqual(run("resume"), [
    "verify",
    "fetch embedding-test-arm64.tar.gz yes",
    ...names.map((n) => "load " + n),
    "verify",
    "up",
  ]);
  assert.match(
    read("yiwen-dataagent/compose.yaml"),
    /target: \/run\/yiwen\/machine-id/,
  );
  assert.ok(!existsSync(file("yiwen-dataagent/.download")));
  assert.deepEqual(run("hub"), []);
  reset();
  const compose = "compose-latest-arm64.yaml";
  write(compose, read(compose).replace("abcdef", "abcdef12"));
  run("mixed", /latest changed/);
  reset();
  const manifest = "manifest-latest-arm64.json";
  write(manifest, read(manifest).replace("linux/arm64", "linux/amd64"));
  run("wrongArch", /Invalid OSS latest manifest/);
  console.log(
    "PASS: PowerShell Hub/OSS, resume, latest channel, sequential import and status-only rerun",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
