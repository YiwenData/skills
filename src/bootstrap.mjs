// Runs once per Compose up, without networking. Never reconstruct a partial set.
import {
  chownSync,
  chmodSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";

// Reject an incorrect release pin before creating any instance credentials.
if (
  !readFileSync("/app/dist/variables.json", "utf8").includes(
    '"EMBEDDING_BASE_URL"',
  )
)
  throw new Error(
    "This installer requires a DataAgent image with built-in Embedding initialization.",
  );

const app = 1000;
const pg = 999;
const redis = 999; // UID in the pinned Alpine image, separate from the Postgres volume.
const storage = "/app/storage";
const roots = ["/settings", "/pg-auth", "/redis-auth", "/pg", storage];
function stop() {
  throw new Error(
    "Incomplete or mismatched DataAgent volumes. Stop and restore settings, pg-auth, redis-auth, postgres-data and storage together; do not regenerate keys.",
  );
}
function write(file, value, uid) {
  writeFileSync(file, value, { flag: "wx", mode: 0o600, flush: true });
  chownSync(file, uid, uid);
}
function read(file) {
  if (!existsSync(file)) stop();
  const value = readFileSync(file, "utf8");
  if (!/^[a-f0-9]{64}$/.test(value)) stop();
  return value;
}
const secret = () => randomBytes(32).toString("hex");
if (roots.every((root) => readdirSync(root).length === 0)) {
  for (const [root, uid] of [
    ["/settings", app],
    ["/pg-auth", pg],
    ["/redis-auth", redis],
    [storage, app],
    ["/pg", pg],
  ]) {
    chmodSync(root, 0o700);
    chownSync(root, uid, uid);
  }
  const id = secret();
  write("/pg/instance", id, pg);
  write(storage + "/.yiwen-instance", id, app);
  write("/pg-auth/postgres", secret(), pg);
  write("/settings/master", secret(), app);
  const cachePassword = secret();
  write("/settings/redis", cachePassword, app);
  write("/redis-auth/redis.conf", "requirepass " + cachePassword + "\n", redis);
  for (const name of ["db", "analytics"]) {
    const password = secret();
    write("/settings/" + name, password, app);
    write("/pg-auth/" + name, password, pg);
  }
  write("/settings/instance", id, app);
  console.log("New DataAgent instance prepared.");
} else {
  const id = read("/settings/instance");
  if (read("/pg/instance") !== id || read(storage + "/.yiwen-instance") !== id)
    stop();
  read("/pg-auth/postgres");
  read("/settings/master");
  const redisConfig = "/redis-auth/redis.conf";
  if (
    !existsSync(redisConfig) ||
    readFileSync(redisConfig, "utf8") !==
      "requirepass " + read("/settings/redis") + "\n"
  )
    stop();
  for (const name of ["db", "analytics"]) {
    if (read("/settings/" + name) !== read("/pg-auth/" + name)) stop();
  }
  if (
    existsSync(storage + "/yiask/builtin-agent/server-password") &&
    !existsSync("/pg/cluster/PG_VERSION")
  )
    stop();
  console.log("Existing DataAgent instance preserved.");
}
