import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hash } from "node:crypto";
import { archive, pinnedId } from "../scripts/pack-images.mjs";

const compose = readFileSync(
  new URL("../deploy/compose.yaml", import.meta.url),
  "utf8",
);
const app = "yiask/dataagent3@sha256:" + "b".repeat(64);
assert.match(compose, /yiask\/dataagent3:latest/);
const [pg, redis, embedding] = compose.match(/[\w/.-]+@sha256:[a-f0-9]{64}/g);
for (const arch of ["amd64", "arm64"]) {
  const pack = (service, pin, version = "3.0.0-alpha.1") =>
    archive(service, pin, version, arch);
  const suffix = "-" + arch + ".tar.gz";
  assert.equal(pack("dataagent", app).file, "dataagent-3.0.0-alpha.1" + suffix);
  assert.equal(
    pack("dataagent", app, "3.1.0").file,
    "dataagent-3.1.0" + suffix,
  );
  for (const [service, pin, label] of [
    ["postgres", pg, "pgvector-pg17-trixie"],
    ["redis", redis, "redis-7.4-alpine"],
    ["embedding", embedding, "embedding-bge-small-zh-v1.5-int8-1"],
  ]) {
    const item = pack(service, pin);
    assert.equal(item.file, label + suffix);
    assert.deepEqual(pack(service, pin, "3.1.0"), item);
    assert.ok(item.image.includes(":" + item.tag + "-" + arch + "-"));
  }
  assert.throws(() => pack("dataagent", app, "../../bad"), /Invalid DataAgent/);
  assert.throws(() => pack("dataagent", "app:latest"), /Missing digest/);
  assert.throws(
    () => pack("redis", "redis@sha256:" + "0".repeat(64)),
    /release tag/,
  );
}
assert.throws(() => archive("dataagent", app, "3.0.0", "x86"), /amd64/);
console.log(
  "PASS: versioned DataAgent and dependency archives for both Linux architectures",
);

const blobs = new Map();
const store = (obj) => {
  const bytes = Buffer.from(JSON.stringify(obj));
  const hex = hash("sha256", bytes);
  blobs.set("blobs/sha256/" + hex, bytes);
  return "sha256:" + hex;
};
const config = "sha256:" + "1".repeat(64);
const digest = store({ config: { digest: config } });
const index = store({
  manifests: [{ digest, platform: { os: "linux", architecture: "arm64" } }],
});
const resolve = (arch) =>
  pinnedId("example@" + index, arch, (path) => blobs.get(path));
assert.equal(resolve("arm64"), config);
assert.throws(() => resolve("amd64"), /Missing image architecture/);
blobs.set("blobs/" + digest.replace(":", "/"), Buffer.from("{}"));
assert.throws(() => resolve("arm64"), /digest mismatch/);
