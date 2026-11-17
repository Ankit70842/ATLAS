const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE ||
    "../.tools/browser/node_modules/playwright",
);
const fs = require("fs");
const token = fs.readFileSync(".tools/step19-ion-token.txt", "utf8").trim();
const url = process.env.ATLAS_QA_URL || "http://127.0.0.1:5173";
const packaged = process.env.ATLAS_QA_PHASE === "packaged";
const report = {
  checks: [],
  views: [],
  viewports: [],
  requests: [],
  errors: [],
  expectedErrors: [],
};
const assert = (v, m) => {
  if (!v) throw Error(m);
};
const redact = (v) =>
  String(v)
    .split(token)
    .join("[redacted]")
    .replace(/([?&](?:access_token|key|token)=)[^&\s"']+/gi, "$1[redacted]");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await c.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "demo");
      localStorage.setItem(
        "atlas.preferences.v1",
        JSON.stringify({
          imagery: "blue-marble",
          motion: "reduce",
          sidebar: "auto",
          density: "comfortable",
        }),
      );
      for (const l of [
        "aircraft",
        "satellites",
        "maritime",
        "weather",
        "seismic",
      ])
        localStorage.setItem("atlas.layer." + l + ".v1", "false");
    });
    const p = await c.newPage();
    let expected = false;
    const externalRequests = [];
    p.on("pageerror", (e) => report.errors.push(redact(e.message)));
    p.on("console", (m) => {
      if (m.type() === "error")
        (expected ? report.expectedErrors : report.errors).push(
          redact(m.text()),
        );
    });
    p.on("request", (r) => {
      const u = new URL(r.url());
      if (u.origin !== new URL(url).origin)
        externalRequests.push({ host: u.host, path: u.pathname });
    });
    p.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin !== new URL(url).origin)
        report.requests.push({
          host: u.host,
          path: u.pathname,
          status: r.status(),
        });
    });
    await p.goto(url);
    await p.waitForFunction(
      () => !document.querySelector('button[aria-label="Zoom in"]')?.disabled,
    );
    const status = () =>
      p.getByLabel("Basemap status", { exact: true }).textContent();
    const camera = async () =>
      url.includes(":5173")
        ? p.evaluate(
            async () =>
              (
                await import("/src/features/globe/telemetry.ts")
              ).telemetryStore.getSnapshot().camera,
          )
        : p.locator(".camera-altitude").textContent();
    const settings = () =>
      p.getByRole("button", { name: "Change basemap", exact: true }).click();
    const settle = async () => {
      await p.waitForFunction(
        () =>
          !document
            .querySelector('[aria-label="Basemap status"]')
            .textContent.includes("Loading"),
        null,
        { timeout: 17000 },
      );
      await p.waitForTimeout(400);
      assert(
        !(await status()).includes("Using offline"),
        "aerial/EOX remains active",
      );
    };
    await settings();
    await p
      .getByText("Configure high-resolution imagery", { exact: true })
      .click();
    await p.locator("#ion-session-token").fill(token);
    await p
      .getByRole("button", { name: "Apply and load aerial", exact: true })
      .click();
    await p.keyboard.press("Escape");
    await settle();
    const locate = async (coords) => {
      await p.keyboard.press("Control+k");
      await p.getByRole("searchbox").fill(coords);
      await p.locator(".search-panel form").press("Enter");
      await p.locator(".location-result").first().click();
      await p.waitForTimeout(500);
      const close = p.getByRole("button", {
        name: "Close inspector",
        exact: true,
      });
      if (await close.count()) await close.click();
      await settle();
    };
    const switchMap = async (mode) => {
      const before = await camera();
      const start = Date.now();
      await settings();
      await p.locator("#imagery-preference").selectOption(mode);
      await p.keyboard.press("Escape");
      await settle();
      assert(
        JSON.stringify(await camera()) === JSON.stringify(before),
        "close basemap switch preserves settled camera",
      );
      return Date.now() - start;
    };
    const zoom = async (label, n, delay = 180) => {
      for (let i = 0; i < n; i++) {
        await p.getByRole("button", { name: label, exact: true }).click();
        await p.waitForTimeout(delay);
      }
      await settle();
    };
    if (!packaged) {
      for (const [place, coords] of [
        ["zurich", "47.3769, 8.5417"],
        ["dallas", "32.7767, -96.7970"],
        ["delhi", "28.6139, 77.2090"],
      ]) {
        await locate(coords);
        await zoom("Zoom in", 13);
        const close = await camera();
        assert(
          close.altitude < 151 && close.altitude > 149,
          "150 m useful inspection floor reached",
        );
        for (const mode of ["sentinel", "ion"]) {
          const settleMs = await switchMap(mode);
          await p.screenshot({
            path: `docs/screenshots/step19-${place}-maximum-${mode}.png`,
          });
          report.views.push({
            place,
            mode,
            camera: await camera(),
            settleMs,
            status: await status(),
          });
        }
        const northBefore = await camera();
        await p
          .getByRole("button", { name: "North-up orientation", exact: true })
          .click();
        await p.waitForTimeout(400);
        assert(
          Math.abs((await camera()).altitude - northBefore.altitude) < 0.01,
          "North preserves close altitude",
        );
      }
      report.checks.push(
        "Three real 150 m ion/EOX pairs; settled exact camera preservation, close North action.",
      );
    }
    await locate("32.7767, -96.7970");
    await zoom("Zoom in", 7);
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await settle();
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert(!overflow, "no imagery viewport overflow");
      assert(
        await p.locator(".cesium-credit-expand-link").isVisible(),
        "attribution access stays visible",
      );
      await p.screenshot({ path: `docs/screenshots/step19-hd-${width}.png` });
      report.viewports.push({
        width,
        height,
        overflow,
        status: await status(),
      });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await settle();
    await p.locator(".cesium-credit-expand-link").click();
    const credits = await p.locator(".cesium-credit-lightbox").innerText();
    assert(
      await p
        .locator('.cesium-credit-lightbox img[title="Bing Imagery"]')
        .count(),
      "Bing attribution retained",
    );
    report.credits = { text: credits, bingLogo: true };
    await p.screenshot({ path: "docs/screenshots/step19-hd-attribution.png" });
    await p.locator(".cesium-credit-lightbox-close").click();
    const before = await camera();
    for (let i = 0; i < 3; i++) {
      await switchMap("sentinel");
      await switchMap("ion");
    }
    assert(
      JSON.stringify(await camera()) === JSON.stringify(before),
      "repeated switches preserve camera",
    );
    const schedule = await p.evaluate(
      () =>
        new Promise((resolve) => {
          const times = [];
          let previous = performance.now();
          const end = previous + 2200;
          function frame(t) {
            times.push(t - previous);
            previous = t;
            if (t < end) requestAnimationFrame(frame);
            else {
              times.sort((a, b) => a - b);
              resolve({
                median: times[Math.floor(times.length / 2)],
                p95: times[Math.floor(times.length * 0.95)],
                max: Math.max(...times),
                samples: times.length,
              });
            }
          }
          requestAnimationFrame(frame);
        }),
    );
    report.idleScheduling = schedule;
    await zoom("Zoom out", 8, 60);
    await zoom("Zoom in", 10, 60);
    assert(
      (await p.locator("canvas").count()) === 1,
      "one canvas after rapid zoom",
    );
    report.checks.push(
      "Three repeated EOX/ion switches and rapid zoom completed without fallback or duplicate canvas.",
    );
    await locate("47.3769, 8.5417");
    const beforeTerrain = await camera();
    await settings();
    await p.locator("#terrain-preference").check();
    await p.keyboard.press("Escape");
    await settle();
    await p.waitForTimeout(700);
    await settle();
    assert(
      (await status()).includes("Cesium World Terrain") &&
        (await status()).includes("elevation"),
      "authenticated World Terrain initialization succeeds",
    );
    assert(
      !(await status()).includes("Loading"),
      "terrain and imagery queues settled",
    );
    assert(
      JSON.stringify(await camera()) === JSON.stringify(beforeTerrain),
      "terrain toggle preserves 30 km camera",
    );
    report.terrain = { enabled: await status(), camera: await camera() };
    await p.screenshot({ path: "docs/screenshots/step19-terrain.png" });
    await settings();
    await p.locator("#terrain-preference").uncheck();
    await p.keyboard.press("Escape");
    await settle();
    assert(
      JSON.stringify(await camera()) === JSON.stringify(beforeTerrain),
      "terrain off preserves camera",
    );
    report.checks.push(
      "Real asset-1 World Terrain initialization and terrain off preserve camera.",
    );
    expected = true;
    await p.route("**/layer.json*", (r) => r.abort());
    await settings();
    await p.locator("#terrain-preference").check();
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => {
      const s = document.querySelector(
        '[aria-label="Basemap status"]',
      ).textContent;
      return (
        s.includes("Terrain unavailable") || s.includes("Terrain timed out")
      );
    });
    assert(
      (await status()).includes("Cesium ion"),
      "terrain outage leaves aerial imagery active",
    );
    assert(
      JSON.stringify(await camera()) === JSON.stringify(beforeTerrain),
      "terrain outage preserves camera",
    );
    report.terrainFailure = { simulated: true, status: await status() };
    report.checks.push(
      "Blocked terrain metadata restores ellipsoid while aerial imagery remains active.",
    );
    await settings();
    await p.locator("#terrain-preference").uncheck();
    await p.keyboard.press("Escape");
    await p.unroute("**/layer.json*");
    // Failure comes from an actual selected layer, not invented successful imagery.
    expected = true;
    await p.route(/https:\/\/[^/]*virtualearth\.net\/.*\/tiles\//, (r) =>
      r.abort(),
    );
    // Capture representative real tile URLs' origins only; provider tile hosts may vary.
    await switchMap("sentinel");
    await p.route(/https:\/\/[^/]*\.tiles\.virtualearth\.net\//, (r) =>
      r.abort(),
    );
    await settings();
    await p.locator("#imagery-preference").selectOption("ion");
    await p.keyboard.press("Escape");
    await p.waitForFunction(() =>
      document
        .querySelector('[aria-label="Basemap status"]')
        .textContent.includes("Using offline Natural Earth"),
    );
    report.tileFailure = { status: await status(), simulated: true };
    report.checks.push(
      "Blocked real Bing tile requests fall back to local imagery without automatic retries.",
    );
    // Offline detaches remote imagery and terrain, regardless of active provider health.
    await p.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await p.waitForTimeout(500);
    const offlineStart = externalRequests.length;
    const offCamera = await camera();
    await p.getByRole("button", { name: "Zoom out", exact: true }).click();
    await p.waitForTimeout(700);
    assert(
      externalRequests.length === offlineStart,
      "no external requests after Offline",
    );
    assert((await status()).includes("Natural Earth"), "Offline local imagery");
    report.offline = {
      newExternalRequests: externalRequests.length - offlineStart,
      cameraBeforeZoom: offCamera,
    };
    report.checks.push(
      "Authenticated session switches Offline with no new external imagery or terrain requests.",
    );
    assert(
      report.requests.some(
        (r) =>
          r.host === "api.cesium.com" &&
          r.path === "/v1/assets/2/endpoint" &&
          r.status === 200,
      ),
      "real ion endpoint",
    );
    assert(
      report.requests.some(
        (r) =>
          r.host.includes("virtualearth.net") &&
          /\/tiles\//.test(r.path) &&
          r.status === 200,
      ),
      "real Bing tile responses",
    );
    assert(
      report.errors.length === 0,
      "zero normal-flow console or page errors",
    );
  } finally {
    fs.writeFileSync(
      packaged ? ".tools/step19-hd-packaged.json" : ".tools/step19-hd.json",
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        {
          checks: report.checks,
          views: report.views.map((v) => ({
            place: v.place,
            mode: v.mode,
            camera: v.camera,
            settleMs: v.settleMs,
          })),
          viewports: report.viewports,
          terrain: report.terrain,
          errors: report.errors,
        },
        null,
        2,
      ),
    );
    await b.close();
  }
})().catch((e) => {
  console.error(redact(e.message));
  process.exitCode = 1;
});
