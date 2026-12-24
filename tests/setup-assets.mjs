// Source-free quickstarts on the pinned legacy image must embed the same
// initializer the default DataAgent image and development server use.
import { strict as assert } from "node:assert";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const read = (path) => readFileSync(path, "utf8");
const setup =
  (process.env.DATAAGENT_ROOT || "../dataagent3") + "/scripts/docker/setup/";
const compose = read("deploy/compose.yaml");
for (const [name, source] of [
  ["setup.html", "setup.html"],
  ["setup-server.mjs", "server.mjs"],
]) {
  const body = compose.split("  " + name + ":\n    content: |\n")[1];
  assert.ok(body);
  const embedded = body
    .split(/\n  [^ ]/)[0]
    .replace(/^      /gm, "")
    .replaceAll("$$", "$");
  assert.equal(embedded.trimEnd(), read(setup + source).trimEnd());
}
const { version, files } = JSON.parse(read("deploy/version.json"));
for (const { url, sha256 } of Object.values(files)) {
  assert.equal(hash("sha256", read(url.split("/" + version + "/")[1])), sha256);
}
assert.ok(
  read("skills/dataagent-deploy/SKILL.md").includes(
    files["compose.yaml"].sha256,
  ),
);
console.log(
  "PASS: shared setup assets, Compose escaping and release checksums",
);
