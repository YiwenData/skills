import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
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
// The installer tracks the product channel, not one particular product build.
// These hashes are maintainer metadata only; they are not installer inputs.
const version = "main";
const installer = "deploy/install.sh";
const windows = "deploy/install.ps1";
const skill = "skills/dataagent-deploy/SKILL.md";
mkdirSync("skills/dataagent-deploy/scripts", { recursive: true });
for (const path of [installer, windows]) {
  writeFileSync(
    "skills/dataagent-deploy/scripts/" + path.slice(7),
    readFileSync(path),
  );
}
const artifacts = {
  "compose.yaml": "deploy/compose.yaml",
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
writeFileSync(
  "deploy/version.json",
  JSON.stringify({ version, channel: "latest", files }, null, 2) + "\n",
);
