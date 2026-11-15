const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE || "playwright",
);
const fs = require("fs");
fs.mkdirSync(".tools", { recursive: true });
const assert = (value, message) => {
  if (!value) throw Error(message);
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const report = {
    errors: [],
    consoleErrors: [],
    expectedTileErrors: [],
    tiles: [],
    checks: [],
  };
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await context.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "demo");
      for (const l of [
        "aircraft",
        "satellites",
        "seismic",
        "weather",
        "maritime",
      ])
        localStorage.setItem("atlas.layer." + l + ".v1", "false");
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    let blockingTiles = false;
    page.on("console", (message) => {
      if (message.type() === "error")
        (blockingTiles ? report.expectedTileErrors : report.consoleErrors).push(
          message.text(),
        );
    });
    page.on("response", (r) => {
      if (r.url().includes("tiles.maps.eox.at"))
        report.tiles.push({ url: r.url(), status: r.status() });
    });
    await page.goto(process.env.ATLAS_QA_URL || "http://127.0.0.1:8002");
    await page.waitForFunction(() => {
      const e = document.querySelector('button[aria-label="Zoom in"]');
      return e && !e.disabled;
    });
    const basemap = async (value) => {
      await page
        .getByRole("button", { name: "Change basemap", exact: true })
        .click();
      await page.locator("#imagery-preference").selectOption(value);
      await page.keyboard.press("Escape");
    };
    const capture = async (name) => {
      await page.screenshot({ path: `docs/screenshots/step18-${name}.png` });
    };
    await page.keyboard.press("Control+k");
    await page.getByRole("searchbox").fill("47.4, 8.5");
    await page.locator(".search-panel form").press("Enter");
    await page.locator(".location-result").first().click();
    await page.waitForTimeout(1800);
    const inspector = page.getByRole("button", {
      name: "Close inspector",
      exact: true,
    });
    if (await inspector.count()) await inspector.click();
    await capture("before-city");
    const altitude = await page.locator(".camera-altitude").innerText();
    await basemap("sentinel");
    await page.waitForTimeout(9000);
    report.satelliteStatus = await page
      .getByLabel("Basemap status", { exact: true })
      .textContent();
    assert(report.satelliteStatus.includes("EOX"), "EOX active");
    assert(
      report.tiles.some((t) => t.status === 200),
      "real EOX tiles loaded",
    );
    assert(
      (await page.locator(".camera-altitude").innerText()) === altitude,
      "camera retained",
    );
    assert(
      await page
        .locator(".cesium-credit-textContainer")
        .innerText()
        .then((s) => s.includes("Copernicus Sentinel data 2016")),
      "visible EOX attribution",
    );
    await capture("city");
    report.viewports = [];
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(600);
      const metrics = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        credit: document
          .querySelector(".cesium-credit-textContainer")
          .getBoundingClientRect()
          .toJSON(),
        canvas: document
          .querySelector("canvas")
          .getBoundingClientRect()
          .toJSON(),
      }));
      assert(
        !metrics.overflow && metrics.canvas.width === width,
        "satellite viewport fits " + width,
      );
      assert(
        metrics.credit.left >= 0 && metrics.credit.right <= width,
        "credit stays in viewport " + width,
      );
      report.viewports.push({ width, height, ...metrics });
      await capture("satellite-" + width);
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    for (let i = 0; i < 5; i++) {
      await page.getByRole("button", { name: "Zoom in", exact: true }).click();
      await page.waitForTimeout(330);
    }
    await page.waitForTimeout(5000);
    await capture("close");
    await page.getByRole("button", { name: "Home view", exact: true }).click();
    await page.waitForTimeout(2000);
    for (let i = 0; i < 3; i++) {
      await page.getByRole("button", { name: "Zoom in", exact: true }).click();
      await page.waitForTimeout(330);
    }
    await page.waitForTimeout(5000);
    await capture("continent");
    const beforeOffline = await page.locator(".camera-altitude").innerText();
    await page.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await page.waitForTimeout(500);
    assert(
      (await page.locator(".camera-altitude").innerText()) === beforeOffline,
      "Offline preserves camera",
    );
    const offlineRequests = [];
    page.on("request", (r) => {
      if (new URL(r.url()).origin !== new URL(page.url()).origin)
        offlineRequests.push(r.url());
    });
    blockingTiles = true;
    await page.route("https://**/*", (r) => r.abort());
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.waitForTimeout(600);
    assert(
      await page
        .getByLabel("Basemap status", { exact: true })
        .textContent()
        .then((s) => s.includes("Natural Earth")),
      "Offline forces local provider",
    );
    assert(
      offlineRequests.length === 0,
      "no online imagery requests in Offline",
    );
    report.offline = {
      requests: [...offlineRequests],
      altitudeBefore: beforeOffline,
    };
    await capture("offline");
    await page.getByLabel("Data mode", { exact: true }).selectOption("demo");
    await basemap("offline");
    await basemap("sentinel");
    await page.waitForFunction(() =>
      document
        .querySelector('[aria-label="Basemap status"]')
        .textContent.includes("Using offline Natural Earth"),
    );
    report.checks.push(
      "Real satellite tiles, visible credit, camera preservation, close/continental views, Offline no online requests, blocked tile fallback",
    );
    assert(report.errors.length === 0, "no page errors");
    assert(report.consoleErrors.length === 0, "no normal-flow console errors");
  } finally {
    fs.writeFileSync(
      ".tools/step18-browser.json",
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        {
          ...report,
          tiles: {
            count: report.tiles.length,
            statuses: [...new Set(report.tiles.map((t) => t.status))],
          },
        },
        null,
        2,
      ),
    );
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
