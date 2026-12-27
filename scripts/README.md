# Stage offline Docker archives

Maintainers only. Use Node 24 and Docker with Compose and platform-aware image inspect/save. Run from this repository's root on a machine that can run the target Linux architecture. The three dependency pins in [Compose](../deploy/compose.yaml) and the approved DataAgent index digest must already exist locally for that platform. For an unpublished [Embedding build](../embedding/README.md), keep its OCI file at `.local-release/embedding.oci.tar` and import the target platform into Docker first. For classic Docker stores that cannot attach one index digest to two platforms, import each platform by its manifest digest or from a verified local OCI build. Place the original index and platform manifest JSON blobs at `.local-release/blobs/sha256/<hex>` (no extra newline). The packer checks both digests before using the selected platform’s config ID. For the embedding tar fallback, the packer checks the OCI index and platform manifest against the pin before looking up the image by ID.

```sh
node tests/pack-images.mjs
node scripts/pack-images.mjs arm64 "sha256:<64 hex digits>" # or amd64
```

Output: `.local-release/offline/<build-version>/linux-<arch>/`. The packer reads the product version from the application image, not the Skill tag. Keep the dependency tags in [pack-images.mjs](pack-images.mjs) aligned with their source digests when bumping Compose pins. Each archive includes the component tag and Linux architecture in its filename. Filenames mirror the Hub tags without timestamps or hash suffixes. Only the local staging directory uses the full support version. The manifest records immutable digests and local load tags. Reusing the same output directory or conflicting Docker tags fails rather than overwriting a release.

The packer creates local `dataagent-offline/*` tags and a matching Compose file, not a registry push or an upload. Verify the staged files before distribution. On a disposable Docker host of the same architecture, use the trusted staging directory and run:

```sh
set -e
dir=.local-release/offline/3.0.0-alpha.1.20261224185657/linux-arm64
(
  cd "$dir"
  shasum -a 256 -c SHA256SUMS
  for file in *.tar.gz; do docker load -i "$file"; done
)
node tests/smoke.mjs "$dir/compose.yaml"
```

The smoke test uses a disposable project and disables image pulls for the supplied offline Compose file. Keep archives out of Git; only stage the four archives listed in `manifest.json`, the manifest, `compose.yaml` and `SHA256SUMS`. Never distribute the entire working directory.

## Publish the latest channel

The one-click installer uses `yiask/dataagent3:latest`. Always pass the exact
approved build digest to the packer, never a local `latest` tag. The DataAgent
release workflow publishes the same archives to versioned names and to
`dataagent-latest-<arch>.tar.gz`, with separate dependency filenames. It uploads
`compose-latest-<arch>.yaml` and then `manifest-latest-<arch>.json`. Maintain the
manifest's two-space layout and image order: DataAgent, PostgreSQL, Redis,
Embedding. The POSIX installer reads those fields without requiring jq or Node.

No product hashes are copied into the Skill. When the **installer** changes,
run `node src/build.mjs` to sync the bundled copies, then `node tests/setup-assets.mjs`,
`node tests/installer.mjs`, `node tests/installer-windows.mjs` (requires pwsh) and
`node tests/pack-images.mjs`. Never move historical Git tags.
