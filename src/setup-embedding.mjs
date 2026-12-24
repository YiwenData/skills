// Invoked before listening, only during a new installation's pending admin seed.
// Use the real application lifecycle and the same authorized model/settings
// services as Chat. Never create users, grant permissions or edit tables here.
import { randomUUID } from "node:crypto";
import { createStandaloneServer } from "./server/standalone.js";
import { authorizationToken } from "@nocobase/app-plugin-authorization/server";
import { userAdministrationServiceToken } from "@nocobase/app-plugin-authentication/server";
import { embeddingServicesToken } from "@yiwendata/app-plugin-yiask/server";
import { businessConceptsToken } from "@yiwendata/app-plugin-yiask/server/tokens";

const local = {
  title: "Yiwen Local Embedding",
  provider: "openai-compatible",
  baseUrl: "http://embedding:8080/v1",
  models: [{ kind: "embedding", value: "bge-small-zh-v1.5", dimensions: 512 }],
};
const key = () => Date.now() + "." + randomUUID();

export async function setupEmbedding(app) {
  const resolve = (token) => app.container.resolve(token);
  const roots = (
    await resolve(authorizationToken).permissionSets.listAssignments("root")
  ).filter(({ subject }) => subject.type === "user");
  if (roots.length !== 1) throw Error("Expected one initial administrator.");
  const owner = roots[0].subject.id;
  const admin = await resolve(userAdministrationServiceToken).get(owner);
  if (
    !admin?.username ||
    admin.disabledAt ||
    admin.username !== app.config.get("users.initialAdmin.username")
  )
    throw Error("Initial administrator does not match.");
  const services = resolve(embeddingServicesToken);
  const concepts = resolve(businessConceptsToken);
  const view = await concepts.view(owner);
  // An explicit choice (including disable) always wins after an interruption.
  if (view.model || view.revision !== 0) return;
  if (!view.pgvector) throw Error("PostgreSQL vector extension is missing.");
  const existing = (await services.list(owner)).filter((s) =>
    s.models.some((m) => m.kind === "embedding"),
  );
  const model = local.models[0].value;
  const match = existing.find(
    (s) =>
      s.enabled &&
      s.provider === local.provider &&
      s.baseUrl === local.baseUrl &&
      s.title === local.title &&
      s.models.some(
        (m) =>
          m.kind === "embedding" && m.value === model && m.dimensions === 512,
      ),
  );
  if (existing.length && (!match || existing.length > 1)) return;
  const service = match ?? (await services.create(owner, key(), local));
  const check = await services.check(
    owner,
    service.name,
    model,
    AbortSignal.timeout(30000),
  );
  if (!check.ok) throw Error("Local model probe failed.");
  await concepts.save(
    owner,
    { revision: 0, model: { modelService: service.name, model } },
    key(),
  );
  console.log("Local embedding configured: " + model);
}

if (import.meta.main) {
  let server;
  try {
    // Start scheduled model synchronization only in the normal Web process.
    server = await createStandaloneServer({
      env: { YIASK_MODEL_SYNC: "false" },
    });
    await setupEmbedding(server.application);
  } catch (error) {
    console.error(
      "Local Embedding setup failed. Check the embedding container, administrator seed and pgvector.",
      error.name,
      error.reason || error.code || "",
    );
    process.exitCode = 1;
  } finally {
    await server?.close();
  }
}
