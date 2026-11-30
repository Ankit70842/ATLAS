const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const out = { errors: [], consoleErrors: [], viewports: [], checks: [] };
  try {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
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
    const p = await c.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => out.errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") out.consoleErrors.push(m.text());
    });
    await p.goto("http://127.0.0.1:5173");
    await p.waitForFunction(
      () => !document.querySelector('[aria-label="Zoom in"]').disabled,
    );
    await p.waitForTimeout(5000);
    const snapshot = await p.evaluate(
      async () =>
        await (
          await fetch("/api/v1/intelligence/objects?limit=1000", {
            headers: {
              "X-Atlas-Data-Mode": "live",
              "X-Atlas-Latitude": "47",
              "X-Atlas-Longitude": "8",
            },
          })
        ).json(),
    );
    assert(
      snapshot.source.status === "ready" && snapshot.objects.length,
      "Real aircraft available",
    );
    const object =
      snapshot.objects
        .filter((o) => o.altitude > 1000 && o.speed > 20)
        .sort(
          (a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at),
        )[0] || snapshot.objects[0];
    out.real = {
      id: object.id,
      source: object.source,
      at: object.observed_at,
      count: snapshot.total,
    };
    await p.keyboard.press("Control+k");
    await p
      .getByLabel("Search scope", { exact: true })
      .selectOption("intelligence");
    await p.getByRole("searchbox").fill(object.id);
    await p.locator(".search-panel form").press("Enter");
    await p.locator(".location-result").first().click();
    await p.getByRole("button", { name: "Follow", exact: true }).click();
    await p.waitForTimeout(1200);
    out.checks.push("Real aircraft follow remains functional");
    await p
      .getByRole("button", {
        name: "Save to watchlist / investigation",
        exact: true,
      })
      .click();
    await p
      .getByLabel("Watchlist name", { exact: true })
      .fill("Step22 QA Watch");
    await p
      .getByRole("button", { name: "Create watchlist", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Save selected object", exact: true })
      .click();
    await p
      .getByText("Available in current loaded data.", { exact: false })
      .waitFor();
    await p
      .getByRole("button", { name: "View saved history", exact: true })
      .click();
    await p.locator(".library-table tbody tr").first().waitFor();
    await p.locator(".library-table input[type=checkbox]").first().check();
    await p
      .getByRole("button", {
        name: "Use checked references in investigation",
        exact: true,
      })
      .click();
    await p
      .getByLabel("Investigation title", { exact: true })
      .fill("Step22 QA Investigation");
    await p
      .getByLabel("Description (optional)", { exact: true })
      .fill("Real locally retained aircraft observation");
    await p
      .getByLabel("User notes", { exact: true })
      .fill(
        "Preserve these notes across full shutdown. <script> stays plain text.",
      );
    await p
      .getByRole("group", { name: "Investigation objects" })
      .getByRole("checkbox")
      .first()
      .check();
    await p
      .getByRole("button", {
        name: "Use current investigation/query region",
        exact: true,
      })
      .click();
    await p
      .getByRole("button", { name: "Create investigation", exact: true })
      .click();
    await p
      .getByRole("heading", { name: "Step22 QA Investigation", exact: true })
      .waitFor();
    const saved = await p.evaluate(async () => {
      const read = async (path) =>
        await (
          await fetch("/api/v1/library" + path, {
            headers: { "X-Atlas-Library": "1" },
          })
        ).json();
      return {
        status: await read("/status"),
        lists: await read("/watchlists"),
        investigations: await read("/investigations"),
      };
    });
    out.saved = saved;
    assert(
      saved.investigations[0].record_ids.length === 1,
      "Saved exact record reference",
    );
    assert(
      saved.status.path.includes("AppData") &&
        !saved.status.path.includes("atlas\\backend"),
      "External user database",
    );
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(350);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "No overflow",
      );
      out.viewports.push({ width, height, overflow: false });
      await p.screenshot({
        path: "docs/screenshots/step22-library-" + width + ".png",
      });
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p
      .getByRole("button", { name: "Review saved investigation", exact: true })
      .click();
    await p.waitForTimeout(800);
    assert(
      (await p.locator(".aircraft-details").innerText()).includes(
        "historical observation",
      ),
      "Historical Inspector provenance",
    );
    assert(
      await p.getByRole("button", { name: "Follow", exact: true }).isDisabled(),
      "No follow of archived observation",
    );
    out.checks.push(
      "Saved record restores timeline and Inspector without masquerading as live",
    );
    await p.screenshot({ path: "docs/screenshots/step22-history.png" });
    out.success = true;
  } catch (e) {
    out.failure = e.stack;
    console.error(e);
    process.exitCode = 1;
  } finally {
    await b.close();
    fs.writeFileSync(
      ".tools/step22-browser.json",
      JSON.stringify(out, null, 2),
    );
    console.log(
      JSON.stringify({
        success: out.success,
        failure: out.failure,
        real: out.real,
        checks: out.checks,
      }),
    );
  }
})();
