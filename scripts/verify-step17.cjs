const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE || "playwright",
);
const fs = require("fs");
fs.mkdirSync(".tools/step17-qa/screenshots", { recursive: true });
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const report = { errors: [], checks: [], viewports: [], responses: [] };
  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      acceptDownloads: true,
    });
    await context.addInitScript(() => {
      if (!localStorage.getItem("atlas.dataMode.v1"))
        localStorage.setItem("atlas.dataMode.v1", "demo");
      localStorage.setItem("atlas.layer.maritime.v1", "true");
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", (e) => report.errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") report.errors.push(m.text());
    });
    page.on("response", async (r) => {
      if (r.url().includes("/api/v1/")) {
        try {
          const b = await r.json();
          report.responses.push({
            path: new URL(r.url()).pathname,
            status: r.status(),
            source: b.source?.id,
            total: b.total,
            points: b.points?.length,
          });
        } catch {}
      }
    });
    const start = Date.now();
    await page.goto(process.env.ATLAS_QA_URL || "http://127.0.0.1:8002");
    await page.waitForFunction(() => {
      const b = document.querySelector('button[aria-label="Zoom in"]');
      return b && !b.disabled;
    });
    report.rendererReadyMs = Date.now() - start;
    await page.waitForTimeout(1800);
    assert((await page.locator("canvas").count()) === 1, "single viewer");
    assert(
      (await page.locator(".inspector").count()) === 0,
      "Inspector collapsed",
    );
    await page.waitForTimeout(200);
    await page.screenshot({
      path: ".tools/step17-qa/screenshots/step17-desktop.png",
    });
    report.resources = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((r) => r.name.includes("blue-marble"))
        .map((r) => ({
          name: new URL(r.name).pathname,
          start: r.startTime,
          end: r.responseEnd,
          bytes: r.transferSize,
        })),
    );
    const sample = page.evaluate(
      () =>
        new Promise((resolve) => {
          const times = [];
          let last = performance.now(),
            start = last;
          function frame(now) {
            times.push(now - last);
            last = now;
            if (now - start < 2200) requestAnimationFrame(frame);
            else {
              times.sort((a, b) => a - b);
              resolve({
                median: times[Math.floor(times.length * 0.5)],
                p95: times[Math.floor(times.length * 0.95)],
                max: times.at(-1),
                samples: times.length,
              });
            }
          }
          requestAnimationFrame(frame);
        }),
    );
    await page.mouse.move(1050, 500);
    await page.mouse.down();
    await page.mouse.move(1190, 560, { steps: 32 });
    await page.mouse.up();
    report.cameraSchedulingMs = await sample;
    await page.getByRole("button", { name: "Home view", exact: true }).click();
    await page.waitForTimeout(850);
    const beforeCanvas = await page.locator("canvas").boundingBox();
    await page
      .getByRole("button", { name: "Manage layers", exact: true })
      .click();
    assert(
      (await page.locator(".floating-dialog").count()) === 1,
      "desktop floating layer manager",
    );
    assert(
      (await page.locator('.layer-summary [role="switch"]').count()) === 5,
      "five layers",
    );
    assert(
      (await page.locator(".layer-summary").innerText()).includes("DEMO"),
      "demo status",
    );
    const canvasAfter = await page.locator("canvas").boundingBox();
    assert(
      JSON.stringify(beforeCanvas) === JSON.stringify(canvasAfter),
      "panel preserves canvas geometry",
    );
    await page.waitForTimeout(200);
    await page.screenshot({
      path: ".tools/step17-qa/screenshots/step17-layers.png",
    });
    const toggle = page.getByLabel("Enable Aircraft", { exact: true });
    await toggle.uncheck();
    await toggle.check();
    await page
      .getByText("Advanced filters and object lists", { exact: true })
      .click();
    for (const [name, selector, file] of [
      ["Aircraft layer", ".aircraft-details", "aircraft"],
      ["Satellite layer", ".satellite-details", "satellite"],
      ["Earthquake layer", ".seismic-details", "earthquake"],
    ]) {
      const region = page.locator(`[aria-label="${name}"]`);
      const inspect = region.getByRole("button", { name: /^Inspect / }).first();
      if (!(await inspect.count())) {
        console.log(
          "regions",
          await page
            .locator("[aria-label]")
            .evaluateAll((a) =>
              a
                .map((e) => e.getAttribute("aria-label"))
                .filter((v) => /layer/i.test(v)),
            ),
        );
        throw Error("missing inspect " + name);
      }
      await inspect.click();
      await page.waitForTimeout(1350);
      assert(
        await page.locator(".inspector").isVisible(),
        "Inspector visible " + file,
      );
      await page.waitForTimeout(200);
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `.tools/step17-qa/screenshots/step17-${file}.png`,
      });
      await page
        .getByRole("button", { name: "Close inspector", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Home view", exact: true })
        .click();
      await page.waitForTimeout(800);
      await page
        .getByRole("button", { name: "Manage layers", exact: true })
        .click();
      await page
        .getByText("Advanced filters and object lists", { exact: true })
        .click();
    }
    await page.keyboard.press("Escape");
    await page.getByText("Timeline controls", { exact: true }).click();
    await page
      .getByRole("button", { name: "Synthetic timeline demo", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Play timeline", exact: true })
      .click();
    await page.waitForTimeout(500);
    await page
      .getByRole("button", { name: "Pause playback", exact: true })
      .click();
    await page.getByLabel("Playback speed", { exact: true }).selectOption("2");
    await page.getByLabel("Selected time", { exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
    await page.screenshot({
      path: ".tools/step17-qa/screenshots/step17-timeline.png",
    });
    await page
      .getByRole("button", { name: "Live/current", exact: true })
      .click();
    await page.getByText("Timeline controls", { exact: true }).click();
    await page.keyboard.press("Control+k");
    await page.getByRole("searchbox").fill("47.4, 8.5");
    await page.locator(".search-panel form").press("Enter");
    await page.locator(".location-result").first().click();
    await page.waitForTimeout(1400);
    await page
      .getByRole("button", { name: "Save location", exact: true })
      .click();
    if (
      await page
        .getByRole("button", { name: "Close inspector", exact: true })
        .count()
    )
      await page
        .getByRole("button", { name: "Close inspector", exact: true })
        .click();
    await page.getByRole("button", { name: "Bookmarks", exact: true }).click();
    assert(
      (await page.locator(".bookmarks-list").innerText()).includes("47.4"),
      "bookmark preserved",
    );
    await page
      .getByRole("button", { name: "Global View", exact: true })
      .click();
    await page.getByRole("button", { name: "Home view", exact: true }).click();
    await page.waitForTimeout(900);
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      const metrics = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        canvas: document
          .querySelector("canvas")
          .getBoundingClientRect()
          .toJSON(),
      }));
      assert(!metrics.overflow, "no overflow " + width);
      assert(metrics.canvas.width === width, "full canvas " + width);
      await page.waitForTimeout(200);
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `.tools/step17-qa/screenshots/step17-${width}.png`,
      });
      if (width < 1024) {
        await page
          .getByRole("button", { name: "Open navigation", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Manage layers", exact: true })
          .click();
      } else
        await page
          .getByRole("button", { name: "Manage layers", exact: true })
          .click();
      const sw = page.getByLabel("Enable Weather", { exact: true });
      assert(await sw.isVisible(), "layer controls visible " + width);
      await sw.focus();
      assert(
        await sw.evaluate((e) => e === document.activeElement),
        "keyboard focus switch",
      );
      await page.waitForTimeout(200);
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `.tools/step17-qa/screenshots/step17-panel-${width}.png`,
      });
      await page.keyboard.press("Escape");
      report.viewports.push({ width, height, ...metrics });
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await page
      .getByRole("button", { name: "Change basemap", exact: true })
      .click();
    const camera = await page.locator(".camera-altitude").innerText();
    await page.locator("#imagery-preference").selectOption("offline");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    assert(
      (
        await page.locator('[aria-label="Basemap status"]').textContent()
      ).includes("Natural Earth"),
      "Natural Earth switch",
    );
    assert(
      (await page.locator(".camera-altitude").innerText()) === camera,
      "basemap preserves camera altitude",
    );
    await page
      .getByRole("button", { name: "Change basemap", exact: true })
      .click();
    await page.locator("#imagery-preference").selectOption("blue-marble");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await page.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await page.reload();
    assert(
      (await page.getByLabel("Data mode", { exact: true }).inputValue()) ===
        "offline",
      "offline persisted",
    );
    report.checks.push(
      "Demo five-layer toggles, selected aircraft/satellite/earthquake, timeline playback/scrubbing/speed, coordinate fly-to/bookmark, all viewports, focus, local basemap switching, offline persistence",
    );
    fs.writeFileSync(
      ".tools/step17-qa/results.json",
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
    assert(report.errors.length === 0, "no console/page errors");
  } finally {
    fs.writeFileSync(
      ".tools/step17-qa/results.json",
      JSON.stringify(report, null, 2),
    );
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
