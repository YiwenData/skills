import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
// These are the only two redistributable setup assets. No checkout or
// download of the application is needed on the target host.
const setup =
  (process.env.DATAAGENT_ROOT || "../dataagent3") + "/scripts/docker/setup/";
const read = (name) => {
  if (name === "setup-server.mjs")
    return readFileSync(setup + "server.mjs", "utf8");
  if (name === "setup.html") return readFileSync(setup + name, "utf8");
  return readFileSync("src/" + name, "utf8");
};
let compose = read("compose.in");
for (const file of [
  "bootstrap.mjs",
  "init.sh",
  "start.mjs",
  "setup-server.mjs",
  "setup.html",
  "setup-embedding.mjs",
]) {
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
writeFileSync(
  installer,
  readFileSync(installer, "utf8").replace(
    /^expected='[^']*'$/m,
    "expected='" + hash + "'",
  ),
);
const version = "v0.1.0-preview.5";
const skill = "skills/dataagent-deploy/SKILL.md";
// Only refresh the matching candidate, never the current public pin.
const instructions = readFileSync(skill, "utf8");
const start = instructions.indexOf("/" + version + "/deploy/compose.yaml");
if (start < 0) throw Error("Missing candidate instructions for " + version);
writeFileSync(
  skill,
  instructions.slice(0, start) +
    instructions
      .slice(start)
      .replace(
        /'(?:COMPOSE_HASH|[0-9a-f]{64})' \| sha256sum/,
        "'" + hash + "' | sha256sum",
      ),
);
const artifacts = {
  "compose.yaml": "deploy/compose.yaml",
  "compose.yaml.sha256": "deploy/compose.yaml.sha256",
  "install.sh": installer,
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
for (const file of [skill, installer]) {
  const source = readFileSync(file, "utf8");
  if (!source.includes(hash) || !source.includes(files["compose.yaml"].url))
    throw Error("Check pinned URL and digest: " + file);
}
writeFileSync(
  "deploy/version.json",
  JSON.stringify({ version, channel: "preview", files }, null, 2) + "\n",
);
