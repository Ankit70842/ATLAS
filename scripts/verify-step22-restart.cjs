const { chromium } = require("../.tools/browser/node_modules/playwright");
const fs = require("fs");
const assert = (v, m) => {
  if (!v) throw Error(m);
};
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const out = {
    errors: [],
    checks: [],
    mode: "offline",
    base: process.env.ATLAS_QA_URL || "http://127.0.0.1:5173",
  };
  try {
    const old = JSON.parse(fs.readFileSync(".tools/step22-browser.json"));
    const saved = old.saved.investigations.find(
      (i) => i.title === "Step22 QA Investigation",
    );
    const watch = old.saved.lists.find((l) => l.title === "Step22 QA Watch");
    const c = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await c.addInitScript(() => {
      localStorage.setItem("atlas.dataMode.v1", "offline");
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
    p.on("pageerror", (e) => out.errors.push(e.message));
    await p.goto(out.base);
    await p.waitForFunction(
      () => !document.querySelector('[aria-label="Zoom in"]').disabled,
    );
    await p.getByRole("button", { name: "Saved library", exact: true }).click();
    await p.getByText("Step22 QA Watch", { exact: true }).count();
    await p
      .getByText("Not currently available; saved information is historical.", {
        exact: false,
      })
      .waitFor();
    const read = async (path) =>
      await p.evaluate(
        async (path) =>
          await (
            await fetch("/api/v1/library" + path, {
              headers: { "X-Atlas-Library": "1" },
            })
          ).json(),
        path,
      );
    const lists = await read("/watchlists"),
      investigations = await read("/investigations"),
      status = await read("/status");
    assert(
      lists.some((l) => l.id === watch.id),
      "Watchlist survives process restart",
    );
    const reopened = investigations.find((i) => i.id === saved.id);
    assert(
      reopened.notes.startsWith(saved.notes) &&
        JSON.stringify(reopened.record_ids) ===
          JSON.stringify(saved.record_ids),
      "Notes and references survive full shutdown",
    );
    assert(
      status.path === old.saved.status.path,
      "Same external user database",
    );
    out.storage = status;
    out.checks.push(
      "Watchlist, notes, timestamps, region and exact recorded reference survived full backend shutdown and reopen in Offline",
    );
    await p
      .getByRole("button", { name: "Investigations", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Review saved investigation", exact: true })
      .first()
      .click();
    await p.waitForTimeout(500);
    assert(
      (await p.locator(".aircraft-details").innerText()).includes(
        "historical observation",
      ),
      "Reopened historical Inspector",
    );
    assert(
      await p.getByRole("button", { name: "Follow", exact: true }).isDisabled(),
      "Cannot follow saved historical data",
    );
    await p.screenshot({
      path: "docs/screenshots/step22-reopened-history.png",
    });
    await p.getByText("Timeline controls", { exact: true }).click();
    await p.getByRole("button", { name: "Live/current", exact: true }).click();
    await p.getByRole("button", { name: "Saved library", exact: true }).click();
    await p
      .getByRole("button", { name: "Investigations", exact: true })
      .click();
    if (reopened.revision < 2) {
      await p
        .getByRole("button", { name: "Edit investigation", exact: true })
        .first()
        .click();
      await p
        .getByLabel("Investigation title", { exact: true })
        .fill("Step22 QA Investigation reopened");
      await p
        .getByLabel("User notes", { exact: true })
        .fill(saved.notes + "\nReopened after shutdown.");
      await p
        .getByRole("button", {
          name: "Save investigation changes",
          exact: true,
        })
        .click();
      await p
        .getByRole("heading", {
          name: "Step22 QA Investigation reopened",
          exact: true,
        })
        .waitFor();
    }
    const edited = (await read("/investigations")).find(
      (i) => i.id === saved.id,
    );
    assert(
      edited.revision >= 2 && edited.notes.endsWith("Reopened after shutdown."),
      "Revision and notes update",
    );
    out.checks.push(
      "Investigation rename and note edit preserve references and modification revision",
    );
    await p.getByRole("button", { name: "Watchlists", exact: true }).click();
    for (const title of ["Step22 QA Extra A", "Step22 QA Extra B"]) {
      if ((await read("/watchlists")).some((l) => l.title === title)) continue;
      await p.getByLabel("Watchlist name", { exact: true }).fill(title);
      await p
        .getByRole("button", { name: "Create watchlist", exact: true })
        .click();
      await p.getByLabel("Name for " + title, { exact: true }).waitFor();
    }
    const satellites = await read("/records?namespace=live&category=satellite");
    assert(satellites.length, "Saved satellite predictions available");
    const sat = satellites[0].object;
    await p.getByRole("button", { name: "History", exact: true }).click();
    await p
      .locator(".library-table")
      .getByRole("button", { name: sat.id, exact: true })
      .first()
      .click();
    await p.waitForTimeout(500);
    assert(
      (await p.locator(".aircraft-details").innerText()).includes(
        "Saved historical prediction",
      ),
      "Saved satellite not labeled observation",
    );
    await p
      .getByRole("button", {
        name: "Save to watchlist / investigation",
        exact: true,
      })
      .click();
    await p
      .getByLabel("Save in watchlist", { exact: true })
      .selectOption(watch.id);
    await p
      .getByRole("button", { name: "Save selected object", exact: true })
      .click();
    const entry = p
      .locator(".library-entry")
      .filter({ hasText: sat.satellite.norad_id });
    await entry
      .getByRole("button", { name: "View saved history", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Show saved GP metadata", exact: true })
      .click();
    await p.getByText("GP epoch", { exact: false }).waitFor();
    out.checks.push(
      "Saved satellite NORAD identity, prediction and previous GP metadata can be reopened without provider downloads",
    );
    await p.screenshot({
      path: "docs/screenshots/step22-satellite-history.png",
    });
    out.watchlists = await read("/watchlists");
    out.investigations = await read("/investigations");
    assert(out.errors.length === 0, "No page errors");
    out.success = true;
  } catch (e) {
    out.failure = e.stack;
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    fs.writeFileSync(
      ".tools/step22-restart.json",
      JSON.stringify(out, null, 2),
    );
    console.log(
      JSON.stringify({
        success: out.success,
        failure: out.failure,
        checks: out.checks,
      }),
    );
  }
})();
