import { strict as assert } from "node:assert";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const read = (path) => readFileSync(path, "utf8");
const compose = read("deploy/compose.yaml");
const mount =
  "      - {type: bind, source: /etc/machine-id, target: /run/yiwen/machine-id, read_only: true, bind: {create_host_path: false}}";
assert.ok(compose.startsWith(read("src/compose.in")));
assert.equal(compose.split(mount).length, 2);
assert.ok(
  compose.split("\n  dataagent:\n")[1].split("\nnetworks:")[0].includes(mount),
);
for (const script of ["deploy/install.ps1", "deploy/install.sh"]) {
  assert.ok(read(script).includes(mount));
  assert.ok(read(script).includes("license.installation"));
}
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
assert.ok(skill.includes(files["install.ps1"].url));
assert.ok(windows.includes(files["compose.yaml"].url));
assert.ok(windows.includes("'pull','--policy','always'"));
assert.ok(windows.includes("manifest-latest-$arch.json"));
assert.ok(windows.includes("compose-latest-$arch.yaml"));
assert.match(compose, /^x-app: &app yiask\/dataagent3:latest$/m);
assert.equal(compose.match(/image: \*app/g)?.length, 2);
assert.equal(compose.match(/@sha256:/g)?.length, 3); // Dependencies only.
assert.doesNotMatch(
  windows,
  /wsl\.exe|--accept-license|Set-ExecutionPolicy|Restart-Computer|--always-run-service/i,
);
assert.ok(windows.includes("Get-AuthenticodeSignature"));
assert.ok(windows.includes("SignerCertificate.GetNameInfo"));
assert.ok(skill.includes(files["install.sh"].url));
assert.ok(installer.includes(files["compose.yaml"].url));
for (const input of [installer, windows, skill])
  assert.doesNotMatch(
    input,
    /Get-FileHash|sha256sum|shasum|installer_sha256|3\.0\.0-alpha|v0\.1\.0-preview/i,
  );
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
  "PASS: application-owned initialization, Compose escaping and latest installers",
);
