const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const out = {
    errors: [],
    consoleErrors: [],
    regions: [],
    aircraftRequests: [],
    checks: [],
    started: new Date().toISOString(),
  };
  let p;
  if (process.env.ATLAS_QA_RESUME && fs.existsSync(".tools/step21-live.json")) {
    const old = JSON.parse(fs.readFileSync(".tools/step21-live.json"));
    out.regions = old.regions || [];
  }
  const save = () =>
    fs.writeFileSync(".tools/step21-live.json", JSON.stringify(out, null, 2));
  try {
    const c = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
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
    p = await c.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => out.errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") out.consoleErrors.push(m.text());
    });
    p.on("request", (r) => {
      if (new URL(r.url()).pathname === "/api/v1/intelligence/refresh")
        out.aircraftRequests.push({
          at: new Date().toISOString(),
          headers: {
            lat: r.headers()["x-atlas-latitude"],
            lon: r.headers()["x-atlas-longitude"],
          },
        });
    });
    await p.route("**/src/features/globe/engine.ts*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replace(
          "const follow = createFollow(",
          "window.__atlasQA={viewer:active,aircraft,fromDegrees:Cartesian3.fromDegrees,cartographic:Cartographic.fromCartesian,degrees:CesiumMath.toDegrees}; const follow = createFollow(",
        ),
      });
    });
    let initial = true;
    await p.route("**/api/v1/intelligence/refresh", async (route) => {
      if (!initial) return route.continue();
      initial = false;
      const response = await route.fetch({
        method: "GET",
        url: "http://127.0.0.1:5173/api/v1/intelligence/objects?limit=1000",
      });
      await route.fulfill({ response });
    });
    out.startup =
      "Reuse actual retained Home snapshot via GET; startup outbound fetch already verified in earlier run.";
    await p.goto("http://127.0.0.1:5173");
    await p.waitForFunction(
      () =>
        window.__atlasQA &&
        !document.querySelector('button[aria-label="Zoom in"]').disabled,
    );
    await p.waitForTimeout(14000);
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    const snapshot = async (lat, lon) =>
      await p.evaluate(
        async ({ lat, lon }) =>
          await (
            await fetch("/api/v1/intelligence/objects?limit=1000", {
              headers: {
                "X-Atlas-Data-Mode": "live",
                "X-Atlas-Latitude": String(lat),
                "X-Atlas-Longitude": String(lon),
              },
            })
          ).json(),
        { lat, lon },
      );
    for (const [name, lat, lon] of [
      ["london", 51, 0],
      ["delhi", 29, 77],
      ["dallas", 33, -97],
    ]) {
      if (out.regions.some((r) => r.name === name)) continue;
      const ensureLayers = async () => {
        if (
          (await p
            .getByRole("button", { name: "Refresh Region", exact: true })
            .count()) === 0
        )
          await p
            .getByRole("button", { name: "Manage layers", exact: true })
            .click();
      };
      const before = out.aircraftRequests.length;
      await p.evaluate(
        ({ lat, lon }) => {
          const q = window.__atlasQA;
          q.viewer.camera.setView({
            destination: q.fromDegrees(lon, lat, 850000),
            orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
          });
          q.viewer.scene.requestRender();
        },
        { lat, lon },
      );
      await p.waitForTimeout(2500);
      assert(
        out.aircraftRequests.length === before,
        "Navigation must not fetch aircraft",
      );
      await ensureLayers();
      await p
        .getByRole("button", { name: "Refresh Region", exact: true })
        .click();
      await p.waitForFunction(() => {
        const b = document.querySelector('[aria-label="Refresh Region"]');
        return b && !b.disabled;
      });
      await p.waitForTimeout(200);
      let s = await snapshot(lat, lon);
      if (!s.last_success_at) {
        assert(
          (await p.evaluate(
            () =>
              [...window.__atlasQA.viewer.entities.values].filter((e) =>
                e.id.startsWith("atlas-aircraft:"),
              ).length,
          )) === 0,
          "Old region removed during cooldown",
        );
        const delay = s.aircraft_region.retry_after_seconds;
        assert(delay <= 181, "Unexpected provider cooldown " + delay);
        console.log(name + " waiting " + delay + "s for documented interval");
        save();
        await p.waitForTimeout((delay + 2) * 1000);
        await ensureLayers();
        await p
          .getByRole("button", { name: "Refresh Region", exact: true })
          .click();
      }
      await p.waitForFunction(
        () => !document.querySelector('[aria-label="Refresh Region"]').disabled,
      );
      await p.waitForTimeout(1200);
      s = await snapshot(lat, lon);
      assert(
        s.source.status === "ready",
        "Real regional provider unavailable: " + JSON.stringify(s.source),
      );
      const positions = await p.evaluate((objects) => {
        const q = window.__atlasQA;
        return objects.map((o) => {
          const e = q.viewer.entities.getById(
            "atlas-aircraft:" + o.source + "/" + o.id,
          );
          const v = e?.position?.getValue(q.viewer.clock.currentTime);
          if (!v) return { id: o.id, missing: true };
          const g = q.cartographic(v);
          return {
            id: o.id,
            latitude: q.degrees(g.latitude),
            longitude: q.degrees(g.longitude),
            altitude: g.height,
          };
        });
      }, s.objects);
      let maxError = 0;
      for (let i = 0; i < s.objects.length; i++) {
        const a = s.objects[i],
          b = positions[i];
        assert(!b.missing, "Missing entity");
        maxError = Math.max(
          maxError,
          Math.abs(a.latitude - b.latitude),
          Math.abs(a.longitude - b.longitude),
        );
        assert(
          Math.abs(Math.max(0, a.altitude ?? 0) - b.altitude) < 0.01,
          "Altitude differs",
        );
      }
      assert(maxError < 1e-6, "Rendered coordinates differ");
      const files = fs
        .readdirSync(".tools/step21-real")
        .filter((f) => f.endsWith(".json"));
      const raw = files
        .map((f) => JSON.parse(fs.readFileSync(".tools/step21-real/" + f)))
        .filter((r) =>
          r.url.includes(
            "/lat/" + lat.toFixed(2) + "/lon/" + lon.toFixed(2) + "/",
          ),
        )
        .at(-1);
      assert(raw && raw.status === 200, "Missing real provider response");
      for (const o of s.objects) {
        const r = raw.payload.ac.find(
          (r) =>
            r.hex.toLowerCase() === o.id &&
            r.lat === o.latitude &&
            r.lon === o.longitude,
        );
        assert(r, "Normalized position absent from raw data");
        const alt =
          typeof r.alt_geom === "number"
            ? r.alt_geom
            : typeof r.alt_baro === "number"
              ? r.alt_baro
              : null;
        assert(
          alt === null
            ? o.altitude === null
            : Math.abs(o.altitude - alt * 0.3048) < 0.001,
          "Provider altitude units",
        );
      }
      const region = {
        name,
        lat,
        lon,
        radiusNm: 180,
        bounds: s.aircraft_region,
        source: s.source,
        lastSuccess: s.last_success_at,
        observations: s.total,
        rawCount: raw.payload.ac.length,
        distinctPositions: new Set(
          s.objects.map((o) => o.latitude + "/" + o.longitude),
        ).size,
        maxCoordinateErrorDegrees: maxError,
        rendered: positions.length,
      };
      out.regions.push(region);
      console.log(JSON.stringify(region));
      save();
      await p.screenshot({ path: "docs/screenshots/step21-" + name + ".png" });
      if (name === "dallas" && s.objects.length) {
        const object =
          s.objects
            .filter((o) => o.altitude > 3000 && o.speed > 100)
            .sort(
              (a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at),
            )[0] || s.objects[0];
        await p
          .getByRole("button", { name: "Manage layers", exact: true })
          .click();
        await p.keyboard.press("Control+k");
        await p
          .getByLabel("Search scope", { exact: true })
          .selectOption("intelligence");
        await p.getByRole("searchbox").fill(object.aircraft.icao24);
        await p.locator(".search-panel form").press("Enter");
        await p.locator(".location-result").first().click();
        await p.getByRole("button", { name: "Follow", exact: true }).click();
        await p.waitForTimeout(2000);
        const requestCount = out.aircraftRequests.length;
        await p.waitForTimeout(10000);
        assert(
          out.aircraftRequests.length === requestCount,
          "Follow must not trigger regional requests",
        );
        out.follow = {
          identity: object.id,
          startedAt: object.observed_at,
          source: object.source,
          region: { lat, lon },
          noCameraRequests: true,
        };
        await p.screenshot({ path: "docs/screenshots/step21-follow.png" });
        // Polling remains on the committed region; wait for one real update, without
        // shortening the interval or changing provider quota state.
        console.log("Waiting for one normal four-minute follow refresh");
        save();
        await p.waitForTimeout(301000);
        const updated = await snapshot(lat, lon);
        const next = updated.objects.find(
          (o) => o.id === object.id && o.source === object.source,
        );
        out.follow.updatedAt = next?.observed_at ?? null;
        out.follow.status = await p.locator("body").innerText();
        const trail = await p.evaluate(
          async (o) =>
            await (
              await fetch(
                "/api/v1/intelligence/aircraft/" +
                  o.source +
                  "/" +
                  o.id +
                  "/trail",
                { headers: { "X-Atlas-Data-Mode": "live" } },
              )
            ).json(),
          object,
        );
        out.follow.trailPoints = trail.points.length;
        out.follow.preserved =
          !!next &&
          (await p
            .getByRole("button", { name: "Exit Follow", exact: true })
            .count()) > 0;
        out.follow.status = out.follow.preserved
          ? "following"
          : "stopped or target unavailable";
        out.follow.requestRegions = out.aircraftRequests
          .slice(requestCount)
          .map((r) => r.headers);
        assert(
          out.follow.requestRegions.every(
            (r) => Number(r.lat) === lat && Number(r.lon) === lon,
          ),
          "Follow polling stays pinned",
        );
        if (out.follow.preserved)
          assert(trail.points.length >= 2, "Real history must grow");
        save();
      }
    }
    assert(out.errors.length === 0, "Page errors");
    out.success = true;
  } catch (e) {
    out.failure = e.stack;
    if (p)
      await p
        .screenshot({ path: ".tools/step21-live-failure.png" })
        .catch(() => {});
    console.error(e);
    process.exitCode = 1;
  } finally {
    save();
    await browser.close();
    console.log("Saved .tools/step21-live.json");
  }
})();
