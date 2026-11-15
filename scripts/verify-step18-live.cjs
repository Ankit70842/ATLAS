const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE || "playwright",
);
const fs = require("fs");
fs.mkdirSync(".tools", { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const out = { errors: [], responses: [] };
  try {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await c.addInitScript(() =>
      localStorage.setItem("atlas.dataMode.v1", "demo"),
    );
    const p = await c.newPage();
    p.on("pageerror", (e) => out.errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") out.errors.push(m.text());
    });
    p.on("response", async (r) => {
      if (r.url().includes("/api/v1/"))
        try {
          const j = await r.json();
          out.responses.push({
            focus:
              r.request().headers()["x-atlas-latitude"] +
              "/" +
              r.request().headers()["x-atlas-longitude"],
            path: new URL(r.url()).pathname,
            status: r.status(),
            source: j.source?.id,
            total: j.total,
            points: j.points?.length,
            error: j.error,
          });
        } catch {}
    });
    await p.goto(process.env.ATLAS_QA_URL || "http://127.0.0.1:8002");
    await p.waitForFunction(() => {
      let e = document.querySelector('button[aria-label="Zoom in"]');
      return e && !e.disabled;
    });
    await p.keyboard.press("Control+k");
    await p
      .getByRole("searchbox")
      .fill(process.env.ATLAS_QA_COORDINATES || "32.8, -96.8");
    await p.locator(".search-panel form").press("Enter");
    await p.locator(".location-result").first().click();
    await p.waitForTimeout(3400);
    if (
      await p
        .getByRole("button", { name: "Close inspector", exact: true })
        .count()
    )
      await p
        .getByRole("button", { name: "Close inspector", exact: true })
        .click();
    await p.getByLabel("Data mode", { exact: true }).selectOption("live");
    await p.waitForTimeout(18000);
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    out.layers = await p.locator(".layer-summary").innerText();
    await p.screenshot({
      path: "docs/screenshots/step18-final-live-layers.png",
    });
    await p.keyboard.press("Escape");
    for (let i = 0; i < 10; i++) {
      await p.getByRole("button", { name: "Zoom out", exact: true }).click();
      await p.waitForTimeout(330);
    }
    await p.waitForTimeout(1200);
    await p.screenshot({ path: "docs/screenshots/step18-final-live.png" });
    const session = await c.newCDPSession(p);
    await session.send("Performance.enable");
    await session.send("Profiler.enable");
    await session.send("Profiler.start");
    await p.evaluate(() => {
      window.longTasks = [];
      window.observer = new PerformanceObserver((l) =>
        window.longTasks.push(
          ...l
            .getEntries()
            .map((e) => ({ start: e.startTime, duration: e.duration })),
        ),
      );
      window.observer.observe({ type: "longtask" });
    });
    const sample = p.evaluate(
      () =>
        new Promise((resolve) => {
          const a = [];
          let last = performance.now(),
            s = last;
          function f(t) {
            a.push(t - last);
            last = t;
            if (t - s < 2500) requestAnimationFrame(f);
            else {
              a.sort((x, y) => x - y);
              resolve({
                median: a[Math.floor(a.length * 0.5)],
                p95: a[Math.floor(a.length * 0.95)],
                max: a.at(-1),
                n: a.length,
              });
            }
          }
          requestAnimationFrame(f);
        }),
    );
    await p.mouse.move(700, 350);
    await p.mouse.down();
    await p.mouse.move(800, 390, { steps: 40 });
    await p.mouse.up();
    out.scheduling = await sample;
    fs.writeFileSync(
      ".tools/step18-final-live.cpuprofile",
      JSON.stringify((await session.send("Profiler.stop")).profile),
    );
    out.longTasks = await p.evaluate(() => {
      window.observer.disconnect();
      return window.longTasks;
    });
    out.metrics = (await session.send("Performance.getMetrics")).metrics.filter(
      (m) => /Heap|TaskDuration|ScriptDuration/.test(m.name),
    );
    out.canvases = await p.locator("canvas").count();
    const observed = out.responses.find(
      (r) =>
        r.path === "/api/v1/intelligence/refresh" && r.source === "adsblol",
    );
    if (
      !observed ||
      observed.total < Number(process.env.ATLAS_QA_MIN_AIRCRAFT || 150)
    )
      throw Error(
        "Live source did not supply the requested aircraft count; inspect recorded results and respect provider cooldowns.",
      );
    out.attributionLayouts = [];
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(350);
      const boxes = await p.evaluate(() => {
        const a = document
            .querySelector(".data-attribution")
            .getBoundingClientRect(),
          b = document
            .querySelector(".cesium-credit-textContainer")
            .getBoundingClientRect();
        return {
          data: a.toJSON(),
          imagery: b.toJSON(),
          overlap:
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      out.attributionLayouts.push({ width, height, ...boxes });
      if (boxes.overlap || boxes.overflow)
        throw Error("credit layout " + width);
      if (width === 390)
        await p.screenshot({ path: "docs/screenshots/step18-live-390.png" });
    }
  } finally {
    fs.writeFileSync(
      ".tools/step18-final-live.json",
      JSON.stringify(out, null, 2),
    );
    console.log(JSON.stringify(out, null, 2));
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
