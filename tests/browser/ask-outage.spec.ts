import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { resolveIntent } from "../../packages/providers/ask";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

// A dedicated loopback adapter runs without contacting the configured model.
// Only the child web server receives these fictional engine settings.
async function startWithProvider(port: number) {
  const previous = process.env;
  try {
    process.env = {
      ...previous,
      SHERO_ASK_ENGINE: "1",
      LLM_PROVIDER_BASE_URL: `http://127.0.0.1:${port}/v1`,
      LLM_PROVIDER_API_KEY: "fictional-test-key",
      LLM_PROVIDER_MODEL: "unavailable-test-model",
    };
    return await startWeb();
  } finally {
    process.env = previous;
  }
}

test("Engine-only paraphrase during an outage returns to examples in one tap without resending", async ({
  page,
  browserName,
}) => {
  await reset();
  const { a } = await finishReport([
    "I run on Saturdays. ROUTE-X",
    "I can travel 30 minutes.",
  ]);
  const prior = await a.get("me/profile");
  const inference: string[] = [];
  const service = createServer((req, res) => {
    req.resume();
    inference.push(`${req.method} ${req.url}`);
    res.writeHead(503).end();
  });
  let web: Awaited<ReturnType<typeof startWeb>> | undefined;
  try {
    service.listen(0, "127.0.0.1");
    await once(service, "listening");
    const bound = service.address();
    if (!bound || typeof bound === "string") throw Error("Missing test port");
    web = await startWithProvider(bound.port);
    await page.clock.install();
    await login(page.request, "A");
    await page.goto(`${url}/home`);
    await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
    const prompt = "Could folks tell that I jog?";
    expect(resolveIntent(prompt).journey).toBeNull();
    const panel = page.getByRole("dialog", { name: "Ask Shero" });
    const input = panel.getByRole("textbox", { name: "Ask Shero" });
    const submissions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST")
        submissions.push(new URL(request.url()).pathname);
    });
    await input.fill(prompt);
    await panel.getByRole("button", { name: "Ask", exact: true }).tap();
    await expect(panel).toContainText("Local rules");
    const action = panel.getByRole("button", { name: "Show examples" });
    await expect(action).toBeVisible();
    await expect(panel).not.toContainText(
      /ROUTE-X|Saturday|Could folks|Share this wording/,
    );
    await expect(input).toHaveValue("");
    // Crossing the normal permission refresh interval must not replay an
    // unrecognized prompt, even if the member reads before taking action.
    await page.clock.fastForward(4000);
    if (browserName === "chromium")
      await page.screenshot({
        path: ".local/ask-inspection/provider-outage.png",
      });
    await action.tap();
    await expect(
      panel.getByRole("button", {
        name: "What would someone see about my running?",
      }),
    ).toBeFocused();
    await expect(
      panel.getByRole("button", { name: "When will I hear back?" }),
    ).toBeVisible();
    await expect(input).toHaveValue("");
    if (browserName === "chromium")
      await page.screenshot({
        path: ".local/ask-inspection/supported-examples.png",
      });
    expect(submissions).toEqual(["/api/v1/me/requests/resolve"]);
    expect(inference).toEqual(["POST /v1/chat/completions"]);
    expect(await a.get("me/profile")).toEqual(prior);
  } finally {
    await stop(web);
    service.close();
    service.closeAllConnections();
  }
});

test("a queued classification survives 5s, a stalled body falls back once and a fresh request recovers", async ({
  page,
}) => {
  await reset();
  const { a } = await finishReport([
    "I run on Saturdays. ROUTE-X",
    "I can travel 30 minutes.",
  ]);
  const before = await a.get("me/profile");
  const requests: string[] = [];
  let stalledClosed = false;
  const service = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    requests.push(JSON.parse(raw).messages.at(-1).content);
    const reply = JSON.stringify({
      choices: [
        {
          finish_reason: "stop",
          message: { content: '{"intent":"running_visibility"}' },
        },
      ],
    });
    res.setHeader("Content-Type", "application/json");
    if (requests.length === 1) setTimeout(() => res.end(reply), 5000);
    else if (requests.length === 2) {
      res.on("close", () => {
        stalledClosed = true;
      });
      res.write('{"choices":[');
    } else res.end(reply);
  });
  let web: Awaited<ReturnType<typeof startWeb>> | undefined;
  try {
    service.listen(0, "127.0.0.1");
    await once(service, "listening");
    const bound = service.address();
    if (!bound || typeof bound === "string") throw Error("Missing test port");
    web = await startWithProvider(bound.port);
    await login(page.request, "A");
    await page.goto(`${url}/home`);
    await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "Ask Shero" });
    const writes: string[] = [];
    const reads: boolean[] = [];
    page.on("request", (r) => {
      if (r.method() !== "POST") return;
      const path = new URL(r.url()).pathname;
      if (path === "/api/v1/me/requests/resolve")
        reads.push(!!r.postDataJSON().refresh);
      else writes.push(path);
    });
    const paraphrase = "Could folks tell that I jog?";
    const direct = "What would someone see about my running?";
    const send = async (prompt: string) => {
      await panel.getByRole("textbox", { name: "Ask Shero" }).fill(prompt);
      await panel.getByRole("button", { name: "Ask", exact: true }).tap();
    };
    for (const [i, prompt] of [paraphrase, direct, paraphrase].entries()) {
      const start = performance.now();
      await send(prompt);
      const label = i === 1 ? "Local rules" : "Local LLM";
      await expect(panel).toContainText(label, { timeout: 10000 });
      await expect(panel).toContainText("Nothing about running is shared");
      const elapsed = Math.round(performance.now() - start);
      console.log(`Provider fixture ${i + 1} · ${label} · ${elapsed} ms`);
      if (i === 1) {
        expect(elapsed).toBeGreaterThanOrEqual(7900);
        expect(elapsed).toBeLessThan(10000);
        await expect.poll(() => stalledClosed).toBe(true);
      }
      expect(requests).toHaveLength(i + 1);
      await expect(panel).not.toContainText(
        /ROUTE-X|Saturday|Share this wording/,
      );
    }
    expect(requests).toEqual(
      [paraphrase, direct, paraphrase].map((t) => t.toLowerCase()),
    );
    expect(reads.slice(0, 4)).toEqual([false, true, false, true]);
    expect(reads.filter((r) => !r)).toHaveLength(3);
    expect(writes).toEqual([]);
    expect(await a.get("me/profile")).toEqual(before);
  } finally {
    await stop(web);
    service.close();
    service.closeAllConnections();
  }
});
