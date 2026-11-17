const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const out = { errors: [], checks: [], viewports: [], requests: [] };
  try {
    const c = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      acceptDownloads: true,
    });
    await c.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "demo");
      localStorage.setItem("atlas.layer.maritime.v1", "true");
      localStorage.setItem(
        "atlas.preferences.v1",
        JSON.stringify({
          imagery: "offline",
          motion: "reduce",
          sidebar: "compact",
          density: "comfortable",
        }),
      );
    });
    const p = await c.newPage();
    p.setDefaultTimeout(18000);
    p.on("pageerror", (e) => out.errors.push(e.message));
    p.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/"))
        out.requests.push({
          method: r.method(),
          path: new URL(r.url()).pathname,
        });
    });
    await p.goto(process.env.ATLAS_QA_URL || "http://127.0.0.1:5173");
    await p.waitForFunction(
      () =>
        document.querySelector('button[aria-label="Zoom in"]')?.disabled ===
        false,
    );
    await p.waitForTimeout(1600);
    const absent = async () =>
      assert(
        !/\b(ships?|vessels?|maritime|AISStream|AISHub|MMSI)\b/i.test(
          await p.locator("body").innerText(),
        ),
        "No maritime UI copy",
      );
    await p.getByRole("button", { name: "Manage layers", exact: true }).click();
    assert(
      (await p.locator(".layer-summary-row").count()) === 4,
      "Exactly four layer rows",
    );
    await absent();
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(450);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "No page overflow",
      );
      assert(
        (await p.locator(".layer-list").count()) === 0,
        "No vacant planned-layer container",
      );
      const rows = await p
        .locator(".layer-summary-row")
        .evaluateAll((es) =>
          es.map((e) => ({
            text: e.querySelector("label").innerText,
            top: e.getBoundingClientRect().top,
            bottom: e.getBoundingClientRect().bottom,
          })),
        );
      await p.screenshot({
        path: `docs/screenshots/simplification-layers-${width}.png`,
      });
      out.viewports.push({ width, height, rows, overflow: false });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.waitForTimeout(400);
    await p
      .getByText("Advanced filters and object lists", { exact: true })
      .click();
    for (const name of [
      "Aircraft layer",
      "Satellite layer",
      "Weather layer",
      "Earthquake layer",
    ]) {
      const count = await p.getByRole("region", { name, exact: true }).count();
      out.checks.push({ control: name, present: count > 0 });
    }
    await absent();
    await p.keyboard.press("Escape");
    const search = async (query, scope = "intelligence") => {
      await p.keyboard.press("Control+k");
      await p.getByLabel("Search scope", { exact: true }).selectOption(scope);
      await p.getByRole("searchbox").fill(query);
      await p.locator(".search-panel form").press("Enter");
      await p.locator(".location-result").first().click();
      await p.waitForTimeout(700);
    };
    await search("DEMO101");
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.getByRole("button", { name: "Exit Follow", exact: true }).waitFor();
    await p.waitForTimeout(900);
    await p.getByLabel("Tracking perspective").selectOption("behind");
    await p.getByRole("button", { name: "Exit Follow", exact: true }).click();
    out.checks.push("Aircraft search, Inspector, follow and exit");
    await search("5");
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.waitForTimeout(1800);
    await p.screenshot({
      path: "docs/screenshots/simplification-satellite.png",
    });
    await p.getByRole("button", { name: "Exit Follow", exact: true }).click();
    out.checks.push("Satellite search, Inspector, orbit and follow");
    await absent();
    await search("47.4, 8.5", "geographic");
    await p.getByRole("button", { name: "Save location", exact: true }).click();
    out.checks.push("Coordinate search and saved bookmark");
    await p
      .getByRole("button", { name: "Close inspector", exact: true })
      .click();
    await p.getByRole("button", { name: "Analytics", exact: true }).click();
    const fields = p.locator(".region-bounds input");
    for (const [i, value] of [-90, 90, -180, 180].entries())
      await fields.nth(i).fill(String(value));
    await p.getByRole("button", { name: "Apply bounds", exact: true }).click();
    assert(
      (await p.locator(".region-summary section").count()) === 4,
      "Four analytics categories",
    );
    await absent();
    out.analyticsCategories = await p
      .locator(".region-summary h4")
      .allTextContents();
    const labels = await p.locator(".region-summary").innerText();
    assert(labels.includes("weather"), "Weather samples retained");
    out.checks.push("Regional analytics has four remaining layers");
    await p.keyboard.press("Escape");
    await p.getByText("Timeline controls", { exact: true }).click();
    await p
      .getByRole("button", { name: "Synthetic timeline demo", exact: true })
      .click();
    await p
      .getByRole("slider", { name: "Selected time", exact: true })
      .waitFor();
    await p.getByRole("button", { name: "Play timeline", exact: true }).click();
    await p.waitForTimeout(1100);
    await p
      .getByRole("button", { name: "Pause playback", exact: true })
      .click();
    await absent();
    await p.getByRole("button", { name: "Live/current", exact: true }).click();
    out.checks.push("Shared timeline, playback and return to current");
    await p.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await p.waitForTimeout(500);
    await absent();
    await p.getByLabel("Data mode", { exact: true }).selectOption("demo");
    await p.waitForTimeout(900);
    assert(
      out.requests.every((r) => !r.path.includes("maritime")),
      "No AIS requests despite saved enabled preference",
    );
    out.checks.push("Offline/Demo and old preference ignore AIS");
    assert(out.errors.length === 0, "No browser page errors");
    out.success = true;
  } catch (e) {
    out.failure = e.message;
    throw e;
  } finally {
    fs.writeFileSync(
      ".tools/simplification-browser.json",
      JSON.stringify(out, null, 2),
    );
    await browser.close();
    console.log(JSON.stringify(out, null, 2));
  }
})().catch(() => process.exit(1));
