import { strict as assert } from "node:assert";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const read = (path) => readFileSync(path, "utf8");
const compose = read("deploy/compose.yaml");
assert.doesNotMatch(
  compose,
  /setup-link|setup-code|setup-embedding|setup-server|setup\.html|admin\.json|initialAdmin|needs_admin/,
);
assert.ok(compose.includes('client: { app: { title: "亿问DataAgent" } }'));
assert.match(compose, /EMBEDDING_BASE_URL: http:\/\/embedding:8080\/v1/);
assert.match(compose, /EMBEDDING_MODEL: bge-small-zh-v1\.5/);
assert.match(compose, /EMBEDDING_DIMENSIONS: "512"/);
assert.match(compose, /embedding: \{condition: service_healthy\}/);
assert.doesNotMatch(read("deploy/install.sh"), /setup-link|needs_admin/);
for (const name of ["bootstrap.mjs", "start.mjs", "init.sh"]) {
  const body = compose.split("  " + name + ":\n    content: |\n")[1];
  assert.ok(body);
  const embedded = body
    .split(/\n  [^ ]/)[0]
    .replace(/^      /gm, "")
    .replaceAll("$$", "$");
  assert.equal(embedded.trimEnd(), read("src/" + name).trimEnd());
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
for (const path of [
  "README.md",
  "README.en.md",
  "skills/dataagent-deploy/SKILL.md",
]) {
  const content = read(path);
  assert.ok(content.includes(files["compose.yaml"].url), path);
  assert.ok(content.includes("admin123"), path);
  assert.doesNotMatch(
    content,
    /preview\.4\/deploy|needs_admin|尚未发布|[Uu]nreleased candidate/,
  );
}
console.log(
  "PASS: application-owned initialization, Compose escaping and release checksums",
);
