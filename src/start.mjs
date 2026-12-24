// Only prepare the deployment configuration. Web owns all first-install work.
import { readFileSync, renameSync, writeFileSync } from "node:fs";

const origin = new URL(process.env.APP_PUBLIC_ORIGIN);
const read = (file) => readFileSync(file, "utf8");

async function start() {
  if (read("/settings/instance") !== read("/app/storage/.yiwen-instance"))
    throw new Error("Mismatched DataAgent storage.");
  const config = {
    i18n: { defaultLocale: "zh-CN" },
    client: { app: { title: "亿问DataAgent" } },
    secrets: { keys: [{ version: 1, key: read("/settings/master") }] },
    auth: {
      emailAndPassword: {
        enabled: true,
        autoSignIn: true,
        disableSignUp: true,
      },
      session: { storeSessionInDatabase: true },
    },
    database: {
      default: "main",
      connections: {
        main: {
          dialect: "postgres",
          host: "postgres",
          port: 5432,
          database: "dataagent",
          username: "dataagent_app",
          password: read("/settings/db"),
          ssl: false,
          schemaManagement: "managed",
          migrations: { autoRun: true },
          seeds: { autoRun: true },
        },
      },
    },
    jobs: { default: "memory" },
    queue: { default: "memory" },
    notification: { channels: { inbox: { type: "in-app" } } },
    yiask: {
      requireLlmBinding: true,
      redisUrl: "redis://redis:6379/0",
      redisPassword: read("/settings/redis"),
    },
  };
  process.env.YIASK_ANALYTICS_PASSWORD = read("/settings/analytics");
  const file = process.env.APP_CONFIG_FILE;
  writeFileSync(file + ".tmp", JSON.stringify(config), {
    mode: 0o600,
    flush: true,
  });
  renameSync(file + ".tmp", file);
  await import("/app/dist/docker/entrypoint.mjs");
}

if (process.argv[2] === "--status") {
  let status = "starting";
  try {
    const res = await fetch("http://127.0.0.1:13000/api/healthz", {
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok && (await res.json()).ok === true) status = "web_ready";
  } catch {
    // Web may still be running migrations.
  }
  console.log(JSON.stringify({ status, origin: origin.origin }));
} else if (process.argv.length === 2) {
  await start();
} else {
  console.error("Unknown option. Use --status.");
  process.exitCode = 1;
}
