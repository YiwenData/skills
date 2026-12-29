// Public channel shape emitted by DataAgent's mirror.mjs. No external services.
import { execFileSync } from "node:child_process";
import { writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

export function createMirror(dir, arch, release = "abcdef") {
  const write = (file, data) => writeFileSync(join(dir, file), data);
  const images = {};
  const composeFile = "compose-latest-" + arch + ".yaml";
  const header = "name: yiwen-quickstart\nx-app: &app ";
  const volumes =
    "    volumes:\n      - storage:/app/storage\n" +
    "      - {type: bind, source: /etc/machine-id, target: /run/yiwen/machine-id, read_only: true, bind: {create_host_path: false}}\n    tmpfs:\n      - /run/yiwen\n";
  write("compose.yaml", header + "yiask/dataagent3:latest\n" + volumes);
  let offline = header;
  for (const name of ["dataagent", "pgvector", "redis", "embedding"]) {
    const app = name === "dataagent";
    const file =
      name + "-" + (app ? "latest" : "test") + "-" + arch + ".tar.gz";
    const image =
      "dataagent-offline/" +
      name +
      ":3.0.0-" +
      arch +
      "-" +
      (app ? release : "123abc");
    // Dependencies are not republished when the app moves.
    if (app || release === "abcdef") {
      write("manifest.json", JSON.stringify([{ RepoTags: [image] }]));
      execFileSync("tar", ["-czf", file, "manifest.json"], { cwd: dir });
    }
    images[name === "pgvector" ? "postgres" : name] = {
      file,
      image,
      bytes: statSync(join(dir, file)).size,
    };
    offline += (app ? "" : "    image: ") + image + "\n";
  }
  write(composeFile, offline + volumes);
  write(
    "manifest-latest-" + arch + ".json",
    JSON.stringify(
      {
        platform: "linux/" + arch,
        composeFile,
        images,
      },
      null,
      2,
    ),
  );
  return Object.values(images).map((item) => item.file);
}
