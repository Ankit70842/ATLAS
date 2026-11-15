const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE || "playwright",
);
const fs = require("fs");
fs.mkdirSync(".tools", { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const results = [];
    for (let run = 0; run < 3; run++) {
      const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
      await c.addInitScript(() => {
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
      const p = await c.newPage();
      const errors = [];
      p.on("console", (m) => {
        if (m.type() === "warning" || m.type() === "error")
          errors.push(m.text());
      });
      await p.goto(process.env.ATLAS_QA_URL || "http://127.0.0.1:8002");
      await p.waitForFunction(() => {
        const e = document.querySelector('button[aria-label="Zoom in"]');
        return e && !e.disabled;
      });
      await p.waitForTimeout(2500);
      if (run === 0)
        await p.screenshot({
          path: `docs/screenshots/step18-${process.env.QA_PHASE || "before"}-orbit.png`,
        });
      const session = await c.newCDPSession(p);
      await session.send("Performance.enable");
      await session.send("Profiler.enable");
      await session.send("Profiler.start");
      await p.evaluate(() => {
        window.qaLong = [];
        window.qaObs = new PerformanceObserver((l) =>
          window.qaLong.push(
            ...l
              .getEntries()
              .map((e) => ({ start: e.startTime, duration: e.duration })),
          ),
        );
        window.qaObs.observe({ type: "longtask" });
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
      const scheduling = await sample;
      const profile = (await session.send("Profiler.stop")).profile;
      fs.writeFileSync(
        `.tools/step18-${process.env.QA_PHASE || "before"}-${run}.cpuprofile`,
        JSON.stringify(profile),
      );
      results.push({
        run,
        scheduling,
        longTasks: await p.evaluate(() => {
          window.qaObs.disconnect();
          return window.qaLong;
        }),
        metrics: (await session.send("Performance.getMetrics")).metrics.filter(
          (m) => /Heap|TaskDuration|ScriptDuration/.test(m.name),
        ),
        errors,
      });
      await c.close();
    }
    fs.writeFileSync(
      `.tools/step18-${process.env.QA_PHASE || "before"}.json`,
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
