const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE ||
    "../.tools/browser/node_modules/playwright",
);
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw new Error(m);
};
const url = process.env.ATLAS_QA_URL || "http://127.0.0.1:5173";
const tokenPath = ".tools/step19-ion-token.txt";
const token = fs.existsSync(tokenPath)
  ? fs.readFileSync(tokenPath, "utf8").trim()
  : "";
const workflowOnly = process.env.ATLAS_QA_PHASE === "workflow";
const report = {
  authenticatedInput: Boolean(token),
  samples: [],
  viewports: [],
  failures: [],
  errors: [],
  checks: [],
};
const redact = (value) => {
  let s = String(value).replace(
    /([?&](?:access_token|key|token)=)[^&\s"']+/gi,
    "$1[redacted]",
  );
  if (token) s = s.split(token).join("[redacted]");
  return s;
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await context.addInitScript(() => {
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
      for (const layer of [
        "aircraft",
        "satellites",
        "maritime",
        "weather",
        "seismic",
      ])
        localStorage.setItem(`atlas.layer.${layer}.v1`, "false");
    });
    const page = await context.newPage();
    const tiles = [];
    let expectedFailure = false;
    page.on("pageerror", (e) => report.errors.push(redact(e.message)));
    page.on("console", (m) => {
      if (m.type() === "error")
        (expectedFailure ? report.failures : report.errors).push(
          redact(m.text()),
        );
    });
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin !== new URL(url).origin)
        tiles.push({ host: u.host, path: u.pathname, status: r.status() });
    });
    await page.goto(url);
    await page.waitForFunction(
      () => !document.querySelector('button[aria-label="Zoom in"]')?.disabled,
    );
    const settings = async () =>
      page.getByRole("button", { name: "Change basemap", exact: true }).click();
    const status = () =>
      page.getByLabel("Basemap status", { exact: true }).textContent();
    const camera = async () => {
      if (url.includes(":5173"))
        return page.evaluate(
          async () =>
            (
              await import("/src/features/globe/telemetry.ts")
            ).telemetryStore.getSnapshot().camera,
        );
      return page.locator(".camera-altitude").textContent();
    };
    const switchMap = async (mode) => {
      const before = await camera();
      await settings();
      await page.locator("#imagery-preference").selectOption(mode);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(100);
      assert(
        JSON.stringify(await camera()) === JSON.stringify(before),
        "basemap preserves exact camera telemetry",
      );
    };
    const settle = async () => {
      await page.waitForFunction(
        () =>
          !document
            .querySelector('[aria-label="Basemap status"]')
            .textContent.includes("Loading"),
        { timeout: 16000 },
      );
      await page.waitForTimeout(250);
    };
    const capture = async (place, scale, mode, save = false) => {
      const first = tiles.length,
        start = Date.now();
      await switchMap(mode);
      await settle();
      const s = await status();
      report.samples.push({
        place,
        scale,
        mode,
        camera: await camera(),
        settleMs: Date.now() - start,
        status: s,
        requests: tiles.slice(first),
      });
      if (save)
        await page.screenshot({
          path: `docs/screenshots/step19-${place}-${scale}-${mode}.png`,
        });
      if (mode === "ion")
        assert(
          !s.includes("Using offline"),
          "authenticated ion imagery is active",
        );
    };
    await settings();
    assert(
      await page.locator('option[value="ion"]').isDisabled(),
      "ion disabled without session configuration",
    );
    await page.keyboard.press("Escape");
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await settings();
      await page
        .getByText("Configure high-resolution imagery", { exact: true })
        .click();
      await page.locator("#ion-session-token").focus();
      assert(
        await page
          .locator("#ion-session-token")
          .evaluate((e) => e.type === "password"),
        "masked token",
      );
      report.viewports.push({
        width,
        height,
        overflow: await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
      });
      assert(!report.viewports.at(-1).overflow, "no viewport overflow");
      await page.screenshot({
        path: `docs/screenshots/step19-config-${width}.png`,
      });
      await page.keyboard.press("Escape");
      assert(
        await page
          .getByRole("button", { name: "Change basemap", exact: true })
          .evaluate((e) => e === document.activeElement),
        "Escape restores focus",
      );
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    const apply = async (value) => {
      await settings();
      const details = page
        .locator("details")
        .filter({
          has: page.getByText("Configure high-resolution imagery", {
            exact: true,
          }),
        });
      if (!(await details.evaluate((e) => e.open)))
        await details.locator("summary").click();
      await page.locator("#ion-session-token").fill(value);
      await page
        .getByRole("button", { name: "Apply and load aerial", exact: true })
        .click();
      assert(
        (await page.locator("#ion-session-token").inputValue()) === "",
        "token input cleared after applying",
      );
      await page.keyboard.press("Escape");
    };
    if (token) {
      await apply(token);
      await settle();
      assert(
        !(await status()).includes("Using offline"),
        "real ion startup succeeds",
      );
    }
    const modes = [
      "blue-marble",
      "offline",
      "osm",
      "sentinel",
      ...(token ? ["ion"] : []),
    ];
    const zoom = async (count) => {
      for (let i = 0; i < count; i++) {
        await page
          .getByRole("button", { name: "Zoom in", exact: true })
          .click();
        await page.waitForTimeout(110);
      }
      await page.waitForTimeout(300);
    };
    if (!workflowOnly) {
      for (const scale of ["global", "continental"]) {
        await page
          .getByRole("button", { name: "Home view", exact: true })
          .click();
        await page.waitForTimeout(350);
        if (scale === "continental") await zoom(4);
        for (const mode of modes)
          await capture(
            "earth",
            scale,
            mode,
            mode === "sentinel" || mode === "ion",
          );
      }
      for (const [place, coords] of [
        ["zurich", "47.3769, 8.5417"],
        ["dallas", "32.7767, -96.7970"],
        ["delhi", "28.6139, 77.2090"],
      ]) {
        await page.keyboard.press("Control+k");
        await page.getByRole("searchbox").fill(coords);
        await page.locator(".search-panel form").press("Enter");
        await page.locator(".location-result").first().click();
        await page.waitForTimeout(400);
        const close = page.getByRole("button", {
          name: "Close inspector",
          exact: true,
        });
        if (await close.count()) await close.click();
        for (const scale of ["city", "neighborhood"]) {
          if (scale === "neighborhood") await zoom(7);
          for (const mode of place === "zurich"
            ? modes
            : ["blue-marble", "sentinel", ...(token ? ["ion"] : [])])
            await capture(place, scale, mode, scale === "neighborhood");
        }
        if (token) {
          await switchMap("ion");
          await settle();
          await zoom(6);
          for (const mode of ["sentinel", "ion"])
            await capture(place, "maximum", mode, true);
        }
      }
    }
    if (!token)
      report.checks.push(
        "No authorized token supplied: no ion imagery, building-detail or after screenshots claimed.",
      );
    // Faults use a deliberately invalid fixture token and intercepted metadata, never a real provider response.
    expectedFailure = true;
    for (const code of [401, 403, 429, 503]) {
      await page.route("https://api.cesium.com/v1/assets/2/endpoint**", (r) =>
        r.fulfill({
          status: code,
          body: "{}",
          contentType: "application/json",
        }),
      );
      await apply(`fixture-${code}`);
      await settle();
      assert(
        (await status()).includes("Using offline Natural Earth"),
        "service failure uses local fallback",
      );
      report.checks.push(`Mocked ${code}: local fallback, no automatic retry.`);
      await page.unroute("https://api.cesium.com/v1/assets/2/endpoint**");
    }
    await page.route(
      "https://api.cesium.com/v1/assets/2/endpoint**",
      async (r) => {
        await new Promise((resolve) => setTimeout(resolve, 14000));
        await r.abort().catch(() => {});
      },
    );
    await apply("fixture-slow");
    await settle();
    assert(
      (await status()).includes("Using offline Natural Earth"),
      "slow metadata deadline fallback",
    );
    report.checks.push(
      "Mocked slow metadata: 12-second initialization deadline.",
    );
    await page.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await page.waitForTimeout(300);
    const offlineRequests = [];
    page.on("request", (r) => {
      if (new URL(r.url()).origin !== new URL(url).origin)
        offlineRequests.push(new URL(r.url()).host);
    });
    const before = tiles.length;
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.waitForTimeout(500);
    assert(
      tiles.length === before && offlineRequests.length === 0,
      "Offline produces no new external imagery requests",
    );
    report.checks.push(
      "Offline local imagery; session token excluded from localStorage.",
    );
    const stored = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    assert(
      !stored.includes("fixture-") && (!token || !stored.includes(token)),
      "no credential persistence",
    );
    await settings();
    await page
      .getByText("Configure high-resolution imagery", { exact: true })
      .click();
    await page
      .getByRole("button", { name: "Forget token", exact: true })
      .click();
    assert(
      await page.locator('option[value="ion"]').isDisabled(),
      "Forget disables unconfigured ion",
    );
    await page.keyboard.press("Escape");
    await page.reload();
    await page.waitForFunction(
      () => !document.querySelector('button[aria-label="Zoom in"]')?.disabled,
    );
    await settings();
    assert(
      await page.locator('option[value="ion"]').isDisabled(),
      "reload needs token again",
    );
    assert(report.errors.length === 0, "no normal-flow browser errors");
  } finally {
    fs.writeFileSync(
      workflowOnly
        ? ".tools/step19-workflow.json"
        : ".tools/step19-browser.json",
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        {
          authenticatedInput: report.authenticatedInput,
          samples: report.samples.length,
          viewports: report.viewports,
          checks: report.checks,
          errors: report.errors,
        },
        null,
        2,
      ),
    );
    await browser.close();
  }
})().catch((e) => {
  console.error(redact(e.message));
  process.exitCode = 1;
});
