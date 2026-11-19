const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
const path = require("path");
const assert = require("assert/strict");
const base = process.env.ATLAS_QA_URL || "http://127.0.0.1:5173";
const destination =
  process.env.ATLAS_QA_OUT || path.join(__dirname, "../.tools/global-qa");
fs.mkdirSync(destination, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const result = {
    base,
    errors: [],
    checks: [],
    viewports: [],
    requests: [],
    hazard: null,
  };
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await context.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "demo");
      localStorage.setItem(
        "atlas.preferences.v1",
        JSON.stringify({
          imagery: "offline",
          motion: "reduce",
          sidebar: "compact",
        }),
      );
    });
    const page = await context.newPage();
    const openLayers = async () => {
      if (
        !(await page
          .getByRole("button", { name: "Manage layers", exact: true })
          .isVisible())
      )
        await page
          .getByRole("button", { name: "Open navigation", exact: true })
          .click();
      await page
        .getByRole("button", { name: "Manage layers", exact: true })
        .click();
    };
    page.on("pageerror", (e) => result.errors.push(e.message));
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/global/"))
        result.requests.push({
          path: new URL(r.url()).pathname,
          mode: r.headers()["x-atlas-data-mode"],
        });
    });
    await page.goto(base);
    await page.waitForFunction(
      () =>
        document.querySelector('[aria-label="Zoom in"]')?.disabled === false,
    );
    await page.waitForTimeout(1800);
    await openLayers();
    assert.equal(await page.locator(".layer-summary-row").count(), 4);
    assert.equal(
      await page.getByRole("switch", { name: /Enable .*Vessel/ }).count(),
      0,
    );
    await page.screenshot({
      path: path.join(destination, "global-default.png"),
    });
    for (const name of ["Aircraft", "Satellites", "Earthquakes", "Weather"])
      await page
        .getByRole("switch", { name: "Enable " + name, exact: true })
        .uncheck();
    await page
      .locator("summary")
      .filter({ hasText: /^Global intelligence layers$/ })
      .click();
    await page.getByLabel("Airports", { exact: true }).check();
    await page.getByLabel("Ports", { exact: true }).check();
    await page.waitForFunction(() =>
      document
        .querySelector(".global-layers")
        ?.textContent.includes("bundled reference"),
    );
    await page.getByLabel("Find in loaded overlays").fill("Zurich");
    await page
      .getByRole("button", { name: /Zürich|Zurich/, exact: false })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    await page.waitForTimeout(800);
    assert(await page.getByLabel("Reference details").isVisible());
    await page.screenshot({
      path: path.join(destination, "global-airport-globe.png"),
    });
    await page.getByRole("button", { name: "Close reference details" }).click();
    const box = await page.locator(".cesium-widget canvas").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.getByLabel("Reference details").waitFor();
    result.checks.push(
      "Real globe marker picking opens sourced reference card",
    );
    await page.getByRole("button", { name: "Close reference details" }).click();
    await page
      .getByRole("button", { name: "Manage layers", exact: true })
      .click();
    await page
      .locator("summary")
      .filter({ hasText: /^Global intelligence layers$/ })
      .click();
    // Pinned area explicitly follows the settled globe only on request.
    await page
      .getByRole("button", { name: "Load map area", exact: true })
      .click();
    await page.getByLabel("Natural hazards", { exact: true }).check();
    await page.getByLabel("Data mode", { exact: true }).selectOption("live");
    await page.waitForFunction(
      () => {
        const text =
          document.querySelector(".global-layers")?.textContent || "";
        return (
          text.includes("Last successful fetch:") &&
          !text.includes("Last successful fetch: none")
        );
      },
      null,
      { timeout: 30000 },
    );
    const response = await context.request.get(
      base + "/api/v1/global/hazards",
      { headers: { "X-Atlas-Data-Mode": "live" } },
    );
    result.hazard = await response.json();
    assert.equal(result.hazard.status, "ready");
    assert(result.hazard.items.length <= 200);
    assert(
      result.hazard.items.every(
        (item) => item.observed_at && item.source === "NASA EONET",
      ),
    );
    // Keep aggregate verification only; event data remain at the provider.
    result.hazard = {
      status: result.hazard.status,
      count: result.hazard.items.length,
      last_success_at: result.hazard.last_success_at,
      retry_after_seconds: result.hazard.retry_after_seconds,
    };
    await page.getByLabel("Find in loaded overlays").fill("");
    await page
      .locator("summary")
      .filter({ hasText: /^Public cameras/ })
      .click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.global-layers a[href*="webcams.htm?site="]')
          .length === 22,
    );
    const links = await page
      .locator('.global-layers a[href*="webcams.htm?site="]')
      .evaluateAll((es) => es.map((e) => e.href));
    assert(
      links.every((url) =>
        url.startsWith("https://www.nps.gov/subjects/air/webcams.htm?site="),
      ),
    );
    assert.equal(
      await page
        .locator(
          ".global-layers iframe,.global-layers img,.global-layers video",
        )
        .count(),
      0,
    );
    result.checks.push(
      "Four original layers retained; no vessel controls",
      "Sourced airport locate and globe details",
      "Explicit catalog map-area load",
      "Live NASA metadata reaches controls and renderer",
      "22 official camera viewer links without embedded media",
    );
    await page
      .locator("summary")
      .filter({ hasText: /^Public cameras/ })
      .click();
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await page
        .getByRole("button", { name: "Close intelligence layers", exact: true })
        .click();
      await page.setViewportSize({ width, height });
      await openLayers();
      await page
        .locator("summary")
        .filter({ hasText: /^Global intelligence layers$/ })
        .click();
      await page
        .getByLabel("Airports", { exact: true })
        .scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(destination, `global-layers-${width}.png`),
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert.equal(overflow, false);
      await page.getByLabel("Find in loaded overlays").focus();
      await page.keyboard.press("Tab");
      assert(
        await page.evaluate(() => document.activeElement !== document.body),
      );
      result.viewports.push({ width, height, overflow, keyboardFocus: true });
    }
    await page
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    await page.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await openLayers();
    await page
      .locator("summary")
      .filter({ hasText: /^Global intelligence layers$/ })
      .click();
    await page
      .getByLabel("Natural hazards", { exact: true })
      .scrollIntoViewIfNeeded();
    await page.waitForFunction(() =>
      document
        .querySelector(".global-layers")
        ?.textContent.includes("Offline: retained server memory only"),
    );
    await page.screenshot({
      path: path.join(destination, "global-offline-mobile.png"),
    });
    assert(
      (await page.locator(".global-layers").innerText()).includes(
        "retained/stale",
      ),
    );
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("dialog[open].layers-dialog").count(), 0);
    result.checks.push(
      "Offline retains timestamped NASA cache and local catalogs",
      "Escape closes mobile modal; focus remains usable",
      "No horizontal overflow at four target sizes",
    );
    assert.equal(result.errors.length, 0);
  } finally {
    fs.writeFileSync(
      path.join(destination, "measurements.json"),
      JSON.stringify(result, null, 2),
    );
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
