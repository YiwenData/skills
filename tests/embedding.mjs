// Run only in the disposable smoke project, after the real first boot.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createStandaloneServer } from "/app/dist/server/standalone.js";
import { setupEmbedding } from "/app/dist/setup-embedding.mjs";
import { authorizationToken } from "/app/dist/node_modules/@nocobase/app-plugin-authorization/dist/server/index.js";
import {
  embeddingServicesToken,
  systemStatusToken,
} from "/app/dist/node_modules/@yiwendata/app-plugin-yiask/dist/server/index.js";
import { businessConceptsToken } from "/app/dist/node_modules/@yiwendata/app-plugin-yiask/dist/server/tokens.js";

const model = "bge-small-zh-v1.5";
const url = "http://embedding:8080/v1";
const send = (body) =>
  fetch(url + "/embeddings", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
for (const body of [
  { model, input: [] },
  { model, input: ["x"], dimensions: 1 },
  { model: "wrong", input: ["x"] },
  { model, input: Array(33).fill("x") },
]) {
  assert.equal((await send(body)).status, 400);
}
const response = await send({
  model,
  input: ["订单数量", "订单总数", "新员工入职日期", "业务".repeat(750)],
});
assert.equal(response.status, 200);
const { data } = await response.json();
assert.equal(data.length, 4);
for (const [i, row] of data.entries()) {
  assert.equal(row.index, i);
  assert.equal(row.embedding.length, 512);
  assert.ok(Math.abs(Math.hypot(...row.embedding) - 1) < 1e-5);
}
const score = (n) =>
  data[0].embedding.reduce((s, x, i) => s + x * data[n].embedding[i], 0);
assert.ok(score(1) > score(2) + 0.1);

const key = () => Date.now() + "." + randomUUID();
process.env.YIASK_ANALYTICS_PASSWORD = readFileSync(
  "/settings/analytics",
  "utf8",
);
process.env.YIASK_MODEL_SYNC = "false";
const server = await createStandaloneServer();
try {
  const app = server.application;
  const c = app.container;
  const owner = (
    await c.resolve(authorizationToken).permissionSets.listAssignments("root")
  ).find((a) => a.subject.type === "user").subject.id;
  const services = c.resolve(embeddingServicesToken);
  const concepts = c.resolve(businessConceptsToken);
  const current = await concepts.view(owner);
  assert.equal(current.model.model, model);
  assert.equal(current.revision, 1);
  assert.equal(current.pgvector, true);
  assert.equal((await services.list(owner)).length, 1);
  const status = await c
    .resolve(systemStatusToken)
    .read(owner, true, AbortSignal.timeout(30000));
  assert.equal(
    status.items.find((i) => i.id === "embedding").reason,
    "embeddingReady",
  );
  assert.equal(
    status.items.find((i) => i.id === "runtime").reason,
    "runtimeMissing",
  );
  const result = await concepts.search(
    owner,
    ["用户", "角色"],
    5,
    AbortSignal.timeout(60000),
  );
  assert.ok(result.results.every((q) => q.matches.length > 0));
  assert.ok((await concepts.view(owner)).cached > 0);
  const save = async (selected) =>
    concepts.save(
      owner,
      { model: selected, revision: (await concepts.view(owner)).revision },
      key(),
    );
  await save(null);
  await setupEmbedding(app);
  assert.equal((await concepts.view(owner)).model, null);
  const other = await services.create(owner, key(), {
    title: "Smoke Enterprise",
    provider: "openai-compatible",
    baseUrl: url,
    models: [{ kind: "embedding", value: model, dimensions: 512 }],
  });
  await save({ modelService: other.name, model });
  await setupEmbedding(app);
  assert.equal((await concepts.view(owner)).model.modelService, other.name);
  assert.equal((await services.list(owner)).length, 2);
  console.log(
    "PASS: CPU inference, Chinese similarity, gateway, pgvector search, disable and enterprise override",
  );
} finally {
  await server.close();
}
