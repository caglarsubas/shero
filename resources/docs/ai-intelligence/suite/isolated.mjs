import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const suite = dirname(fileURLToPath(import.meta.url));
const root = resolve(suite, "../../../..");
const scratch = resolve(suite, "../.local");
export const read = (file) => readFileSync(join(suite, file), "utf8");
export const digest = (text) => createHash("sha256").update(text).digest("hex");

function postgres() {
  const paths = [
    "/opt/homebrew/opt/postgresql@16/bin",
    "/usr/local/opt/postgresql@16/bin",
    "/usr/lib/postgresql/16/bin",
    ...(process.env.PATH ?? "").split(":"),
  ];
  const dir = paths.find(
    (p) =>
      p.startsWith("/") &&
      ["initdb", "postgres", "pg_ctl"].every((b) => existsSync(join(p, b))),
  );
  if (!dir)
    throw Error(
      "PostgreSQL binaries missing. Install PostgreSQL 16 or add its bin directory to PATH.",
    );
  return dir;
}
function stage(wd) {
  const files = ["tests/helpers.ts"];
  for (const path of [
    "packages/contracts",
    "packages/db",
    "packages/domain",
    "packages/providers",
    "packages/db/migrations",
  ]) {
    assert.equal(realpathSync(join(root, path)), join(root, path));
    for (const f of readdirSync(join(root, path))) {
      if (f === "config.ts" || f === "cli.ts" || !/^[\w-]+\.(ts|sql)$/.test(f))
        continue;
      files.push(path + "/" + f);
    }
  }
  const hash = createHash("sha256");
  for (const f of files.sort()) {
    const path = join(root, f);
    assert.equal(realpathSync(path), path);
    const input = readFileSync(path);
    hash.update(f + "\0" + digest(input) + "\n");
    mkdirSync(dirname(join(wd, f)), { recursive: true });
    writeFileSync(join(wd, f), input);
  }
  for (const f of ["evaluate.mjs", "cases.json", "rules.mjs"])
    writeFileSync(join(wd, f), read(f));
  writeFileSync(join(wd, "package.json"), '{"private":true,"type":"module"}');
  writeFileSync(
    join(wd, "tsconfig.json"),
    '{"compilerOptions":{"target":"ES2023","module":"esnext"}}',
  );
  // The real config is never copied, read or imported. There is no TCP fallback.
  writeFileSync(
    join(wd, "packages/db/config.ts"),
    "export const config = " +
      JSON.stringify({
        test: true,
        poolDemo: false,
        slot: "intel",
        runtime: "test",
        connection: {
          host: wd,
          port: 5432,
          user: "fixture",
          database: "shero_test_intel",
          ssl: false,
          connectionTimeoutMillis: 4000,
          allowExitOnIdle: true,
        },
      }) +
      ";\n",
  );
  return hash.digest("hex");
}

export function replay() {
  const bin = postgres();
  if (!existsSync(join(root, "node_modules/tsx")))
    throw Error("Use a checkout with its workspace dependencies installed.");
  if (!existsSync(scratch)) mkdirSync(scratch, { mode: 0o700 });
  assert(lstatSync(scratch).isDirectory() && realpathSync(scratch) === scratch);
  const id = randomBytes(2).toString("hex");
  const wd = join(scratch, id);
  if (
    Buffer.byteLength(join(wd, ".s.PGSQL.5432")) >=
    (process.platform === "darwin" ? 104 : 108)
  )
    throw Error(
      "This checkout path is too long for a private PostgreSQL socket.",
    );
  mkdirSync(wd, { mode: 0o700 }); // Atomic. Never reuse a directory or a cluster.
  const env = {
    PATH: bin + ":/usr/bin:/bin",
    HOME: wd,
    TMPDIR: wd,
    TZ: "UTC",
    LC_ALL: "C",
    SHERO_RUNTIME: "test",
    SHERO_TEST_SLOT: "intel",
    SHERO_PROVIDER: "fake",
    SHERO_ASK_ENGINE: "0",
    TSX_DISABLE_CACHE: "1",
    SUITE_ID: id,
  };
  const pgctl = join(bin, "pg_ctl");
  const run = (program, args, timeout = 30000) => {
    const r = spawnSync(program, args, {
      cwd: wd,
      env,
      encoding: "utf8",
      timeout,
    });
    if (r.error || r.status !== 0) {
      // No application output, source material, raw exceptions or SQL in a receipt.
      const detail = r.stderr?.match(
        /Fixture error G[123]-\d+ [A-Za-z_0-9]+|(?:Error|TypeError) \[ERR_[A-Z_]+\]/,
      )?.[0];
      throw Error(
        (detail || program.split("/").pop() + " failed") +
          " (" +
          (r.error?.code || r.signal || r.status) +
          ")",
      );
    }
    return r.stdout;
  };
  let started = false;
  try {
    const source = stage(wd);
    const initdb = join(bin, "initdb");
    const version = run(initdb, ["--version"]).trim();
    run(initdb, [
      "-D",
      "cluster",
      "-U",
      "fixture",
      "--no-locale",
      "-E",
      "UTF8",
      "--no-sync",
      "--auth-local=trust",
      "--auth-host=reject",
    ]);
    const conf = join(wd, "cluster/postgresql.conf");
    writeFileSync(
      conf,
      "\nlisten_addresses = ''\nunix_socket_directories = '" +
        wd.replaceAll("'", "''") +
        "'\nunix_socket_permissions = 0700\nport = 5432\nfsync = off\n",
      { flag: "a" },
    );
    run(pgctl, [
      "-D",
      "cluster",
      "-l",
      "server.log",
      "-w",
      "-t",
      "15",
      "start",
    ]);
    started = true;
    const rows = JSON.parse(
      run(process.execPath, ["--import", "tsx", "evaluate.mjs"], 180000),
    );
    return { node: process.version, postgres: version, source, rows };
  } finally {
    const pid = join(wd, "cluster/postmaster.pid");
    if (started || existsSync(pid))
      run(pgctl, ["-D", "cluster", "-w", "-t", "25", "-m", "fast", "stop"]);
    if (existsSync(pid))
      throw Error("Could not verify private cluster shutdown. Preserved " + wd);
    rmSync(wd, { recursive: true, force: true });
  }
}
