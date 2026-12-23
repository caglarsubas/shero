import { mkdir, readFile, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { runFraud } from "../fold/fraud";
import { reset } from "../helpers";
import { startWeb, stop } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
for (const viewport of [
  { width: 411, height: 869 },
  { width: 749, height: 750 },
]) {
  test.describe(`Browser reflow ${viewport.width}`, () => {
    test.use({ viewport });
    test("FG-14 evidence, decision, member notice and appeal", async ({
      page,
      browserName,
    }) => {
      const readBuild = async () =>
        (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim();
      const build = await readBuild();
      const dir = `.local/m26/browser/${browserName}-${viewport.width}`;
      const frames: string[] = [];
      await mkdir(dir, { recursive: true });
      const checks = await runFraud(page, {
        touch: async (item) => {
          await item.click();
        },
        capture: async (p, name) => {
          const dimensions = await p.evaluate(async () => {
            await document.fonts.ready;
            return {
              width: innerWidth,
              height: innerHeight,
              overflow: document.documentElement.scrollWidth - innerWidth,
            };
          });
          expect(dimensions).toEqual({ ...viewport, overflow: 0 });
          await p.screenshot({ path: `${dir}/${name}.png` });
          frames.push(name);
        },
      });
      expect(await readBuild()).toBe(build);
      expect(checks).toHaveLength(7);
      expect(frames).toHaveLength(7);
      const result = {
        build,
        synthetic: true,
        scope: "Browser viewport only. No physical device or posture.",
        browserName,
        viewport,
        frames,
        checks,
      };
      await writeFile(
        `${dir}/run.json`,
        `${JSON.stringify(result, null, 2)}\n`,
      );
    });
  });
}
