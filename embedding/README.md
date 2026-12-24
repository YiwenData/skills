# CPU embedding image

For the quickstart only. The standalone app, older deployments and desktop do not start this container. The private service exposes an OpenAI-compatible embedding endpoint only to DataAgent. Keep it on the internal network; there is no external authentication. It does not receive a database connection, storage mount or chat API credentials.

- [BAAI/bge-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5) ([MIT notice](LICENSE.model)), [Xenova ONNX conversion](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781). Chinese retrieval, int8, normalized CLS vectors, 512 dimensions, truncation at 512 tokens. The server runs a real inference before becoming healthy.
- [assets.lock](assets.lock) pins both model files and the Python wheels by SHA-256. Only release maintainers run the download step. The build verifies the inputs again with networking disabled. Neither the tokenizer nor the inference runtime fetches model files at startup.
- First boot uses the application seed and authorized model-service APIs before Web starts. Do not seed a chat model. A nonzero selection revision, including explicit disable, is never replaced. Keep the model identifier immutable for a given embedding space; changing weights or pooling requires a new identifier.

From the repository root, stage a multi-platform release (does not push):

```sh
mkdir -p .local-release
sh embedding/fetch.sh
docker buildx build --platform linux/amd64,linux/arm64 --provenance=false \
  -t yiask/dataagent3:embedding-bge-small-zh-v1.5-int8-1 \
  --output type=oci,dest=.local-release/embedding.oci.tar \
  --metadata-file .local-release/build.json embedding
```

Use a new, unused tag per release. Publish the verified index without changing digests. Pin the resulting **index** digest (not a single platform) in the embedding service of `src/compose.in`, rebuild with `node src/build.mjs`, then run `node tests/smoke.mjs` before publishing the installer. Never commit downloaded assets, OCI archives or credentials.
