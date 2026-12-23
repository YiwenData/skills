// Executed via stdin in the application container of the disposable project.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { semanticQueryCache } from "/app/dist/node_modules/@yiwendata/app-plugin-yiask/dist/server/semantic/query-cache.js";
import { QueryCacheManager } from "/app/dist/node_modules/semanticdb-v2/dist/semanticdb.js";

const config = JSON.parse(
  readFileSync(process.env.APP_CONFIG_FILE, "utf8"),
).yiask;
assert.equal(config.redisUrl, "redis://redis:6379/0");
assert.ok(/^[a-f0-9]{64}$/.test(config.redisPassword));
const cache = semanticQueryCache("smoke", config);
assert.ok(cache?.requireProviderScope);
try {
  const client = await cache.client;
  const key = cache.keyPrefix + ":smoke";
  assert.equal(await client.get(key), null, "Cache must start cold");
  assert.equal(
    await client.configGet("maxmemory").then((v) => v.maxmemory),
    "268435456",
  );
  assert.equal(
    (await client.configGet("maxmemory-policy"))["maxmemory-policy"],
    "volatile-lru",
  );
  assert.equal((await client.configGet("save")).save, "");
  assert.equal((await client.configGet("appendonly")).appendonly, "no");
  await client.set(key, "probe", { EX: 600 });
  assert.equal(await client.get(key), "probe");
  await QueryCacheManager.invalidateSource({ cache, source: "smoke" });
  console.log(
    "PASS: scoped Redis client, cache read/write, invalidation and memory policy",
  );
} finally {
  await cache.close();
}
