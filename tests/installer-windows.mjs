// Run the actual PowerShell installer on a Unix CI host with temporary CLI doubles.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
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
const sha = (data) => hash("sha256", data);
const images = {};
const names = ["dataagent", "postgres", "redis", "embedding"];
try {
  mkdirSync(file("blobs/sha256"), { recursive: true });
  write("compose.yaml", "services: {}");
  for (const image of names) {
    const config = JSON.stringify({ image });
    const blob = "blobs/sha256/" + sha(config);
    write(blob, config);
    write("manifest.json", JSON.stringify([{ Config: blob }]));
    const name = image + ".tar.gz";
    execFileSync("tar", ["-czf", name, "manifest.json", blob], { cwd: dir });
    const data = readFileSync(file(name));
    const id = "sha256:" + sha(config);
    images[image] = {
      file: name,
      image,
      bytes: data.length,
      sha256: sha(data),
      id,
    };
    write(image + ".id", id);
  }
  const composeSha256 = sha(read("compose.yaml"));
  const pin = { composeFile: "compose.yaml", composeSha256, images };
  const script = readFileSync("deploy/install.ps1", "utf8")
    // The host may already run DataAgent. Isolate the listener inventory, not the guard.
    .replace(
      "[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port",
      "@(42)",
    )
    .replace(/\$hubHash = '[^']*'/, () => "$hubHash = '" + composeSha256 + "'")
    .replace(
      /\$pins = @'[\s\S]*?'@ \| ConvertFrom-Json/,
      () =>
        "$pins = @'\n" +
        JSON.stringify({ amd64: pin }) +
        "\n'@ | ConvertFrom-Json",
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
if [ "$name" = compose.yaml ]; then cp "$ROOT/compose.yaml" "$out"; exit; fi
echo "fetch $name $resume" >> "$ROOT/events"
if [ "$SCENARIO" = interrupt ]; then
  touch "$ROOT/$name.started"
  n=0
  while [ "$(ls "$ROOT"/*.started | wc -l)" -lt 4 ]; do
    n=$((n+1)); [ "$n" -lt 100 ] || exit 28
    sleep 0.03
  done
  if [ "$name" = embedding.tar.gz ]; then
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
if [ "$SCENARIO" = corrupt ] && [ "$name" = embedding.tar.gz ]; then echo bad > "$out"; fi
`,
  );
  write(
    "docker.exe",
    `#!/bin/sh
set -eu
case "$*" in
  'context inspect '*) echo npipe:////./pipe/dockerDesktopLinuxEngine ;;
  'info '*) echo linux/amd64 ;;
  'compose version'|ps*|'volume ls '*) ;;
  'compose '*config*) echo verify >> "$ROOT/events" ;;
  'compose '*' pull '*)
    echo pull >> "$ROOT/events"
    case "$SCENARIO" in
      hub) exit 0 ;;
      denied) echo 'permission denied' >&2; exit 1 ;;
      *) echo 'connection timed out' >&2; exit 1 ;;
    esac ;;
  'compose '*up*) echo up >> "$ROOT/events" ;;
  'compose '*--status) echo '{"status":"web_ready"}' ;;
  'image inspect '*)
    if [ ! -f "$ROOT/$5.loaded" ]; then echo "No such image: $5" >&2; exit 1; fi
    cat "$ROOT/$5.id" ;;
  'image load '*)
    image=$(basename "$4" .tar.gz)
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
  assert.deepEqual(run("denied", /permission denied/), ["verify", "pull"]);
  reset();
  run("corrupt", /OSS checksum mismatch/);
  reset();
  const partial = run("interrupt", /Download failed/);
  assert.equal(partial.filter((line) => line.startsWith("fetch ")).length, 4);
  assert.ok(existsSync(file("yiwen-dataagent/.download/embedding.tar.gz")));
  assert.deepEqual(run("resume"), [
    "fetch embedding.tar.gz yes",
    "verify",
    ...names.map((n) => "load " + n),
    "up",
  ]);
  assert.ok(!existsSync(file("yiwen-dataagent/.download")));
  console.log(
    "PASS: PowerShell Hub/OSS, resume, digest gate, sequential import and status-only rerun",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
