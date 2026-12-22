import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { resolveIntent } from "../../packages/providers/ask";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

// A dedicated loopback adapter fails without contacting the configured model.
// Only the child web server receives these fictional engine settings.
async function startWithOutage(port: number) {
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
    web = await startWithOutage(bound.port);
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
