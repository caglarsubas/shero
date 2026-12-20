import { type ChildProcess, spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, statSync, readdirSync } from "node:fs";
import type { APIRequestContext, Page } from "@playwright/test";
import { config } from "../packages/db/config";

const port =
  config.slot === "fold"
    ? 33217
    : config.slot === "ios"
      ? 33215
      : config.slot === "mobile"
        ? 33214
        : config.slot === "benchmark"
          ? 33213
          : 33212;
export const url = `http://127.0.0.1:${port}`;
export const input =
  "I run on Saturdays. On Sundays I work. I can travel 20 minutes.";
function currentBuild() {
  const build = "apps/web/.next/BUILD_ID";
  if (!existsSync(build)) return false;
  const built = statSync(build).mtimeMs;
  const inputs = ["apps/web/next.config.mjs", "pnpm-lock.yaml"];
  for (const dir of ["apps/web/app", "packages"]) {
    for (const item of readdirSync(dir, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (item.isFile() && /\.(css|tsx?|json)$/.test(item.name))
        inputs.push(`${item.parentPath}/${item.name}`);
    }
  }
  return inputs.every((path) => statSync(path).mtimeMs <= built);
}
export async function startWeb(listenPort: number = port) {
  if (!config.test) throw new Error("TEST_ONLY");
  if (!currentBuild()) {
    const env = { ...process.env };
    delete env.SHERO_RUNTIME;
    execFileSync("pnpm", ["build"], { env, stdio: "inherit" });
  }
  const web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(listenPort),
    ],
    {
      cwd: "apps/web",
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        SHERO_BROWSER_HARNESS: "1",
      },
    },
  );
  try {
    // Wait for this child to bind before probing. Never reuse an existing server.
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("WEB_BOOT_TIMEOUT")),
        15000,
      );
      web.stdout.on("data", (chunk) => {
        if (/ready in|started server/i.test(chunk.toString())) {
          clearTimeout(timer);
          resolve();
        }
      });
      web.once("exit", () => {
        clearTimeout(timer);
        reject(new Error("WEB_EXIT"));
      });
    });
    const r = await fetch(`http://127.0.0.1:${listenPort}/api/v1/health`);
    if (!r.ok) throw new Error(`WEB_HEALTH_${r.status}`);
    return web;
  } catch (err) {
    await stop(web);
    throw err;
  }
}
export function startWorker() {
  return spawn(process.execPath, ["--import", "tsx", "apps/worker/index.ts"], {
    stdio: ["ignore", "ignore", "inherit"],
    env: {
      ...process.env,
      SHERO_REPORT_DELAY_MS: "0",
      SHERO_REPORT_FAILURE: "0",
    },
  });
}
export async function stop(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const stopped = once(child, "exit");
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
  try {
    await stopped;
  } finally {
    clearTimeout(timer);
  }
}
export async function login(api: APIRequestContext, actor: string) {
  const auth = `${url}/api/v1/session`;
  const { csrf } = await (await api.get(auth)).json();
  const submit = async (path: string, data: object) => {
    const response = await api.post(auth + path, {
      data,
      headers: {
        Origin: url,
        "X-CSRF-Token": csrf,
        "Idempotency-Key": crypto.randomUUID(),
      },
    });
    if (!response.ok()) throw new Error(`SIGN_IN_${response.status()}`);
    return response.json();
  };
  const { challenge, staff } = await submit("/challenge", { actor });
  const approval = staff
    ? (await submit("/approval", { challenge })).approval
    : undefined;
  return (await submit("", { challenge, approval })).csrf as string;
}
export async function enter(page: Page, actor: string, report: boolean) {
  await login(page.request, actor);
  await page.goto(`${url}/interview`);
  await page.getByLabel("Your answer").fill(input);
  await page.getByRole("button", { name: "Send answer" }).click();
  await page.getByText(/Saved answer/).waitFor();
  if (report) await page.getByLabel("Prepare a private reflection").check();
  await page.getByRole("button", { name: "Finish", exact: true }).waitFor();
}
