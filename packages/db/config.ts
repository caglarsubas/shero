export function settings(env: Record<string, string | undefined>) {
  const runtime = env.SHERO_RUNTIME;
  const test = runtime === "test";
  const poolDemo = env.SHERO_POOL_DEMO === "1";
  if (env.SHERO_POOL_DEMO !== undefined && (!poolDemo || runtime !== "local"))
    throw new Error("POOL_DEMO_LOCAL_ONLY");
  const hosted =
    env.VERCEL ||
    env.AWS_EXECUTION_ENV ||
    env.RENDER ||
    env.K_SERVICE ||
    env.FLY_APP_NAME;
  if (
    hosted ||
    (runtime && !["local", "test"].includes(runtime)) ||
    (env.NODE_ENV === "production" &&
      runtime &&
      !(test && env.SHERO_BROWSER_HARNESS === "1")) ||
    env.SHERO_DEMO_AUTH ||
    (env.SHERO_PROVIDER && env.SHERO_PROVIDER !== "fake")
  )
    throw new Error("DEMO_DEPLOYMENT_REFUSED");
  for (const name of Object.keys(env)) {
    if (
      env[name] &&
      /^(?:OPENAI|ELEVENLABS|ANTHROPIC|GEMINI|TWILIO|STRIPE|SUPABASE|AWS|RESEND|SHERO)_(?:.*_)?(?:KEY|SECRET|TOKEN|CREDENTIALS|KEY_ID)$/i.test(
        name,
      )
    )
      throw new Error("LIVE_CREDENTIAL_REFUSED");
  }
  const url = new URL(
    env.SHERO_DATABASE_URL ??
      "postgres://shero:local-only@127.0.0.1:54439/shero_dev",
  );
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    (poolDemo && (!url.username || !url.password)) ||
    url.search ||
    url.hash ||
    url.pathname !== "/shero_dev"
  )
    throw new Error("LOCAL_DB_REQUIRED");
  const slot = env.SHERO_TEST_SLOT ?? "unit";
  if (!/^[a-z][a-z0-9_]{0,20}$/.test(slot)) throw new Error("INVALID_SLOT");
  return {
    test,
    poolDemo,
    slot,
    runtime,
    connection: {
      host: "127.0.0.1",
      port: Number(url.port || 5432),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: test
        ? `shero_test_${slot}`
        : poolDemo
          ? "shero_pool_demo"
          : "shero_dev",
      ssl: false,
      connectionTimeoutMillis: 4000,
      allowExitOnIdle: true,
    },
  };
}
export const config = settings(process.env);
