import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { ossPins } from "./oss-pins.mjs";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const read = (name) => readFileSync("src/" + name, "utf8");
let compose = read("compose.in");
for (const file of ["bootstrap.mjs", "init.sh", "start.mjs"]) {
  // Escape Compose interpolation in embedded scripts, not in the template.
  const body = read(file)
    .trimEnd()
    .replaceAll("$", () => "$$")
    .split("\n")
    .map((line) => (line ? "      " + line : ""))
    .join("\n");
  compose += "  " + file + ":\n    content: |\n" + body + "\n";
}
writeFileSync("deploy/compose.yaml", compose);
const hash = createHash("sha256").update(compose).digest("hex");
writeFileSync("deploy/compose.yaml.sha256", hash + "  compose.yaml\n");
const installer = "deploy/install.sh";
const version = "v0.1.0-preview.10";
const manifests = {
  amd64: JSON.parse(read("oss/amd64.json")),
  arm64: JSON.parse(read("oss/arm64.json")),
};
const pins = ossPins(compose, manifests);
const script = readFileSync(installer, "utf8")
  .replace(/^expected='[^']*'$/m, "expected='" + hash + "'")
  .replace(
    /(# BEGIN generated OSS pins)\n[\s\S]*?(# END generated OSS pins)/,
    "$1\n" + pins + "\n$2",
  );
if (!script.includes(pins)) throw Error("Missing OSS pin markers");
writeFileSync(installer, script);
// npx installations can carry the verified installer to a GitHub-restricted host.
mkdirSync("skills/dataagent-deploy/scripts", { recursive: true });
writeFileSync("skills/dataagent-deploy/scripts/install.sh", script);
const windows = "deploy/install.ps1";
const base =
  "https://raw.githubusercontent.com/YiwenData/skills/" + version + "/";
const release = [
  "# BEGIN generated release",
  "$hubUrl = '" + base + "deploy/compose.yaml'",
  "$hubHash = '" + hash + "'",
  "$pins = @'",
  JSON.stringify(manifests, null, 2),
  "'@ | ConvertFrom-Json",
  "# END generated release",
].join("\n");
const powershell = readFileSync(windows, "utf8").replace(
  /# BEGIN generated release[\s\S]*?# END generated release/,
  () => release,
);
if (!powershell.includes(release)) throw Error("Missing Windows release pins");
writeFileSync(windows, powershell);
writeFileSync("skills/dataagent-deploy/scripts/install.ps1", powershell);
const windowsHash = createHash("sha256").update(powershell).digest("hex");
const skill = "skills/dataagent-deploy/SKILL.md";
const installerHash = createHash("sha256").update(script).digest("hex");
writeFileSync(
  skill,
  readFileSync(skill, "utf8")
    .replace(
      /^installer_sha256='[^']*'$/m,
      "installer_sha256='" + installerHash + "'",
    )
    .replace(
      /^\$installerHash = '[^']*'$/m,
      () => "$installerHash = '" + windowsHash + "'",
    ),
);
const artifacts = {
  "compose.yaml": "deploy/compose.yaml",
  "compose.yaml.sha256": "deploy/compose.yaml.sha256",
  "install.sh": installer,
  "install.ps1": windows,
  "SKILL.md": skill,
};
const files = Object.fromEntries(
  Object.entries(artifacts).map(([name, path]) => [
    name,
    {
      url:
        "https://raw.githubusercontent.com/YiwenData/skills/" +
        version +
        "/" +
        path,
      sha256: createHash("sha256").update(readFileSync(path)).digest("hex"),
    },
  ]),
);
const instructions = readFileSync(skill, "utf8");
if (
  !instructions.includes(windowsHash) ||
  !instructions.includes(files["install.ps1"].url) ||
  !instructions.includes(installerHash) ||
  !instructions.includes(files["install.sh"].url) ||
  !script.includes(files["compose.yaml"].url) ||
  !script.includes(hash)
)
  throw Error("Check pinned release URLs and checksums");
writeFileSync(
  "deploy/version.json",
  JSON.stringify({ version, channel: "preview", files }, null, 2) + "\n",
);
