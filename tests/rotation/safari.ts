import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { prepareTest } from "../../packages/db/bootstrap";
import { config } from "../../packages/db/config";
import { pool } from "../../packages/db/core";
import { deadlineJourney } from "../deadline-journey";
import { reset } from "../helpers";
import { startWeb, stop } from "../services";

const sim = (...args: string[]) =>
  execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8" }).trim();

type Phone = { name: string; state: string; udid: string };
function target() {
  const devices = JSON.parse(sim("list", "devices", "available", "--json"))
    .devices as Record<string, Phone[]>;
  const booted = Object.entries(devices)
    .filter(([runtime]) => runtime.includes(".iOS-"))
    .flatMap(([runtime, list]) =>
      list
        .filter((d) => d.name === "Shero UAT" && d.state === "Booted")
        .map((d) => ({ ...d, runtime })),
    );
  if (booted.length !== 1)
    throw Error("Boot a single dedicated Shero UAT iPhone Simulator first.");
  return booted[0];
}

async function run() {
  if (!config.test || config.slot !== "rotation")
    throw Error("ISOLATED_ROTATION_DB_REQUIRED");
  const { udid, runtime } = target();
  await prepareTest();
  await reset();
  const journey = await deadlineJourney();
  const dir = `.local/rotation/${Date.now()}`;
  const project = "Shero.xcodeproj";
  await mkdir(`${dir}/${project}`, { recursive: true, mode: 0o700 });
  // Xcode writes workspace files next to the project. Keep them out of source.
  for (const file of [`${project}/project.pbxproj`, "Rotation.swift"])
    await copyFile(`tests/rotation/${file}`, `${dir}/${file}`);
  const port = 33218;
  const web = await startWeb(port);
  try {
    await journey.check("offer-deadline");
    const started = Date.now();
    sim("openurl", udid, `http://127.0.0.1:${port}/join`);
    const log = openSync(`${dir}/xcodebuild.log`, "wx", 0o600);
    try {
      const result = spawnSync(
        "xcodebuild",
        [
          "-project",
          project,
          "-scheme",
          "SafariTests",
          "-destination",
          `platform=iOS Simulator,id=${udid}`,
          "-derivedDataPath",
          resolve(dir, "Derived"),
          "-parallel-testing-enabled",
          "NO",
          "-only-testing:SafariTests/Rotation/testPassReview",
          "test",
        ],
        { cwd: dir, stdio: ["ignore", log, log] },
      );
      if (result.status !== 0)
        throw Error(`Rotation test failed. See ${dir}/xcodebuild.log`);
    } finally {
      closeSync(log);
    }
    await journey.check("offer-return");
    const data = sim(
      "get_app_container",
      udid,
      "local.shero.rotation.SafariTests.xctrunner",
      "data",
    );
    const captures = [];
    for (const file of ["portrait.png", "landscape.png"]) {
      const source = `${data}/tmp/${file}`;
      if ((await stat(source)).mtimeMs < started)
        throw Error("STALE_SCREENSHOT");
      const png = await readFile(source);
      if (png.toString("hex", 0, 8) !== "89504e470d0a1a0a")
        throw Error("INVALID_CAPTURE");
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      if (width > height !== (file === "landscape.png"))
        throw Error("WRONG_ORIENTATION");
      await writeFile(`${dir}/${file}`, png);
      captures.push({ file, width, height });
    }
    const receipt = {
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      finished: new Date().toISOString(),
      runtime,
      synthetic: true,
      browser: "Safari on iPhone Simulator",
      checks: [
        "Offer open with one minute remaining",
        "Pass and Cancel hittable in portrait and landscape",
        "Cancel returned to the unanswered offer in portrait",
        "Original deadline, unchanged peer view, zero decisions, two reservations and no chat",
      ],
      captures,
    };
    await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
    console.log("Verified Safari rotation in", dir);
  } finally {
    await stop(web);
  }
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
