# Stage offline Docker archives

Maintainers only. Use Node 24 and Docker with Compose and platform-aware image inspect/save. Run from this repository's root on a machine that can run the target Linux architecture. The four [Compose](../deploy/compose.yaml) image pins must already exist locally for that platform. For an unpublished [Embedding build](../embedding/README.md), keep its OCI file at `.local-release/embedding.oci.tar` and import the target platform into Docker first. For classic Docker stores that cannot attach one index digest to two platforms, import each platform by its manifest digest or from a verified local OCI build. Place the original index and platform manifest JSON blobs at `.local-release/blobs/sha256/<hex>` (no extra newline). The packer checks both digests before using the selected platform’s config ID. For the embedding tar fallback, the packer checks the OCI index and platform manifest against the pin before looking up the image by ID.

```sh
node tests/pack-images.mjs
node scripts/pack-images.mjs arm64  # or amd64; default: the Compose pin
# To package a stamped hotfix already pulled by its verified Hub index digest:
# node scripts/pack-images.mjs arm64 "sha256:<64 hex digits>"
```

Output: `.local-release/offline/<build-version>/linux-<arch>/`. The packer reads the product version from the application image, not the Skill tag. Keep the dependency tags in [pack-images.mjs](pack-images.mjs) aligned with their source digests when bumping Compose pins. Each archive includes the component tag and Linux architecture in its filename. Filenames mirror the Hub tags without timestamps or hash suffixes. Only the local staging directory uses the full support version (the base version for legacy images). The manifest records immutable digests and local load tags. Reusing the same output directory or conflicting Docker tags fails rather than overwriting a release.

The packer creates local `dataagent-offline/*` tags and a matching Compose file, not a registry push or an upload. Verify the staged files before distribution. On a disposable Docker host of the same architecture, use the trusted staging directory and run:

```sh
set -e
dir=.local-release/offline/3.0.0-alpha.1/linux-arm64
(
  cd "$dir"
  shasum -a 256 -c SHA256SUMS
  for file in *.tar.gz; do docker load -i "$file"; done
)
node tests/smoke.mjs "$dir/compose.yaml"
```

The smoke test uses a disposable project and disables image pulls for the supplied offline Compose file. Keep archives out of Git; only stage the four archives listed in `manifest.json`, the manifest, `compose.yaml` and `SHA256SUMS`. Never distribute the entire working directory.

## Pin a verified OSS mirror

After publishing and verifying both architectures, copy the **public**
`manifest-<product-tag>-<arch>.json` files from that release to
`src/oss/amd64.json` and `src/oss/arm64.json`. Keep the source digests in
`src/compose.in` aligned. Run `node src/build.mjs` to validate both offline
Compose checksums and embed the trusted pins into the installer. This also
refreshes the bundled Skill copy and its installer checksum. Do not edit the
generated pin block or the bundled script. Run `node tests/setup-assets.mjs`,
`node tests/installer.mjs` and `node tests/pack-images.mjs`. Use a new Skill
release for changed pins; never move an existing Git tag. If the mirror is
overwritten, old installers fail closed rather than trusting new hashes at
runtime.
