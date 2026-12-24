import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const installer = readFileSync(
  new URL("../deploy/install.sh", import.meta.url),
  "utf8",
);
const bundled = readFileSync(
  new URL("../skills/dataagent-deploy/scripts/install.sh", import.meta.url),
  "utf8",
);

assert.equal(bundled, installer);
assert.match(installer, /--source\)\s+\[ "\$#" -ge 2 \]/);
assert.match(installer, /source=auto/);
assert.match(installer, /use_hub\(\)/);
assert.match(installer, /use_oss\(\)/);
assert.ok(
  installer.includes(
    "GitHub or Docker Hub unavailable; switching to OSS (linux/$arch)",
  ),
);
assert.ok(installer.includes('docker image load -i "$image_path"'));
assert.ok(installer.includes("archive_content_digest()"));
assert.ok(installer.includes("Image content digest mismatch"));
assert.ok(installer.includes("Loaded image content does not match"));
assert.ok(installer.includes('docker image save "$image" -o "$verify_tar"'));
assert.ok(installer.includes("--retry-connrefused"));
assert.ok(installer.includes('oss_transfer "$@" -C -'));
assert.ok(installer.includes('download_image "$name" "$bytes" &'));
assert.ok(installer.includes("for pid in $pids; do"));
assert.ok(installer.includes("verifying all downloaded image packages"));
assert.ok(installer.includes("importing verified images"));
assert.ok(installer.includes("work=$dest/.download"));
assert.ok(installer.includes("partial downloads retained"));
assert.ok(!installer.includes("Unexpected image ID after loading"));
assert.ok(!installer.includes("containerd"));
assert.ok(!installer.includes("overlay2"));
assert.ok(installer.includes("# BEGIN generated OSS pins"));
assert.ok(installer.includes("compose-3.0.0-alpha.1-amd64.yaml"));
assert.ok(installer.includes("compose-3.0.0-alpha.1-arm64.yaml"));
assert.ok(!/ossutil|ALIBABA_CLOUD|ACCESS_KEY/.test(installer));
console.log(
  "PASS: installer source selection, fallback and immutable OSS pins",
);

await import("./installer-oss.mjs");
