// Single-instance installer. Only the application's normal initialAdmin seed creates users.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";

const temp = "/run/yiwen/";
const codeFile = temp + "setup-code";
const adminFile = "/settings/admin.json";
const configFile = process.env.APP_CONFIG_FILE;
const origin = new URL(process.env.APP_PUBLIC_ORIGIN);
const local = "http://127.0.0.1:13000";
const read = (file) => readFileSync(file, "utf8");
const random = () => randomBytes(32).toString("hex");
function save(file, value) {
  writeFileSync(file + ".tmp", JSON.stringify(value), {
    mode: 0o600,
    flush: true,
  });
  renameSync(file + ".tmp", file);
}

// New images own the installer. The pinned legacy image gets the exact
// same module and HTML from Compose configs, never a second implementation.
async function start() {
  const builtin = "/app/dist/docker/setup/server.mjs";
  const { openSetup, publicOrigin } = await import(
    existsSync(builtin) ? builtin : "/setup-server.mjs"
  );
  publicOrigin(process.env.APP_PUBLIC_ORIGIN);
  if (read("/settings/instance") !== read("/app/storage/.yiwen-instance"))
    throw new Error("Mismatched DataAgent storage.");
  const initialized = "/app/storage/.yiwen-admin";
  if (!existsSync(adminFile)) {
    if (existsSync(initialized))
      throw new Error("Restore the original administrator settings volume.");
    await openSetup({
      quickstart: true,
      publicUrl: origin.origin,
      onLink({ code }) {
        writeFileSync(codeFile, code + "\n", { mode: 0o600 });
        console.log(
          "Administrator setup pending. Get the private link: docker compose exec -T dataagent node /start.mjs --setup-link",
        );
      },
      onClaim(admin) {
        save(adminFile, admin);
        unlinkSync(codeFile);
      },
    });
  }
  if (!existsSync(initialized))
    writeFileSync(initialized, "claimed", { flag: "wx", mode: 0o600 });
  const admin = JSON.parse(read(adminFile));
  if (!admin.username || !admin.email)
    throw new Error("Invalid administrator metadata.");
  const config = {
    i18n: { defaultLocale: "zh-CN" },
    client: { app: { title: "DataAgent" } },
    secrets: { keys: [{ version: 1, key: read("/settings/master") }] },
    users: { initialAdmin: { ...admin, password: admin.password || random() } },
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
  save(configFile, config);
  if (admin.password) {
    execFileSync(process.execPath, ["/app/dist/setup-embedding.mjs"], {
      stdio: "inherit",
      timeout: 180000,
    });
    // The preflight has now verified the seeded account. Do not keep the
    // initial password during normal operation or wait for the Web listener.
    delete admin.password;
    save(adminFile, admin);
    config.users.initialAdmin.password = random();
    save(configFile, config);
  }
  await import("/app/dist/docker/entrypoint.mjs");
}

async function live(path, json = false) {
  try {
    const res = await fetch(local + path, {
      signal: AbortSignal.timeout(2000),
    });
    return (
      res.ok &&
      (json
        ? (await res.json()).ok === true
        : (await res.text()) === "needs_admin")
    );
  } catch {
    return false;
  }
}

async function submit() {
  if (existsSync(adminFile))
    throw new Error(
      "Administrator already initialized or pending seed. No changes made.",
    );
  let body = "";
  for await (const chunk of process.stdin) body += chunk;
  const res = await fetch(local + "/setup", {
    method: "POST",
    headers: { origin: origin.origin, "content-type": "application/json" },
    body: JSON.stringify({ ...JSON.parse(body), code: read(codeFile).trim() }),
  });
  if (res.status !== 202)
    throw new Error("Check administrator input and instance state.");
  console.log(
    "Administrator configuration accepted; waiting for application startup.",
  );
}

try {
  if (process.argv[2] === "--admin-stdin") await submit();
  else if (process.argv[2] === "--setup-link") {
    if (
      existsSync(adminFile) ||
      !existsSync(codeFile) ||
      !(await live("/setup/status"))
    ) {
      console.error(
        "No pending administrator setup. Check --status or sign in at the application URL.",
      );
      process.exitCode = 1;
    } else {
      // Only this explicit, operator-invoked command may output a setup credential.
      const link = new URL("/", origin);
      link.hash = "setup=" + read(codeFile).trim();
      console.log(link.href);
    }
  } else if (process.argv[2] === "--health") {
    if (!existsSync(codeFile) || !(await live("/setup/status")))
      await import("/app/dist/docker/healthcheck.mjs");
  } else if (process.argv[2] === "--status") {
    const status =
      existsSync(codeFile) && (await live("/setup/status"))
        ? "needs_admin"
        : (await live("/api/healthz", true))
          ? "web_ready"
          : "starting";
    console.log(JSON.stringify({ status, origin: origin.origin }));
  } else if (process.argv.length === 2) await start();
  else {
    console.error(
      "Unknown option. Use --status, --setup-link, --health or --admin-stdin.",
    );
    process.exitCode = 1;
  }
} catch (e) {
  console.error(
    "DataAgent startup or setup failed. Verify the origin, input, volumes and database; see service logs.",
    e.code || e.name,
  );
  process.exitCode = 1;
}
