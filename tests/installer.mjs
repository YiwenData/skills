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
assert.ok(installer.includes('docker image load -i "$work/image.tar.gz"'));
assert.ok(installer.includes("Unexpected image ID after loading"));
assert.ok(installer.includes("# BEGIN generated OSS pins"));
assert.ok(installer.includes("compose-3.0.0-alpha.1-amd64.yaml"));
assert.ok(installer.includes("compose-3.0.0-alpha.1-arm64.yaml"));
assert.ok(!/ossutil|ALIBABA_CLOUD|ACCESS_KEY/.test(installer));
console.log(
  "PASS: installer source selection, fallback and immutable OSS pins",
);
