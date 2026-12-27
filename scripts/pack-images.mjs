// Maintainer-only: stage Docker archives from locally available, pinned images.
// No pulls, registry credentials, or uploads. See scripts/README.md.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { fileURLToPath } from "node:url";

// Record tags against immutable pins, not floating names resolved at pack time.
const tags = {
  "5b07d56d9dff59b4dcfa6bb385f1870c9c4a2f30389bab4444e8d361e0739061": [
    "postgres",
    "pg17-trixie",
  ],
  "7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe": [
    "redis",
    "7.4-alpine",
  ],
  "4b02443f17ee0e17c0ec0b98e870cf1600d57e47c6b474c2be8d2b57e4faba4e": [
    "embedding",
    "embedding-bge-small-zh-v1.5-int8-1",
  ],
};

export function archive(service, source, version, arch) {
  if (!["amd64", "arm64"].includes(arch))
    throw Error("Expected amd64 or arm64");
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))
    throw Error("Invalid DataAgent version: " + version);
  const pin = source.match(/@sha256:([a-f0-9]{64})$/)?.[1];
  const name = service === "postgres" ? "pgvector" : service;
  const [expected, dependencyTag] = tags[pin] ?? [];
  const tag =
    name === "dataagent"
      ? version
      : expected === service
        ? dependencyTag
        : undefined;
  if (!pin || !tag) throw Error("Missing digest or release tag for " + source);
  // Mirror the upstream tag in the public filename. Keep the local load tag
  // digest-specific so importing a hotfix does not retag a running deployment.
  const suffix = pin.slice(0, 12);
  const label = name === "embedding" ? tag : name + "-" + tag;
  return {
    source,
    tag,
    file: label + "-" + arch + ".tar.gz",
    image: "dataagent-offline/" + name + ":" + tag + "-" + arch + "-" + suffix,
  };
}

const sha = (data) => createHash("sha256").update(data).digest("hex");
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();

// Classic Docker cannot associate the same index digest with two architectures.
// Resolve by config ID only after checking both levels of the pinned OCI metadata.
export function pinnedId(source, arch, readBlob) {
  const blob = (digest) => {
    if (!/^sha256:[a-f0-9]{64}$/.test(digest))
      throw Error("Invalid OCI digest");
    const bytes = readBlob("blobs/" + digest.replace(":", "/"));
    if ("sha256:" + sha(bytes) !== digest) throw Error("OCI digest mismatch");
    return JSON.parse(bytes);
  };
  const index = blob(source.split("@")[1]);
  const entry = index.manifests.find(
    ({ platform }) => platform.os === "linux" && platform.architecture === arch,
  );
  if (!entry) throw Error("Missing image architecture: " + arch);
  const id = blob(entry.digest).config.digest;
  if (!/^sha256:[a-f0-9]{64}$/.test(id)) throw Error("Invalid config ID");
  return id;
}

function localRef(source, arch) {
  const index =
    ".local-release/blobs/" + source.split("@")[1].replace(":", "/");
  if (existsSync(index))
    return pinnedId(source, arch, (path) =>
      readFileSync(".local-release/" + path),
    );
  if (
    tags[source.split("@sha256:")[1]]?.[0] === "embedding" &&
    existsSync(".local-release/embedding.oci.tar")
  )
    return pinnedId(source, arch, (path) =>
      execFileSync("tar", ["-xOf", ".local-release/embedding.oci.tar", path]),
    );
  return source;
}

async function save(item, platform, directory) {
  const existing = docker("image", "ls", "--no-trunc", "-q", item.image);
  if (existing && existing !== item.id)
    throw Error("Local tag conflict: " + item.image);
  if (!existing) docker("tag", item.id, item.image);
  const child = spawn(
    "docker",
    ["image", "save", "--platform", platform, item.image],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const hash = createHash("sha256");
  const gzip = createGzip({ level: 1 });
  gzip.on("data", (chunk) => hash.update(chunk));
  const output = createWriteStream(directory + "/" + item.file, {
    flags: "wx",
  });
  await Promise.all([
    new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code) =>
        code === 0 ? resolve() : reject(Error("Export failed: " + item.file)),
      );
    }),
    pipeline(child.stdout, gzip, output),
  ]);
  item.sha256 = hash.digest("hex");
  item.bytes = output.bytesWritten;
  console.log(item.file, item.bytes);
}

async function pack(arch, digest) {
  if (!["amd64", "arm64"].includes(arch) || !digest)
    throw Error(
      "Usage: node scripts/pack-images.mjs <amd64|arm64> sha256:<app-index>",
    );
  process.chdir(fileURLToPath(new URL("..", import.meta.url)));
  const platform = "linux/" + arch;
  const path = "deploy/compose.yaml";
  let compose = readFileSync(path, "utf8");
  if (
    sha(compose) !==
    JSON.parse(readFileSync("deploy/version.json")).files["compose.yaml"].sha256
  )
    throw Error("Compose checksum mismatch; run node src/build.mjs");
  const { services } = JSON.parse(
    docker(
      "compose",
      "--env-file",
      "/dev/null",
      "-f",
      path,
      "config",
      "--format",
      "json",
    ),
  );
  // The quickstart follows latest. Pack only the explicit release being mirrored,
  // not whatever latest happens to point to on this machine.
  if (!/^sha256:[a-f0-9]{64}$/.test(digest))
    throw Error("Invalid app index digest");
  const original = services.dataagent.image;
  if (
    original !== "yiask/dataagent3:latest" ||
    services.bootstrap.image !== original
  )
    throw Error("Expected bootstrap and DataAgent to share the latest image");
  services.dataagent.image = "yiask/dataagent3@" + digest;
  compose = compose.replaceAll(original, services.dataagent.image);
  const { version, dataagentBuildVersion: buildVersion } = JSON.parse(
    docker(
      "run",
      "--rm",
      "--platform",
      platform,
      "--pull=never",
      "--network=none",
      "--read-only",
      "--entrypoint",
      "node",
      localRef(services.dataagent.image, arch),
      "-p",
      'const {version,dataagentBuildVersion}=require("/app/dist/package.json");JSON.stringify({version,dataagentBuildVersion})',
    ),
  );
  if (
    !buildVersion?.startsWith(version + ".") ||
    !/^\d{14}$/.test(buildVersion.slice(version.length + 1))
  )
    throw Error("Expected a stamped release image");

  const images = {};
  for (const key of ["dataagent", "postgres", "redis", "embedding"]) {
    const source = services[key].image;
    const item = archive(key, source, version, arch);
    const ref = localRef(source, arch);
    item.id = docker(
      "image",
      "inspect",
      "--platform",
      platform,
      "--format",
      "{{.Id}}",
      ref,
    );
    images[key] = item;
    if (!compose.includes(source))
      throw Error("Missing literal image pin: " + source);
    compose = compose.replaceAll(source, item.image);
  }
  if (compose.includes("@sha256:")) throw Error("Unpackaged image in Compose");
  const parent = ".local-release/offline/" + buildVersion;
  const target = parent + "/linux-" + arch;
  if (existsSync(target))
    throw Error("Refusing to overwrite an existing release: " + target);
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(parent + "/.staging-");
  try {
    for (const item of Object.values(images)) await save(item, platform, dir);
    const write = (file, text) =>
      writeFileSync(dir + "/" + file, text, { flag: "wx" });
    write("compose.yaml", compose);
    const manifest =
      JSON.stringify(
        {
          version,
          buildVersion,
          platform,
          composeSha256: sha(compose),
          images,
        },
        null,
        2,
      ) + "\n";
    write("manifest.json", manifest);
    write(
      "SHA256SUMS",
      Object.values(images)
        .map((i) => i.sha256 + "  " + i.file + "\n")
        .join("") +
        sha(compose) +
        "  compose.yaml\n" +
        sha(manifest) +
        "  manifest.json\n",
    );
    renameSync(dir, target);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

if (import.meta.main) await pack(process.argv[2], process.argv[3]);
