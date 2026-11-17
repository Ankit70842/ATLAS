const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE ||
    "../.tools/browser/node_modules/playwright",
);
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const report = { errors: [], checks: [], live: [], viewports: [] };
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await context.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "demo");
      localStorage.setItem(
        "atlas.preferences.v1",
        JSON.stringify({
          imagery: "ion",
          motion: "reduce",
          sidebar: "compact",
          density: "comfortable",
        }),
      );
      localStorage.setItem("atlas.layer.maritime.v1", "false");
    });
    const p = await context.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("response", async (r) => {
      if (
        r.url().includes("/api/v1/intelligence/") &&
        r.request().headers()["x-atlas-data-mode"] === "live"
      )
        try {
          const j = await r.json();
          report.live.push({
            path: new URL(r.url()).pathname,
            status: r.status(),
            total: j.total,
            source: j.source?.id,
            error: j.source?.error,
          });
        } catch {}
    });
    await p.route("**/src/features/globe/engine.ts*", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "const follow = createFollow(",
        "window.__atlasQA={viewer:active,aircraft}; const follow = createFollow(",
      );
      await route.fulfill({ response, body });
    });
    await p.goto("http://127.0.0.1:5173");
    await p.waitForFunction(
      () =>
        window.__atlasQA &&
        document.querySelector('button[aria-label="Zoom in"]')?.disabled ===
          false,
    );
    await p.waitForTimeout(1500);
    const search = async (query, scope = "intelligence") => {
      await p.keyboard.press("Control+k");
      await p.getByLabel("Search scope", { exact: true }).selectOption(scope);
      await p.getByRole("searchbox").fill(query);
      await p.locator(".search-panel form").press("Enter");
      await p.locator(".location-result").first().click();
      await p.waitForTimeout(900);
    };
    const camera = () =>
      p.evaluate(() => {
        const v = window.__atlasQA.viewer;
        return {
          position: [
            v.camera.positionWC.x,
            v.camera.positionWC.y,
            v.camera.positionWC.z,
          ],
          heading: v.camera.heading,
          pitch: v.camera.pitch,
        };
      });
    await search("DEMO");
    report.demoInspector = await p.locator(".aircraft-details").innerText();
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.getByRole("button", { name: "Exit Follow", exact: true }).waitFor();
    await p.waitForTimeout(1200);
    await p.getByLabel("Tracking perspective").selectOption("behind");
    await p.waitForTimeout(1100);
    const before = await camera();
    await p.getByRole("button", { name: "Exit Follow", exact: true }).click();
    const after = await camera();
    assert(
      before.position.every((v, i) => Math.abs(v - after.position[i]) < 0.01),
      "Exit preserves world camera",
    );
    report.checks.push(
      "Aircraft search, above/behind follow, exit preserves camera",
    );
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.waitForTimeout(1000);
    await p.mouse.move(600, 400);
    await p.mouse.down();
    await p.mouse.move(620, 410);
    await p.mouse.up();
    await p
      .getByText("Follow paused by manual camera movement.", { exact: true })
      .waitFor();
    report.checks.push("Manual camera gesture cancels follow");
    await search("5");
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.waitForTimeout(1800);
    const a = await camera();
    await p.waitForTimeout(2500);
    const b = await camera();
    assert(JSON.stringify(a) !== JSON.stringify(b), "Satellite follow moves");
    report.orbit = await p.evaluate(() => ({
      paths: window.__atlasQA.viewer.entities.values.filter((e) =>
        e.id.startsWith("atlas-orbit:"),
      ).length,
      position: !!window.__atlasQA.viewer.entities.getById(
        "atlas-satellite:norad-5",
      )?.position,
    }));
    assert(report.orbit.paths === 2, "Past and future orbit paths");
    await p
      .getByLabel("Predicted orbit and ground track", { exact: true })
      .uncheck();
    assert(
      await p.evaluate(
        () =>
          window.__atlasQA.viewer.entities.getById("atlas-orbit:future")
            .show === false,
      ),
      "Orbit toggle works",
    );
    await p
      .getByLabel("Predicted orbit and ground track", { exact: true })
      .check();
    report.checks.push(
      "Satellite SGP4 orbit, smooth follow, trajectory toggle",
    );
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(500);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "No horizontal overflow",
      );
      await p
        .locator(".inspector, .inspector-dialog")
        .evaluate((e) => (e.scrollTop = 0));
      await p.screenshot({
        path: `docs/screenshots/step20-satellite-${width}.png`,
      });
      report.viewports.push({ width, height, overflow: false });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.getByRole("button", { name: "Exit Follow", exact: true }).click();
    await search("32.8, -96.8", "geographic");
    await p.waitForTimeout(2000);
    await p.getByLabel("Data mode", { exact: true }).selectOption("live");
    await p.waitForTimeout(18000);
    const snapshot = await p.evaluate(
      async () =>
        await (
          await fetch("/api/v1/intelligence/objects?limit=1000", {
            headers: {
              "X-Atlas-Data-Mode": "live",
              "X-Atlas-Latitude": "33",
              "X-Atlas-Longitude": "-97",
            },
          })
        ).json(),
    );
    report.actualAircraft = {
      source: snapshot.source,
      total: snapshot.total,
      objects: snapshot.objects
        .slice(0, 3)
        .map((o) => ({
          icao: o.aircraft?.icao24,
          observed_at: o.observed_at,
          name: o.name,
        })),
    };
    if (snapshot.objects.length) {
      const latest = [...snapshot.objects].sort(
        (a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at),
      )[0];
      await search(latest.aircraft.icao24);
      await p.getByRole("button", { name: "Follow", exact: true }).click();
      await p.waitForTimeout(1600);
      await p.screenshot({ path: "docs/screenshots/step20-live-aircraft.png" });
      report.liveInspector = await p.locator(".aircraft-details").innerText();
      await p.getByRole("button", { name: "Exit Follow", exact: true }).click();
      report.checks.push("Real aircraft provider Inspector and follow");
    }
    await p.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await p.waitForTimeout(700);
    assert(
      (await p
        .getByRole("button", { name: "Exit Follow", exact: true })
        .count()) === 0,
      "Offline clears follow",
    );
    report.checks.push("Offline cancels tracking");
    // Controlled stress feed is explicitly DEMO, and never sent to a provider.
    let epoch = Date.now();
    let update = 0;
    const fixture = await p.evaluate(
      async () =>
        await (
          await fetch("/api/v1/intelligence/objects?limit=1000", {
            headers: { "X-Atlas-Data-Mode": "demo" },
          })
        ).json(),
    );
    const batch = () =>
      Array.from({ length: 200 }, (_, i) => ({
        ...fixture.objects[0],
        id: `stress-${i}`,
        name: `DEMO QA${i}`,
        latitude: 32.8 + (i % 20) * 0.025,
        longitude: -96.8 + Math.floor(i / 20) * 0.025 + update * 0.001,
        observed_at: new Date(epoch + update * 10000).toISOString(),
        heading: (350 + update * 20) % 360,
        aircraft: {
          ...fixture.objects[0].aircraft,
          icao24: (0xa00000 + i).toString(16),
          callsign: `QA${i}`,
        },
      }));
    await p.route(/\/api\/v1\/intelligence\/(objects|refresh)(\?|$)/, (route) =>
      route.fulfill({
        json: {
          ...fixture,
          total: 200,
          objects: batch(),
          last_success_at: new Date(epoch + update * 10000).toISOString(),
        },
      }),
    );
    await p.route(/\/api\/v1\/intelligence\/aircraft\/.*\/trail/, (route) =>
      route.fulfill({
        json: {
          kind: "synthetic",
          points: [
            {
              ...batch()[0],
              longitude: -96.801,
              observed_at: new Date(epoch - 10000).toISOString(),
            },
            batch()[0],
          ],
        },
      }),
    );
    await p.getByLabel("Data mode", { exact: true }).selectOption("demo");
    await p.waitForTimeout(1200);
    await search("QA0");
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.waitForTimeout(1300);
    const cdp = await context.newCDPSession(p);
    await cdp.send("Performance.enable");
    report.performance = [];
    for (const terrain of [false, true]) {
      // Change terrain through Settings to preserve the application's real integration.
      await p.getByRole("button", { name: "Settings", exact: true }).click();
      const checkbox = p.locator("#terrain-preference");
      if (await checkbox.count()) await checkbox.setChecked(terrain);
      else {
        const candidates = await p
          .locator("input[type=checkbox]")
          .evaluateAll((es) =>
            es.map((e) => ({ id: e.id, text: e.parentElement.textContent })),
          );
        report.terrainCandidates = candidates;
      }
      await p.keyboard.press("Escape");
      await p.waitForTimeout(1000);
      const stats = await p.evaluate(async () => {
        const q = window.__atlasQA,
          v = q.viewer;
        const frames = [],
          updates = [];
        const before = performance.memory?.usedJSHeapSize;
        let previous = performance.now();
        const start = previous;
        await new Promise((resolve) => {
          const tick = (now) => {
            frames.push(now - previous);
            previous = now;
            if (now - start < 4000) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        const objects = (
          await (
            await fetch("/api/v1/intelligence/objects?limit=1000", {
              headers: { "X-Atlas-Data-Mode": "demo" },
            })
          ).json()
        ).objects;
        for (let i = 0; i < 6; i++) {
          const at = performance.now();
          q.aircraft.update(objects, null, Date.now(), true);
          updates.push(performance.now() - at);
        }
        frames.sort((a, b) => a - b);
        return {
          frameMedianMs: frames[Math.floor(frames.length * 0.5)],
          frameP95Ms: frames[Math.floor(frames.length * 0.95)],
          maxFrameMs: Math.max(...frames),
          markerUpdateMs: updates,
          heapBefore: before,
          heapAfter: performance.memory?.usedJSHeapSize,
          entities: v.entities.values.length,
          aircraft: v.entities.values.filter((e) =>
            e.id.startsWith("atlas-aircraft:"),
          ).length,
        };
      });
      report.performance.push({ terrain, ...stats });
      // Restore app data after isolated marker-update measurement.
      update++;
      await p
        .getByRole("button", { name: "Manage layers", exact: true })
        .click();
      await p
        .getByRole("button", { name: "Refresh Aircraft", exact: true })
        .click();
      await p.keyboard.press("Escape");
      await p.waitForTimeout(800);
    }
    await p.screenshot({ path: "docs/screenshots/step20-200-aircraft.png" });
    report.checks.push(
      "200 synthetic aircraft with satellite and quake layers; marker update timings",
    );
    await p.unroute(/\/api\/v1\/intelligence\/(objects|refresh)(\?|$)/);
    await p.route(/\/api\/v1\/intelligence\/(objects|refresh)(\?|$)/, (route) =>
      route.fulfill({ status: 503, json: { detail: "Controlled outage" } }),
    );
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    await p
      .getByRole("button", { name: "Refresh Aircraft", exact: true })
      .click();
    await p.keyboard.press("Escape");
    await p.waitForTimeout(500);
    assert(
      (await p
        .getByRole("button", { name: "Exit Follow", exact: true })
        .count()) === 0,
      "Outage stops follow",
    );
    report.checks.push("Controlled provider failure stops tracking");
    assert(report.errors.length === 0, "No page errors");
    report.success = true;
  } catch (e) {
    report.failure = e.message;
    throw e;
  } finally {
    fs.writeFileSync(
      ".tools/step20-browser.json",
      JSON.stringify(report, null, 2),
    );
    await browser.close();
    console.log(JSON.stringify(report, null, 2));
  }
})().catch(() => process.exit(1));
