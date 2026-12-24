import { strict as assert } from "node:assert";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ossPins } from "../src/oss-pins.mjs";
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
const skill = read("skills/dataagent-deploy/SKILL.md");
const installer = read("deploy/install.sh");
assert.equal(read("skills/dataagent-deploy/scripts/install.sh"), installer);
const windows = read("deploy/install.ps1");
assert.equal(read("skills/dataagent-deploy/scripts/install.ps1"), windows);
assert.ok(skill.includes(files["install.ps1"].sha256));
assert.ok(skill.includes(files["install.ps1"].url));
assert.ok(windows.includes(files["compose.yaml"].url));
assert.ok(windows.includes(files["compose.yaml"].sha256));
assert.doesNotMatch(
  windows,
  /wsl\.exe|--accept-license|Set-ExecutionPolicy|Restart-Computer|--always-run-service/i,
);
assert.ok(windows.includes("Get-AuthenticodeSignature"));
assert.ok(windows.includes("SignerCertificate.GetNameInfo"));
assert.ok(skill.includes(files["install.sh"].sha256));
assert.ok(skill.includes(files["install.sh"].url));
assert.ok(installer.includes(files["compose.yaml"].url));
assert.ok(installer.includes(files["compose.yaml"].sha256));
const manifests = Object.fromEntries(
  ["amd64", "arm64"].map((arch) => [
    arch,
    JSON.parse(read("src/oss/" + arch + ".json")),
  ]),
);
assert.ok(installer.includes(ossPins(compose, manifests)));
assert.ok(windows.includes(JSON.stringify(manifests, null, 2)));
assert.throws(
  () => ossPins(compose.replace("image: redis@", "image: other@"), manifests),
  /Stale OSS pin/,
);
manifests.arm64.composeSha256 = "0".repeat(64);
assert.throws(() => ossPins(compose, manifests), /OSS Compose differs/);
for (const path of [
  "README.md",
  "README.en.md",
  "skills/dataagent-deploy/SKILL.md",
]) {
  const content = read(path);
  if (content !== skill)
    assert.ok(content.includes(files["compose.yaml"].url), path);
  assert.ok(content.includes(files["install.ps1"].url), path);
  assert.ok(content.includes("--source oss"), path);
  assert.ok(content.includes("admin123"), path);
  assert.doesNotMatch(
    content,
    /preview\.[45]\/deploy|needs_admin|尚未发布|[Uu]nreleased candidate/,
  );
}
console.log(
  "PASS: application-owned initialization, Compose escaping and release checksums",
);
