const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const out = { errors: [], bingRequests: 0, performance: [] };
  try {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await c.addInitScript(() => {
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
    const p = await c.newPage();
    p.on("pageerror", (e) => out.errors.push(e.message));
    p.on("request", (r) => {
      const u = new URL(r.url());
      if (
        u.hostname.endsWith("virtualearth.net") ||
        u.pathname === "/api/v1/local/ion/endpoint/2"
      )
        out.bingRequests++;
    });
    await p.route("**/src/features/globe/engine.ts*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replace(
          "const follow = createFollow(",
          "window.__atlasQA={viewer:active,aircraft}; const follow = createFollow(",
        ),
      });
    });
    await p.goto("http://127.0.0.1:5173");
    await p.waitForFunction(
      () =>
        window.__atlasQA &&
        !document.querySelector('button[aria-label="Zoom in"]').disabled,
    );
    await p.keyboard.press("Control+k");
    await p.getByRole("searchbox").fill("32.8, -96.8");
    await p.locator(".search-panel form").press("Enter");
    await p.locator(".location-result").first().click();
    await p.waitForTimeout(2500);
    await p.getByLabel("Data mode", { exact: true }).selectOption("live");
    await p.waitForTimeout(16000);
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
    out.aircraft = snapshot.total;
    out.source = snapshot.source;
    const preferred = snapshot.objects.filter(
      (o) =>
        o.altitude > 3000 &&
        o.speed > 100 &&
        Math.abs(o.latitude - 33) < 1 &&
        Math.abs(o.longitude + 97) < 1,
    );
    if (preferred.length) snapshot.objects = preferred;
    const object = snapshot.objects.sort(
      (a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at),
    )[0];
    if (!object) throw Error("No real aircraft available");
    out.identity = {
      icao: object.aircraft.icao24,
      name: object.name,
      at: object.observed_at,
    };
    await p.keyboard.press("Control+k");
    await p
      .getByLabel("Search scope", { exact: true })
      .selectOption("intelligence");
    await p.getByRole("searchbox").fill(object.aircraft.icao24);
    await p.locator(".search-panel form").press("Enter");
    await p.locator(".location-result").first().click();
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.waitForTimeout(1200);
    if (!process.env.ATLAS_QA_SATELLITE_ONLY && !process.env.ATLAS_QA_WATCH)
      for (const terrain of [false, true]) {
        await p.getByRole("button", { name: "Settings", exact: true }).click();
        await p.locator("#terrain-preference").setChecked(terrain);
        await p.keyboard.press("Escape");
        await p.waitForTimeout(2200);
        const stats = await p.evaluate(async (key) => {
          const v = window.__atlasQA.viewer,
            frame = [],
            render = [],
            long = [],
            centerError = [];
          let prev = performance.now(),
            lastRender = prev;
          const observer = new PerformanceObserver((list) =>
            long.push(...list.getEntries().map((e) => e.duration)),
          );
          observer.observe({ type: "longtask" });
          const remove = v.scene.postRender.addEventListener(() => {
            const now = performance.now();
            render.push(now - lastRender);
            lastRender = now;
            const e = v.entities.getById("atlas-aircraft:" + key);
            const position = e?.position?.getValue(v.clock.currentTime);
            const pixel =
              position && v.scene.cartesianToCanvasCoordinates(position);
            if (pixel)
              centerError.push(
                Math.hypot(
                  pixel.x - v.scene.canvas.clientWidth / 2,
                  pixel.y - v.scene.canvas.clientHeight / 2,
                ),
              );
          });
          const heapBefore = performance.memory?.usedJSHeapSize;
          const start = performance.now();
          await new Promise((resolve) => {
            const tick = (now) => {
              frame.push(now - prev);
              prev = now;
              if (now - start < 5000) requestAnimationFrame(tick);
              else resolve();
            };
            requestAnimationFrame(tick);
          });
          remove();
          observer.disconnect();
          const updates = [];
          const objects = (
            await (
              await fetch("/api/v1/intelligence/objects?limit=1000", {
                headers: { "X-Atlas-Data-Mode": "live" },
              })
            ).json()
          ).objects;
          for (let i = 0; i < 6; i++) {
            const at = performance.now();
            window.__atlasQA.aircraft.update(objects, key, Date.now(), true);
            updates.push(performance.now() - at);
          }
          const summary = (values) => {
            values.sort((a, b) => a - b);
            return {
              samples: values.length,
              medianMs: values[Math.floor(values.length * 0.5)],
              p95Ms: values[Math.floor(values.length * 0.95)],
              maximumMs: Math.max(...values),
            };
          };
          return {
            raf: summary(frame),
            render: summary(render),
            markerUpdateMs: updates,
            longTasks: long,
            heapBefore,
            heapAfter: performance.memory?.usedJSHeapSize,
            aircraft: v.entities.values.filter((e) =>
              e.id.startsWith("atlas-aircraft:"),
            ).length,
            satellites: v.entities.values.filter((e) =>
              e.id.startsWith("atlas-satellite:"),
            ).length,
            quakes: v.dataSources
              .getByName("ATLAS earthquakes")
              .reduce((n, source) => n + source.entities.values.length, 0),
            maximumCenterErrorPixels: Math.max(...centerError),
            terrainProvider: v.terrainProvider.constructor.name,
          };
        }, `${object.source}/${object.id}`);
        out.performance.push({ terrain, ...stats });
      }
    if (process.env.ATLAS_QA_WATCH) {
      out.watchStart = {
        at: Date.now(),
        observed: object.observed_at,
        camera: await p.evaluate(() => {
          const c = window.__atlasQA.viewer.camera.positionWC;
          return [c.x, c.y, c.z];
        }),
      };
      console.log(
        "Following a real aircraft; awaiting the normal provider refresh.",
      );
      let update;
      await p.waitForResponse(
        async (response) => {
          if (!response.url().includes("/api/v1/intelligence/refresh"))
            return false;
          try {
            const next = await response.json();
            const record = next.objects?.find(
              (o) => o.source === object.source && o.id === object.id,
            );
            if (
              record &&
              Date.parse(record.observed_at) > Date.parse(object.observed_at)
            ) {
              update = record;
              return true;
            }
          } catch {}
          return false;
        },
        { timeout: 210000 },
      );
      await p.waitForTimeout(1200);
      out.watchEnd = {
        at: Date.now(),
        observed: update.observed_at,
        camera: await p.evaluate(() => {
          const c = window.__atlasQA.viewer.camera.positionWC;
          return [c.x, c.y, c.z];
        }),
        inspector: await p.locator(".aircraft-details").innerText(),
        followActive:
          (await p
            .getByRole("button", { name: "Exit Follow", exact: true })
            .count()) === 1,
      };
      if (!out.watchEnd.followActive)
        throw Error("Follow lost across provider refresh");
      out.cameraTravelMetres = Math.hypot(
        ...out.watchEnd.camera.map((v, i) => v - out.watchStart.camera[i]),
      );
      if (out.cameraTravelMetres < 100)
        throw Error("Camera failed to move with the new observation");
      await p.locator(".inspector").evaluate((e) => (e.scrollTop = 0));
      await p.screenshot({
        path: "docs/screenshots/step20-real-follow-refresh.png",
      });
    }
    if (!process.env.ATLAS_QA_SATELLITE_ONLY && !process.env.ATLAS_QA_WATCH)
      await p.screenshot({ path: "docs/screenshots/step20-live-terrain.png" });
    if (process.env.ATLAS_QA_SATELLITE_ONLY) {
      await p.getByRole("button", { name: "Exit Follow", exact: true }).click();
      await p.keyboard.press("Control+k");
      await p
        .getByLabel("Search scope", { exact: true })
        .selectOption("intelligence");
      await p.getByRole("searchbox").fill("25544");
      await p.locator(".search-panel form").press("Enter");
      await p.locator(".location-result").first().click();
      await p.getByRole("button", { name: "Follow", exact: true }).click();
      await p.waitForTimeout(1200);
      const before = await p.evaluate(() => {
        const c = window.__atlasQA.viewer.camera.positionWC;
        return [c.x, c.y, c.z];
      });
      await p.waitForTimeout(2200);
      const after = await p.evaluate(() => {
        const c = window.__atlasQA.viewer.camera.positionWC;
        return [c.x, c.y, c.z];
      });
      out.realSatellite = {
        norad: "25544",
        inspector: await p.locator(".aircraft-details").innerText(),
        cameraTravelMetres: Math.hypot(...after.map((v, i) => v - before[i])),
        paths: await p.evaluate(
          () =>
            window.__atlasQA.viewer.entities.values.filter((e) =>
              e.id.startsWith("atlas-orbit:"),
            ).length,
        ),
      };
      if (
        out.realSatellite.paths !== 2 ||
        out.realSatellite.cameraTravelMetres < 1000
      )
        throw Error("Real satellite motion/path failed");
      await p.locator(".inspector").evaluate((e) => (e.scrollTop = 0));
      await p.screenshot({
        path: "docs/screenshots/step20-live-satellite.png",
      });
    }
    out.followActive =
      (await p
        .getByRole("button", { name: "Exit Follow", exact: true })
        .count()) === 1;
    if (out.bingRequests) throw Error("Bing requested while tracking");
    if (out.errors.length) throw Error("Browser errors");
    out.success = true;
  } catch (e) {
    out.failure = e.message;
    throw e;
  } finally {
    fs.writeFileSync(
      process.env.ATLAS_QA_WATCH
        ? ".tools/step20-live-watch.json"
        : process.env.ATLAS_QA_SATELLITE_ONLY
          ? ".tools/step20-live-satellite.json"
          : ".tools/step20-live-performance.json",
      JSON.stringify(out, null, 2),
    );
    console.log(JSON.stringify(out, null, 2));
    await b.close();
  }
})().catch(() => process.exit(1));
