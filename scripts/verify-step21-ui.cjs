const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const out = { errors: [], viewports: [], checks: [], cacheOnlyRefresh: true };
  try {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await c.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "live");
      localStorage.setItem(
        "atlas.preferences.v1",
        JSON.stringify({
          imagery: "offline",
          motion: "reduce",
          sidebar: "compact",
        }),
      );
    });
    const p = await c.newPage();
    p.on("pageerror", (e) => out.errors.push(e.message));
    let posts = 0;
    await p.route("**/api/v1/intelligence/refresh", async (route) => {
      posts++;
      const response = await route.fetch({
        method: "GET",
        url: "http://127.0.0.1:5173/api/v1/intelligence/objects?limit=1000",
      });
      await route.fulfill({ response });
    });
    await p.route("**/src/features/globe/engine.ts*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replace(
          "const follow = createFollow(",
          "window.__atlasCoverageQA={viewer:active,fromDegrees:Cartesian3.fromDegrees}; const follow = createFollow(",
        ),
      });
    });
    await p.goto("http://127.0.0.1:5173");
    await p.waitForFunction(
      () => !document.querySelector('[aria-label="Zoom in"]').disabled,
    );
    await p.waitForTimeout(2000);
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(600);
      const button = p.getByRole("button", {
        name: "Refresh Region",
        exact: true,
      });
      await p.waitForFunction(
        () => !document.querySelector('[aria-label="Refresh Region"]').disabled,
      );
      await button.scrollIntoViewIfNeeded();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Page overflow",
      );
      const box = await button.boundingBox();
      assert(
        box.x >= 0 && box.x + box.width <= width,
        "Refresh control clipped",
      );
      await button.focus();
      assert(
        await button.evaluate((e) => e === document.activeElement),
        "Refresh keyboard focus",
      );
      out.viewports.push({ width, height, overflow: false, button: box });
      if (width === 390)
        await p.screenshot({
          path: "docs/screenshots/step21-live-controls-mobile.png",
        });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    const prior = posts;
    const canvas = p.locator(".cesium-widget canvas");
    await canvas.hover({ position: { x: 800, y: 300 } });
    await p.mouse.down();
    await p.mouse.move(650, 350, { steps: 30 });
    await p.waitForTimeout(2000);
    assert(posts === prior, "No aircraft refresh during continuous drag");
    await p.mouse.up();
    await p.waitForTimeout(2000);
    assert(posts === prior, "No automatic region fetch after drag");
    out.checks.push("Drag and settle do not fetch aircraft");
    await p.keyboard.press("Control+k");
    await p.getByRole("searchbox").fill("0, 179.7");
    await p.locator(".search-panel form").press("Enter");
    await p.locator(".location-result").first().click();
    await p.waitForTimeout(2500);
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    await p
      .getByRole("button", { name: "Refresh Region", exact: true })
      .click();
    await p.waitForTimeout(1000);
    const row = p.locator(".layer-summary-row").first();
    assert(
      (await row.innerText()).includes("Query 0 N, -180 E"),
      "Antimeridian normalized",
    );
    assert(posts === prior + 1, "Explicit refresh only");
    out.checks.push(
      "Real Cesium antimeridian center, explicit refresh and empty region status",
    );
    await p.screenshot({ path: "docs/screenshots/step21-antimeridian.png" });
    const queryCount = posts;
    await p.evaluate(() => {
      const q = window.__atlasCoverageQA;
      q.viewer.camera.setView({
        destination: q.fromDegrees(0, 0, 60000000),
        orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
      });
      q.viewer.scene.requestRender();
    });
    await p.waitForTimeout(2500);
    assert(posts === queryCount, "Global zoom never scans extra regions");
    await p.evaluate(() => {
      const q = window.__atlasCoverageQA;
      q.viewer.camera.setView({
        destination: q.fromDegrees(0, 0, 850000),
        orientation: { heading: 0, pitch: Math.PI / 2, roll: 0 },
      });
      q.viewer.scene.requestRender();
    });
    await p.waitForTimeout(2500);
    assert(
      await p
        .getByRole("button", { name: "Refresh Region", exact: true })
        .isDisabled(),
      "Sky-center query disabled",
    );
    assert(
      (await p.locator(".layer-summary-row").first().innerText()).includes(
        "Point the center of the view at Earth",
      ),
      "No invented sky focus",
    );
    out.checks.push(
      "Global zoom performs no regional sweep; looking away from Earth disables region choice",
    );
    assert(out.errors.length === 0, "Page errors");
    out.success = true;
  } catch (e) {
    out.failure = e.stack;
    process.exitCode = 1;
  } finally {
    await b.close();
    fs.writeFileSync(".tools/step21-ui.json", JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out));
  }
})();
