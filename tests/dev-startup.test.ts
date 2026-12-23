import { expect, test } from "vitest";
import { devPlan } from "../scripts/dev-plan";

const shared = {
  LLM_PROVIDER_BASE_URL: "http://127.0.0.1:8123/v1",
  LLM_PROVIDER_API_KEY: "fake",
  LLM_PROVIDER_MODEL: "fixture",
  SHERO_ASK_ENV_FILE: "/unused",
};

for (const flags of [[], ["--web-only"]]) {
  const path = flags.length ? "web" : "web and worker";
  test(`${path}: warm a dedicated queue even when shared settings exist`, () => {
    for (const env of [{}, shared, { ...shared, SHERO_ASK_ENGINE: "1" }]) {
      const plan = devPlan(flags, env);
      expect(plan.mode).toBe("private");
      expect(plan.web.env.NODE_ENV).toBe("development");
      expect(plan.web.command).toEqual([
        "python3",
        "-B",
        "scripts/ask_isolated.py",
      ]);
      expect(plan.worker === undefined).toBe(flags.length > 0);
      for (const k of Object.keys(shared)) {
        expect(plan.web.env[k]).toBeUndefined();
        expect(plan.worker?.env[k]).toBeUndefined();
      }
    }
  });
  test(`${path}: explicit offline wins, and needs no Python runtime or credential`, () => {
    const plan = devPlan(flags, {
      ...shared,
      SHERO_ASK_ENGINE: "0",
      SHERO_ASK_QUEUE: "shared",
    });
    expect(plan.mode).toBe("offline");
    expect(plan.web.command).toEqual(["pnpm", "--filter", "@shero/web", "dev"]);
    expect(plan.web.env.SHERO_ASK_ENGINE).toBe("0");
    expect(plan.web.env.LLM_PROVIDER_API_KEY).toBeUndefined();
  });
  test(`${path}: only explicit shared selection can reuse one complete local provider`, () => {
    const env = { ...shared, SHERO_ASK_QUEUE: "shared" };
    const plan = devPlan(flags, env);
    expect(plan.mode).toBe("shared");
    expect(plan.web.env.LLM_PROVIDER_API_KEY).toBe(shared.LLM_PROVIDER_API_KEY);
    expect(plan.web.env.SHERO_ASK_ENV_FILE).toBeUndefined();
    expect(plan.worker?.env.LLM_PROVIDER_API_KEY).toBeUndefined();
    expect(env.SHERO_ASK_ENV_FILE).toBe("/unused");
  });
}
test("the isolated alias, pool settings and invalid routing options are unambiguous", () => {
  const plan = devPlan(["--isolated"], {
    ...shared,
    SHERO_ASK_QUEUE: "shared",
    SHERO_POOL_DEMO: "1",
  });
  expect(plan.mode).toBe("private");
  expect(plan.web.env.SHERO_POOL_DEMO).toBe("1");
  expect(plan.worker?.env.SHERO_POOL_DEMO).toBe("1");
  expect(devPlan([], { NODE_ENV: "production" }).web.env.NODE_ENV).toBe(
    "production",
  );
  expect(devPlan(["--isolated"], { SHERO_ASK_ENGINE: "0" }).mode).toBe(
    "offline",
  );
  expect(() => devPlan([], { SHERO_ASK_QUEUE: "external" })).toThrow(
    /SHERO_ASK_QUEUE/,
  );
  expect(() => devPlan([], { SHERO_ASK_ENGINE: "yes" })).toThrow(
    /SHERO_ASK_ENGINE/,
  );
});
