// Exercise the real POSIX installer and tar without a daemon or network.
import { createMirror } from "./oss-fixture.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "dataagent oss "));
const file = (name) => join(root, name);
const read = (name) => readFileSync(file(name), "utf8");
const write = (name, data) => writeFileSync(file(name), data, { mode: 0o700 });
const names = ["dataagent", "pgvector", "redis", "embedding"];
const installer = readFileSync(
  new URL("../deploy/install.sh", import.meta.url),
  "utf8",
);

try {
  const files = createMirror(root, "amd64");
  const [app] = files;
  write("install.sh", installer);

  write(
    "curl",
    `#!/bin/sh
set -eu
mode=full
while [ "$#" -gt 0 ]; do
  case "$1" in
    https:*) name=$(basename "$1") ;;
    -o) shift; out=$1 ;;
    -C) shift; test "$1" = -; mode=resume ;;
  esac
  shift
done
case "$name" in *.json|*.yaml) cp "$name" "$out"; exit ;; esac
if [ "$SCENARIO" = cancel ]; then
  trap 'echo "stopped $name" >> events; exit 1' TERM
  echo "$mode $name" >> events
  n=0
  while [ "$n" -lt 80 ]; do n=$((n+1)); sleep 0.05; done
  exit 28
fi
echo "$mode $name" >> events
if [ "$SCENARIO" = interrupt ]; then
  # No transfer can finish until all four workers have started.
  touch "$name.started"
  n=0
  while [ "$(ls *.started | wc -l)" -lt 4 ]; do
    n=$((n+1)); [ "$n" -lt 100 ] || exit 28
    sleep 0.03
  done
  if [ "$name" = dataagent-latest-amd64.tar.gz ]; then head -c 32 "$name" > "$out"; exit 18; fi
fi
if [ "$mode" = resume ]; then
  test "$(wc -c < "$out")" -eq 32
  if [ "$SCENARIO" = noRange ]; then exit 33; fi
  tail -c +33 "$name" >> "$out"
else
  cp "$name" "$out"
fi
if [ "$SCENARIO" = corrupt ] && [ "$name" = embedding-test-amd64.tar.gz ]; then echo bad > "$out"; fi
echo "done $name" >> events
`,
  );
  write(
    "docker",
    `#!/bin/sh
set -eu
case "$*" in
  'info --format '*) echo linux/amd64 ;;
  'compose '*' pull --policy always --quiet')
    echo pull >> events
    case "$SCENARIO" in hub|missing|invalid|broken) exit 0 ;; esac
    echo 'connection timed out' >&2; exit 1 ;;
  'compose '*' pull '*) echo "unexpected pull policy" >&2; exit 1 ;;
  'compose '*config*) echo verify >> events ;;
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
    for image do :; done
    image=$(basename "$image" | cut -d: -f1)
    test -f "$image.loaded" || exit 1 ;;
  'image load '*)
    image=$(basename "$4" | cut -d- -f1)
    mkdir importing
    echo "load $image" >> events
    touch "$image.loaded"
    rmdir importing ;;
esac
`,
  );

  function run(scenario, source = "oss") {
    write("events", "");
    const result = spawnSync(
      "sh",
      ["install.sh", "--source", source, "--json"],
      {
        cwd: root,
        timeout: 15000,
        encoding: "utf8",
        env: { PATH: root + ":" + process.env.PATH, SCENARIO: scenario },
      },
    );
    assert.ifError(result.error);
    assert.doesNotMatch(result.stdout + result.stderr, /YW-1{32}/);
    const success = [
      "resume",
      "noRange",
      "hub",
      "refresh",
      "missing",
      "invalid",
    ].includes(scenario);
    assert.equal(result.status, success ? 0 : 1, result.stderr);
    const events = read("events").trim().split("\n");
    if (!success) assert.doesNotMatch(read("events"), /load /);
    return { events, stderr: result.stderr };
  }

  const cache = "yiwen-dataagent/.download";
  const loads = names.map((name) => "load " + name);
  const reset = () => {
    rmSync(file("yiwen-dataagent"), { recursive: true });
    for (const name of names) rmSync(file(name + ".loaded"), { force: true });
    for (const archive of files)
      rmSync(file(archive + ".started"), { force: true });
  };
  assert.deepEqual(run("hub", "auto").events, ["verify", "pull"]);
  assert.deepEqual(run("hub", "auto").events, [""]);
  reset();
  for (const mode of ["missing", "invalid"]) {
    assert.match(run(mode, "hub").stderr, /Free edition only/);
    assert.doesNotMatch(read("yiwen-dataagent/compose.yaml"), /machine-id/);
    assert.match(
      read("yiwen-dataagent/compose.yaml"),
      /storage:\/app\/storage/,
    );
    reset();
  }
  assert.match(run("broken", "hub").stderr, /Host check failed/);
  reset();
  for (const mode of ["resume", "noRange", "refresh"]) {
    const initial = run("interrupt", "auto");
    assert.deepEqual(initial.events.slice(0, 2), ["verify", "pull"]);
    assert.equal(
      initial.events.filter((s) => s.startsWith("done ")).length,
      3,
      initial.stderr + initial.events,
    );
    assert.equal(readFileSync(file(cache + "/images/" + app)).length, 32);
    if (mode === "refresh") {
      createMirror(root, "amd64", "eeddcc");
      const old = "compose-latest-amd64.yaml";
      write(old, read(old).replace(/^.*machine-id.*\n/m, ""));
    }
    const retry = run(mode, "auto");
    assert.deepEqual(retry.events, [
      ...(mode === "refresh" ? [] : ["resume " + app]),
      ...(mode === "resume" ? [] : ["full " + app]),
      "done " + app,
      "verify",
      ...loads,
      ...(mode === "refresh" ? ["verify"] : []),
    ]);
    assert.match(
      read("yiwen-dataagent/compose.yaml"),
      /target: \/run\/yiwen\/machine-id/,
    );
    assert.ok(!existsSync(file(cache)));
    assert.deepEqual(run("hub", "auto").events, [""]);
    reset();
  }
  // Simulate an agent cancelling just the parent shell, not its process group.
  write("events", "");
  const cancelled = spawnSync(
    "sh",
    [
      "-c",
      `
    sh install.sh --source oss &
    parent=$!
    n=0
    while [ "$(wc -l < events)" -lt 4 ] && [ "$n" -lt 100 ]; do
      sleep 0.03; n=$((n+1))
    done
    kill -TERM "$parent"
    wait "$parent"
  `,
    ],
    {
      cwd: root,
      timeout: 10000,
      encoding: "utf8",
      env: { PATH: root + ":" + process.env.PATH, SCENARIO: "cancel" },
    },
  );
  assert.equal(cancelled.status, 1, cancelled.stderr);
  assert.equal(read("events").match(/^stopped /gm)?.length, 4, read("events"));
  assert.ok(existsSync(file(cache)));
  const corrupt = run("corrupt");
  assert.match(corrupt.stderr, /mismatched OSS package: embedding/);
  assert.equal(corrupt.events.at(-1), "verify");
  assert.equal(corrupt.events.filter((s) => s.startsWith("done ")).length, 4);
  const manifest = "manifest-latest-amd64.json";
  write(manifest, read(manifest).replace(files[1], "../bad.tar.gz"));
  assert.match(run("wrongPath").stderr, /Invalid OSS latest manifest/);
  reset();
  createMirror(root, "amd64");
  const compose = "compose-latest-amd64.yaml";
  write(compose, read(compose).replace("abcdef", "abcdef12"));
  assert.match(run("mixed").stderr, /latest changed/);
  console.log(
    "PASS: parallel OSS transfers, resume, Range fallback, verification gate and ordered imports",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
