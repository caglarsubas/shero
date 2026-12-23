type Service = { command: string[]; env: NodeJS.ProcessEnv };

// Choose once, before any service starts. A failed private boot must never
// cause a second launch with the developer's shared credentials.
export function devPlan(args: string[], env: Partial<NodeJS.ProcessEnv>) {
  const enabled = env.SHERO_ASK_ENGINE;
  if (enabled !== undefined && enabled !== "0" && enabled !== "1")
    throw new Error("Use SHERO_ASK_ENGINE=0 for offline mode or 1 to enable.");
  const mode =
    enabled === "0"
      ? "offline"
      : args.includes("--isolated")
        ? "private"
        : (env.SHERO_ASK_QUEUE ?? "private");
  if (enabled !== "0" && mode !== "shared" && mode !== "private")
    throw new Error("SHERO_ASK_QUEUE must be private or shared.");
  const clean: NodeJS.ProcessEnv = { NODE_ENV: "development", ...env };
  for (const key of Object.keys(clean)) {
    if (key.startsWith("LLM_PROVIDER_") || key.startsWith("SHERO_ASK_"))
      delete clean[key];
  }
  const web: Service = {
    command:
      mode === "private"
        ? ["python3", "-B", "scripts/ask_isolated.py"]
        : ["pnpm", "--filter", "@shero/web", "dev"],
    env: {
      ...clean,
      SHERO_RUNTIME: "local",
      NEXT_TELEMETRY_DISABLED: "1",
      SHERO_ASK_QUEUE: mode,
      SHERO_ASK_ENGINE: mode === "offline" ? "0" : "1",
    },
  };
  if (mode === "shared") {
    for (const field of [
      "LLM_PROVIDER_BASE_URL",
      "LLM_PROVIDER_MODEL",
      "LLM_PROVIDER_API_KEY",
    ]) {
      if (env[field] !== undefined) web.env[field] = env[field];
    }
  }
  const worker: Service | undefined = args.includes("--web-only")
    ? undefined
    : { command: ["pnpm", "dev:worker"], env: clean };
  return { mode, web, worker };
}
