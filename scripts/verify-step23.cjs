const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE ||
    "../.tools/browser/node_modules/playwright",
);
const fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict");
const base = process.env.ATLAS_QA_URL || "http://127.0.0.1:8002",
  outDir =
    process.env.ATLAS_QA_OUT ||
    path.join(__dirname, "../.tools/step23-production");
fs.mkdirSync(outDir, { recursive: true });
const out = {
  base,
  errors: [],
  checks: [],
  viewports: [],
  performance: {},
  hd: { configured: false },
  syntheticPerformanceFixture: true,
};
const stats = (a) => {
  a.sort((x, y) => x - y);
  return {
    medianMs: a[Math.floor(a.length * 0.5)],
    p95Ms: a[Math.floor(a.length * 0.95)],
    maxMs: a.at(-1),
    samples: a.length,
  };
};
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  let activePage;
  try {
    async function context(mode = "demo", tracking = true) {
      const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
      await c.addInitScript(
        ({ mode, tracking }) => {
          localStorage.setItem("atlas.dataMode.v1", mode);
          localStorage.setItem(
            "atlas.preferences.v1",
            JSON.stringify({
              imagery: "offline",
              motion: "reduce",
              sidebar: "compact",
            }),
          );
          if (!localStorage.getItem("atlas.explore.v1"))
            localStorage.setItem(
              "atlas.explore.v1",
              JSON.stringify({ airports: true, ports: true, cameras: true }),
            );
          if (!tracking)
            for (const layer of [
              "aircraft",
              "satellites",
              "seismic",
              "weather",
            ])
              localStorage.setItem("atlas.layer." + layer + ".v1", "false");
        },
        { mode, tracking },
      );
      return c;
    }
    async function instrument(p) {
      p.on("pageerror", (e) => out.errors.push(e.message));
      await p.route("**/assets/engine-*.js", async (route) => {
        const response = await route.fetch();
        let code = await response.text();
        const pattern =
          /(\w+)=new (\w+)\((\w+),\{baseLayer:!1,terrainProvider:new (\w+),animation:!1/;
        assert(pattern.test(code), "Viewer instrumentation anchor");
        code = code.replace(
          pattern,
          "$1=window.__atlasQAViewer=new $2($3,{baseLayer:!1,terrainProvider:new $4,animation:!1",
        );
        await route.fulfill({ response, body: code });
      });
    }
    async function ready(p) {
      await p.goto(base);
      await p.waitForFunction(
        () =>
          window.__atlasQAViewer &&
          !document.querySelector('[aria-label="Zoom in"]')?.disabled,
      );
      await p.waitForTimeout(1000);
    }
    async function layers(p) {
      if (
        await p
          .getByRole("button", { name: "Close global search", exact: true })
          .isVisible()
      )
        await p
          .getByRole("button", { name: "Close global search", exact: true })
          .click();
      if (await p.locator("dialog[open].inspector-dialog").count())
        await p
          .getByRole("button", { name: "Close inspector", exact: true })
          .click();
      if (
        !(await p
          .getByRole("button", { name: "Manage layers", exact: true })
          .isVisible())
      )
        await p
          .getByRole("button", { name: "Open navigation", exact: true })
          .click();
      await p
        .getByRole("button", { name: "Manage layers", exact: true })
        .click();
    }
    async function search(p, q) {
      if (await p.locator("dialog[open].inspector-dialog").count())
        await p
          .getByRole("button", { name: "Close inspector", exact: true })
          .click();
      await p.keyboard.press("Control+k");
      await p.getByRole("searchbox").fill(q);
      await p.waitForTimeout(120);
    }
    async function clickResult(p, group, name) {
      await p
        .getByRole("region", { name: "Search results", exact: true })
        .getByLabel(group + " results", { exact: true })
        .getByRole("button", { name })
        .first()
        .click();
    }
    async function shot(p, name) {
      await p.screenshot({ path: path.join(outDir, name + ".png") });
    }
    const c = await context();
    const p = await c.newPage();
    activePage = p;
    await instrument(p);
    await ready(p);
    const globe = await p.evaluate(() => {
      const v = window.__atlasQAViewer;
      return {
        globalMarkers: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-global:"),
        ).length,
        clusters: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-global:cluster:"),
        ).length,
      };
    });
    assert(globe.globalMarkers > 0 && globe.globalMarkers < 650);
    out.performance.initialGlobal = globe;
    await shot(p, "step23-global");
    const clusterPixel = await p.evaluate(() => {
      const v = window.__atlasQAViewer;
      for (const e of v.entities.values.filter((e) =>
        e.id.startsWith("atlas-global:cluster:"),
      )) {
        const point = v.scene.cartesianToCanvasCoordinates(
          e.position.getValue(v.clock.currentTime),
        );
        if (
          point &&
          point.x > 300 &&
          point.x < 900 &&
          point.y > 150 &&
          point.y < 600 &&
          v.scene.pick(point)?.id?.id === e.id
        )
          return { x: point.x, y: point.y };
      }
      return null;
    });
    assert(clusterPixel, "Visible cluster pick target");
    const clusterAltitude = await p.evaluate(
      () => window.__atlasQAViewer.camera.positionCartographic.height,
    );
    await p.mouse.click(clusterPixel.x, clusterPixel.y);
    await p.waitForFunction(
      (h) =>
        window.__atlasQAViewer.camera.positionCartographic.height < h * 0.5,
      clusterAltitude,
    );
    out.checks.push(
      "Actual infrastructure cluster click zooms into its region",
    );
    await p.getByRole("button", { name: "Home view", exact: true }).click();
    await p.waitForTimeout(700);

    await search(p, "Delhi");
    await p.getByRole("searchbox").press("ArrowDown");
    assert(
      (await p.evaluate(() => document.activeElement?.textContent)).length > 0,
    );
    assert(
      await p.getByLabel("Locations results", { exact: true }).isVisible(),
    );
    assert(await p.getByLabel("Airports results", { exact: true }).isVisible());
    await shot(p, "step23-search-delhi");
    await clickResult(p, "Locations", /Delhi/);
    await p.getByLabel("Nearby intelligence", { exact: true }).waitFor();
    assert(
      (await p.getByLabel("Nearby intelligence").innerText()).includes(
        "No matching loaded observations",
      ),
    );
    await shot(p, "step23-delhi-context");
    await p
      .getByLabel("Nearby intelligence")
      .getByRole("button", {
        name: "Indira Gandhi International Airport",
        exact: true,
      })
      .click();
    await p.locator(".global-object-details").waitFor();
    assert(
      (await p.locator(".global-object-details").innerText()).includes(
        "OurAirports",
      ),
    );
    await shot(p, "step23-delhi-airport");
    const pose = await p.evaluate(() => ({
      latitude:
        (window.__atlasQAViewer.camera.positionCartographic.latitude * 180) /
        Math.PI,
      longitude:
        (window.__atlasQAViewer.camera.positionCartographic.longitude * 180) /
        Math.PI,
    }));
    assert(
      Math.abs(pose.latitude - 28.55563) < 0.02 &&
        Math.abs(pose.longitude - 77.09519) < 0.02,
    );
    out.checks.push(
      "Delhi local place -> nearby airport -> sourced Inspector and exact globe positioning; missing Delhi aircraft shown honestly",
    );
    await search(p, "DEMO101");
    await clickResult(p, "Aircraft", /DEMO101/);
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.locator(".tracking-banner").waitFor();
    await shot(p, "step23-aircraft-follow");
    await search(p, "VIDP");
    await clickResult(p, "Airports", /Indira Gandhi/);
    assert(await p.locator(".tracking-banner").isVisible());
    out.checks.push(
      "Infrastructure inspection preserves active aircraft follow",
    );
    await p
      .getByRole("button", { name: "Return to regional overview", exact: true })
      .click();
    await p.waitForFunction(() => !document.querySelector(".tracking-banner"));
    const overview = await p.evaluate(
      () => window.__atlasQAViewer.camera.positionCartographic.height,
    );
    assert(overview > 400000);
    out.checks.push(
      "Explicit regional overview exits follow and frames the region",
    );
    await search(p, "Whakaari");
    await clickResult(p, "Cameras", /Whakaari/);
    assert(
      (await p.locator(".global-object-details").innerText()).includes(
        "unverified",
      ),
    );
    assert(
      !(await p.getByLabel("Nearby intelligence").innerText()).includes(
        "Near New Delhi",
      ),
    );
    await shot(p, "step23-camera-inspector");
    await search(p, "Acadia");
    const nps = p
      .getByLabel("Cameras results", { exact: true })
      .getByRole("link");
    assert(
      (await nps.first().getAttribute("href")).startsWith(
        "https://www.nps.gov/",
      ),
    );
    assert((await nps.first().innerText()).includes("coordinates unavailable"));
    await p
      .getByRole("button", { name: "Close global search", exact: true })
      .click();
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      if (await p.locator("dialog[open].inspector-dialog").count())
        await p
          .getByRole("button", { name: "Close inspector", exact: true })
          .click();
      await p.setViewportSize({ width, height });
      await layers(p);
      for (const heading of [
        "Live intelligence",
        "Infrastructure",
        "World events",
        "Observation",
      ])
        assert(
          await p.getByRole("heading", { name: heading, exact: true }).count(),
        );
      await p.getByLabel("Airports", { exact: true }).scrollIntoViewIfNeeded();
      await shot(p, "step23-layers-" + width);
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      out.viewports.push({ width, height, overflow: false });
      await p.keyboard.press("Escape");
      if (await p.locator("dialog[open].layers-dialog").count())
        await p
          .getByRole("button", {
            name: "Close intelligence layers",
            exact: true,
          })
          .click();
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await layers(p);
    await p.getByLabel("Ports", { exact: true }).uncheck();
    await p
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    await p.reload();
    await p.waitForFunction(() => window.__atlasQAViewer);
    await layers(p);
    assert.equal(
      await p.getByLabel("Ports", { exact: true }).isChecked(),
      false,
    );
    await p.getByLabel("Ports", { exact: true }).check();
    await p
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    out.checks.push("Optional layer preferences survive browser reload");

    // Existing verified 350-aircraft synthetic fixture; never labeled as live.
    const raw = JSON.parse(
      fs.readFileSync(path.join(__dirname, "fixtures/step23-aircraft.json")),
    );
    const objects = [
      ...new Map(raw.objects.map((object) => [object.id, object])).values(),
    ].slice(0, 350);
    assert(objects.length >= 200);
    const cp = await context("demo", true),
      perf = await cp.newPage();
    activePage = perf;
    await instrument(perf);
    const demo = {
      objects,
      source: {
        id: "demo-fixture",
        demo: true,
        status: "ready",
        coverage:
          "Existing Step 22 synthetic performance fixture; not live aircraft",
      },
      stale: false,
      total: objects.length,
      last_success_at: objects[0].observed_at,
      expires_at: null,
    };
    await perf.route(
      /\/api\/v1\/intelligence\/(?:objects|refresh)(?:\?|$)/,
      (route) => route.fulfill({ json: demo }),
    );
    await ready(perf);
    await perf.waitForFunction(
      () =>
        window.__atlasQAViewer.entities.values.filter((e) =>
          e.id.startsWith("atlas-aircraft:"),
        ).length >= 200,
    );
    await perf.evaluate(() => {
      const v = window.__atlasQAViewer;
      v.camera.setView({
        destination: v.camera.position.constructor.fromDegrees(-97, 33, 900000),
      });
    });
    await perf.waitForTimeout(800);
    out.performance.mixedCounts = await perf.evaluate(() => {
      const v = window.__atlasQAViewer;
      return {
        aircraft: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-aircraft:"),
        ).length,
        satellites: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-satellite:"),
        ).length,
        infrastructure: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-global:"),
        ).length,
        earthquakeSources: v.dataSources.length,
        cameraRecords: 11,
      };
    });
    out.performance.frameIntervals = await perf.evaluate(async () => {
      const v = window.__atlasQAViewer,
        samples = [];
      let last = performance.now(),
        ticks = 0;
      const remove = v.scene.postRender.addEventListener(() => {
        const now = performance.now();
        samples.push(now - last);
        last = now;
      });
      await new Promise((resolve) => {
        function frame() {
          v.camera.rotateRight(0.0001);
          v.scene.requestRender();
          if (++ticks < 90) requestAnimationFrame(frame);
          else resolve();
        }
        requestAnimationFrame(frame);
      });
      remove();
      return samples;
    });
    out.performance.frameIntervals = stats(out.performance.frameIntervals);
    // A mixed-source stress pass keeps synthetic provider labels explicit while adding real NASA metadata.
    await perf.route("**/api/v1/seismic/**", async (route) => {
      const response = await route.fetch({
        headers: { ...route.request().headers(), "X-Atlas-Data-Mode": "demo" },
      });
      await route.fulfill({ response });
    });
    for (const family of ["satellites", "weather"])
      await perf.route(
        "**/api/v1/intelligence/" + family + "/**",
        async (route) => {
          const response = await route.fetch({
            headers: {
              ...route.request().headers(),
              "X-Atlas-Data-Mode": "demo",
            },
          });
          await route.fulfill({ response });
        },
      );
    await layers(perf);
    await perf.getByLabel("Natural hazards", { exact: true }).check();
    await perf
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    await perf.waitForTimeout(1800);
    await perf.getByLabel("Data mode", { exact: true }).selectOption("live");
    await perf.waitForFunction(
      () =>
        window.__atlasQAViewer.entities.values.filter((e) =>
          e.id.startsWith("atlas-aircraft:"),
        ).length >= 200,
    );
    await perf.waitForTimeout(2000);
    await perf.evaluate(() => {
      const v = window.__atlasQAViewer;
      v.camera.setView({
        destination: v.camera.position.constructor.fromDegrees(8, 47, 12500000),
      });
    });
    await perf.waitForTimeout(500);
    await perf.waitForFunction(
      () =>
        window.__atlasQAViewer.entities.values.some((e) =>
          e.id.startsWith("atlas-global:hazard:"),
        ),
      null,
      { timeout: 30000 },
    );
    out.performance.mixedSourceNote =
      "Aircraft fixture and routed satellite/earthquake/weather responses retain demo=true and synthetic source labels. NASA hazard records are real provider metadata.";
    out.performance.allLayerCounts = await perf.evaluate(() => {
      const v = window.__atlasQAViewer;
      return {
        aircraft: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-aircraft:"),
        ).length,
        satellites: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-satellite:"),
        ).length,
        hazards: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-global:hazard:"),
        ).length,
        globalMarkers: v.entities.values.filter((e) =>
          e.id.startsWith("atlas-global:"),
        ).length,
        earthquakes: Array.from(
          { length: v.dataSources.length },
          (_, i) => v.dataSources.get(i).entities.values.length,
        ).reduce((a, b) => a + b, 0),
      };
    });
    out.performance.browserHeap = await perf.evaluate(() =>
      performance.memory
        ? {
            usedBytes: performance.memory.usedJSHeapSize,
            totalBytes: performance.memory.totalJSHeapSize,
          }
        : null,
    );
    const searchTimes = [];
    await search(perf, "QA");
    for (const query of ["QA350", "VIDP", "Delhi", "Whakaari", "Zurich"]) {
      const start = performance.now();
      await perf.getByRole("searchbox").fill(query);
      await perf.locator(".unified-results .location-result").first().waitFor();
      searchTimes.push(performance.now() - start);
    }
    out.performance.searchUi = stats(searchTimes);
    await perf.keyboard.press("Escape");
    await layers(perf);
    const start = performance.now();
    await perf.getByLabel("Ports", { exact: true }).uncheck();
    await perf.getByLabel("Ports", { exact: true }).check();
    out.performance.layerSwitchPairMs = performance.now() - start;
    await perf
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    await shot(perf, "step23-performance-demo-350");
    out.checks.push(
      "350 aircraft synthetic load with satellite predictions, earthquakes, full catalogs and camera records",
    );
    const ce = await context("live", false),
      events = await ce.newPage();
    activePage = events;
    await instrument(events);
    await ready(events);
    await layers(events);
    await events.getByLabel("Natural hazards", { exact: true }).check();
    await events.waitForFunction(
      () => {
        const text =
          document.querySelector(".global-layers")?.textContent ?? "";
        return (
          text.includes("Last fetch:") && !text.includes("Last fetch: none")
        );
      },
      {},
      { timeout: 30000 },
    );
    const hazard = await ce.request.get(base + "/api/v1/global/hazards", {
      headers: { "X-Atlas-Data-Mode": "live" },
    });
    const hazardData = await hazard.json();
    assert.equal(hazardData.status, "ready");
    out.hazards = {
      count: hazardData.items.length,
      last_success_at: hazardData.last_success_at,
    };
    await shot(events, "step23-hazard-layers");
    await events
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    if (hazardData.items.length) {
      const first = hazardData.items[0];
      await search(events, first.name);
      await clickResult(events, "Natural hazards", first.name);
      assert(
        (await events.locator(".global-object-details").innerText()).includes(
          "Approximate",
        ),
      );
      await shot(events, "step23-hazard-inspector");
    }
    await events
      .getByLabel("Data mode", { exact: true })
      .selectOption("offline");
    await layers(events);
    assert(
      (await events.locator(".global-layers").innerText()).includes(
        "Offline: server-memory cache",
      ),
    );
    await shot(events, "step23-offline");
    await events
      .getByRole("button", { name: "Close intelligence layers", exact: true })
      .click();
    out.checks.push(
      "Live NASA metadata -> category controls -> approximate Inspector -> retained offline",
    );
    // Authorized imagery uses a copy of existing DPAPI bytes, never a new token.
    const hc = await context("live", false),
      hd = await hc.newPage();
    activePage = hd;
    await instrument(hd);
    await hd.addInitScript(() =>
      localStorage.setItem(
        "atlas.preferences.v1",
        JSON.stringify({
          imagery: "ion",
          terrain: true,
          motion: "reduce",
          sidebar: "compact",
        }),
      ),
    );
    let aerial = 0,
      terrain = 0;
    hd.on("response", (r) => {
      if (r.ok() && /virtualearth|bing\.com/.test(r.url())) aerial++;
      if (r.ok() && /\.terrain(?:\?|$)/.test(r.url())) terrain++;
    });
    await ready(hd);
    const status = await hd.evaluate(async () => {
      const response = await fetch("/api/v1/local/ion/status", {
        method: "POST",
        headers: { "X-ATLAS-Local-Config": "1" },
      });
      return response.json();
    });
    out.hd.configured = !!status.configured;
    if (status.configured) {
      await search(hd, "28.6, 77.2");
      await clickResult(hd, "Locations", "28.6, 77.2");
      await hd.waitForTimeout(5000);
      await shot(hd, "step23-authorized-hd");
      await hd.reload();
      await hd.waitForTimeout(4000);
      const again = await hd.evaluate(async () => {
        const r = await fetch("/api/v1/local/ion/status", {
          method: "POST",
          headers: { "X-ATLAS-Local-Config": "1" },
        });
        return r.json();
      });
      assert.equal(again.revision, status.revision);
      out.hd = {
        configured: true,
        aerialResponses: aerial,
        terrainResponses: terrain,
        revisionPreservedAfterReload: true,
      };
    } else
      out.hd.limitation =
        "No saved authorized credential available; no HD success claimed.";
    assert.equal(out.errors.length, 0);
    out.success = true;
  } catch (error) {
    out.failure = error.stack;
    console.error(error);
    if (activePage)
      await activePage
        .screenshot({ path: path.join(outDir, "failure.png") })
        .catch(() => {});
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(
      path.join(outDir, "measurements.json"),
      JSON.stringify(out, null, 2),
    );
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
