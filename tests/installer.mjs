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
assert.ok(installer.includes('docker image load -i "$image_dir/$name"'));
assert.ok(installer.includes("pull --policy always"));
assert.ok(installer.includes("up -d --pull never"));
assert.ok(installer.includes("manifest-latest-$arch.json"));
assert.ok(installer.includes("compose-latest-$arch.yaml"));
assert.doesNotMatch(
  installer,
  /sha256sum|shasum|@sha256|docker image save|3\.0\.0-alpha/,
);
assert.ok(installer.includes("--retry-connrefused"));
assert.ok(installer.includes('oss_transfer "$@" -C -'));
assert.ok(installer.includes('download_image "$name" "$bytes" "$image" &'));
assert.ok(installer.includes("for pid in $pids; do"));
assert.ok(installer.includes("checking downloaded packages"));
assert.ok(installer.includes("importing images"));
assert.ok(installer.includes("work=$dest/.download"));
assert.ok(installer.includes("partial downloads retained"));
assert.ok(!installer.includes("Unexpected image ID after loading"));
assert.ok(!installer.includes("containerd"));
assert.ok(!installer.includes("overlay2"));
assert.ok(!/ossutil|ALIBABA_CLOUD|ACCESS_KEY/.test(installer));
console.log("PASS: installer source selection, fallback and latest channel");

await import("./installer-oss.mjs");
