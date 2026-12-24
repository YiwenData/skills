// Compile reviewed public manifests into the POSIX installer. Never trust new
// checksums fetched from a mutable OSS tag at install time.
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { archive } from "../scripts/pack-images.mjs";

export function ossPins(compose, manifests) {
  const lines = ['case "$arch" in'];
  for (const arch of ["amd64", "arm64"]) {
    const m = manifests[arch];
    assert.equal(m.platform, "linux/" + arch);
    assert.equal(m.buildVersion, manifests.amd64.buildVersion);
    assert.equal(m.version, manifests.amd64.version);
    assert.equal(m.composeFile, "compose-" + m.version + "-" + arch + ".yaml");
    let offline = compose;
    const records = [];
    for (const service of ["dataagent", "postgres", "redis", "embedding"]) {
      const item = m.images[service];
      assert.ok(offline.includes(item.source), "Stale OSS pin: " + service);
      const ref = archive(service, item.source, m.version, arch);
      for (const key of ["image", "tag", "file"]) {
        assert.equal(item[key], ref[key]);
      }
      assert.match(item.id, /^sha256:[0-9a-f]{64}$/);
      assert.match(item.sha256, /^[0-9a-f]{64}$/);
      offline = offline.replaceAll(item.source, item.image);
      assert.ok(Number.isSafeInteger(item.bytes) && item.bytes > 0);
      records.push(
        [item.file, item.sha256, item.image, item.id, item.bytes].join(" "),
      );
    }
    assert.ok(!offline.includes("@sha256:"));
    assert.equal(
      hash("sha256", offline),
      m.composeSha256,
      "OSS Compose differs from pinned Compose for " + arch,
    );
    lines.push(
      "  " + arch + ")",
      "    oss_compose='" + m.composeFile + "'",
      "    oss_hash='" + m.composeSha256 + "'",
      "    archives='" + records.join("\n") + "' ;;",
    );
  }
  lines.push("esac");
  return lines.join("\n");
}
