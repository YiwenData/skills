// Opt-in Docker integration test. Uses only a unique disposable project.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const project = "ywtest" + randomBytes(8).toString("hex");
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const origin = "http://localhost:" + port;
const offline = process.argv[2];
const file =
  offline || fileURLToPath(new URL("../deploy/compose.yaml", import.meta.url));

function run(args, input = "", required = true) {
  const result = spawnSync(
    "docker",
    ["compose", "--env-file", "/dev/null", "-p", project, "-f", file, ...args],
    {
      input,
      encoding: "utf8",
      timeout: 300000,
      env: {
        ...process.env,
        DATAAGENT_PORT: String(port),
        DATAAGENT_ORIGIN: origin,
      },
    },
  );
  if (required && result.status !== 0)
    throw Error(args[0] + " failed: " + result.stderr.slice(-350));
  return result;
}
const exec = (...args) => run(["exec", "-T", ...args]).stdout.trim();
const app = (...args) => exec("dataagent", "node", ...args);
const state = () => JSON.parse(app("/start.mjs", "--status")).status;
const sql = (q) =>
  exec("postgres", "psql", "-U", "postgres", "-d", "dataagent", "-Atqc", q);
async function ready() {
  for (let i = 0; i < 90; i++) {
    const probe = run(
      ["exec", "-T", "dataagent", "node", "/app/dist/docker/healthcheck.mjs"],
      "",
      false,
    );
    if (probe.status === 0 && state() === "web_ready") return;
    await sleep(2000);
  }
  throw Error("Application or worker did not become ready");
}
function installationCode() {
  const reply = run(
    [
      "exec",
      "-T",
      "-e",
      "YIWEN_LICENSE_DIR=/app/storage/alisa/license",
      "dataagent",
      "/app/dist/node_modules/semanticdb-alisa/alisa-resolver",
    ],
    JSON.stringify({
      protocolVersion: 1,
      id: "smoke",
      method: "license.installation",
      params: {},
    }) + "\n",
  );
  const { result, error } = JSON.parse(reply.stdout);
  assert.equal(error, undefined);
  assert.ok(/^YW-[A-F0-9]{32}$/.test(result.installationId));
  return result.installationId;
}
function verifyCache() {
  const probe = readFileSync(new URL("./redis.mjs", import.meta.url), "utf8");
  const result = run(
    ["exec", "-T", "dataagent", "node", "--input-type=module", "-"],
    probe,
  );
  console.log(result.stdout.trim());
}
const credentials = { username: "admin", password: "admin123" };
async function signIn() {
  const res = await fetch(
    "http://127.0.0.1:" + port + "/api/auth/sign-in/username",
    {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(credentials),
    },
  );
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.username, "admin");
}
try {
  const compose = JSON.parse(run(["config", "--format", "json"]).stdout);
  assert.ok(!compose.services.embedding.ports?.length);
  assert.deepEqual(Object.keys(compose.services.embedding.networks), [
    "inference",
  ]);
  assert.ok(compose.networks.inference.internal);
  assert.equal(Number(compose.services.embedding.mem_limit), 512 * 1024 * 1024);
  assert.ok(!compose.services.redis.ports?.length);
  assert.deepEqual(Object.keys(compose.services.redis.networks), ["cache"]);
  assert.ok(compose.networks.cache.internal);
  assert.equal(Number(compose.services.redis.mem_limit), 384 * 1024 * 1024);
  const up = offline ? ["up", "-d", "--pull", "never"] : ["up", "-d"];
  run(up);
  await ready();
  const initialCode = installationCode();
  assert.match(run(["port", "dataagent", "13000"]).stdout, /^127\.0\.0\.1:/);
  assert.equal(
    sql("select count(*) from pg_extension where extname='vector'"),
    "1",
  );
  assert.equal(
    sql(
      "select has_schema_privilege('dataagent_app','analytics','usage'),has_schema_privilege('dataagent_analytics','public','usage')",
    ),
    "f|f",
  );
  assert.match(exec("redis", "redis-cli", "ping"), /NOAUTH/);
  assert.equal(sql('select username from "user"'), "admin");
  await signIn();
  const web = "http://127.0.0.1:" + port;
  const branding = (await (await fetch(web + "/api/websiteSettings")).json())
    .data;
  assert.equal(branding.title, "亿问DataAgent");
  assert.equal(branding.sidebarBrandMode, "horizontal");
  assert.equal(branding.horizontalLogoUrl, "/assets/yiwen-horizontal.svg");
  assert.match(
    (await fetch(web + branding.horizontalLogoUrl)).headers.get("content-type"),
    /image\/svg/,
  );
  assert.ok((await fetch(web + "/manual/")).ok);
  console.log("PASS: website defaults, horizontal logo and bundled manual");
  if (process.env.BROWSER_TEST) {
    const { verifyLogin } = await import("./setup-browser.mjs");
    await verifyLogin(origin, credentials);
  }
  verifyCache();
  const logs = run(["logs", "--no-color"]).stdout;
  assert.ok(!logs.includes(credentials.password));
  const redisSecret = exec("dataagent", "cat", "/settings/redis");
  assert.ok(
    !logs.includes(redisSecret) &&
      !JSON.stringify(compose).includes(redisSecret),
  );
  assert.equal(
    exec(
      "dataagent",
      "sh",
      "-c",
      "test ! -f /settings/admin.json && test ! -e /pg-auth && echo ok",
    ),
    "ok",
  );
  assert.ok(
    !exec("dataagent", "cat", "/run/yiwen/config.yml").includes(
      credentials.password,
    ),
  );
  app("/app/dist/cli/index.js", "config", "check");
  console.log(
    "PASS: first administrator, credential cleanup, Web, OpenCode, Worker, config",
  );
  const probe = run(
    ["exec", "-T", "dataagent", "node", "--input-type=module", "-"],
    readFileSync(new URL("./embedding.mjs", import.meta.url), "utf8"),
  );
  assert.match(probe.stdout, /PASS: CPU inference/);
  console.log(
    probe.stdout.split("\n").find((line) => line.startsWith("PASS: CPU")),
  );
  const choice = () =>
    sql(
      "select value->'model'->>'modelService' from plugin_settings where namespace='yiask' and key='businessConcepts'",
    );
  assert.equal(choice(), "smoke-enterprise");
  const before = exec(
    "dataagent",
    "sha256sum",
    "/settings/master",
    "/settings/redis",
    "/settings/db",
    "/settings/analytics",
  );
  const marker = "release-probe-" + project;
  exec("dataagent", "touch", "/app/storage/" + marker);
  run(["restart", "dataagent"]);
  await ready();
  await signIn();
  assert.equal(choice(), "smoke-enterprise");
  console.log("PASS: restart preserved login and model selection");
  run([...up, "--force-recreate"]);
  await ready();
  assert.equal(sql('select username from "user"'), "admin");
  await signIn();
  assert.ok(
    before ===
      exec(
        "dataagent",
        "sha256sum",
        "/settings/master",
        "/settings/redis",
        "/settings/db",
        "/settings/analytics",
      ),
  );
  assert.ok(installationCode() === initialCode, "Deployment identity changed");
  console.log(
    "PASS: native license host check and stable code after recreation",
  );
  exec("dataagent", "test", "-f", "/app/storage/" + marker);
  verifyCache();
  assert.equal(choice(), "smoke-enterprise");
  console.log(
    "PASS: container recreation preserved account, keys and enterprise model selection",
  );
  run(["stop"]);
  run([
    "run",
    "--no-deps",
    "--rm",
    "bootstrap",
    "sh",
    "-c",
    "mv /redis-auth/redis.conf /redis-auth/saved && echo invalid > /redis-auth/redis.conf",
  ]);
  const mismatch = run(["run", "--no-deps", "--rm", "bootstrap"], "", false);
  assert.notEqual(mismatch.status, 0);
  assert.match(mismatch.stderr, /Incomplete or mismatched/);
  run([
    "run",
    "--no-deps",
    "--rm",
    "bootstrap",
    "mv",
    "/redis-auth/saved",
    "/redis-auth/redis.conf",
  ]);
  console.log("PASS: mismatched Redis credentials stop bootstrap");
  run([
    "run",
    "--no-deps",
    "--rm",
    "bootstrap",
    "mv",
    "/settings/master",
    "/settings/master.saved",
  ]);
  const failed = run(["run", "--no-deps", "--rm", "bootstrap"], "", false);
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /Incomplete or mismatched/);
  console.log("PASS: missing key stops bootstrap");
} finally {
  run(["down", "--volumes"]);
}
