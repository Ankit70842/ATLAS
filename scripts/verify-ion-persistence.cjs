const { chromium } = require(
  process.env.ATLAS_PLAYWRIGHT_MODULE ||
    "../.tools/browser/node_modules/playwright",
);
const fs = require("fs"),
  path = require("path"),
  { spawn, execFileSync } = require("child_process");
const packaged = process.env.ATLAS_QA_PHASE === "packaged";
const appRoot = process.env.ATLAS_QA_APP_ROOT || process.cwd();
const port = packaged ? Number(process.env.ATLAS_QA_PORT || 8002) : 8001,
  url = packaged ? `http://127.0.0.1:${port}` : "http://127.0.0.1:5173";
const importFile = ".tools/step19-ion-token.txt";
const importing = !packaged && fs.existsSync(importFile);
// Repeated QA can recover the user's own DPAPI-protected value through a private
// child-process pipe for replacement/removal tests. Never recreate a plaintext file.
const token = packaged
  ? ""
  : importing
    ? fs.readFileSync(importFile, "utf8").trim()
    : execFileSync(
        path.join(appRoot, "backend/.venv/Scripts/python.exe"),
        [
          "-c",
          "from app.local_ion import default_store; import sys; sys.stdout.write(default_store().load()[0].get_secret_value())",
        ],
        {
          cwd: path.join(appRoot, "backend"),
          windowsHide: true,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      ).trim();
const report = {
  packaged,
  checks: [],
  errors: [],
  expectedRestartErrors: [],
  statuses: [],
  imageryResponses: 0,
  terrainResponses: 0,
  restarts: 0,
  viewports: [],
};
const redact = (v) => {
  let s = String(v).replace(
    /([?&](?:access_token|key|token)=)[^&\s"']+/gi,
    "$1[redacted]",
  );
  return token ? s.split(token).join("[redacted]") : s;
};
const assert = (v, m) => {
  if (!v) throw Error(m);
};
let server;
let restarting = false;
const logPath = `.tools/ion-persistence-${packaged ? "packaged" : "dev"}.log`;
const log = fs.openSync(logPath, "w");
async function stop() {
  if (!server) return;
  const owned = server;
  server = null;
  const exit = new Promise((resolve) => owned.once("exit", resolve));
  owned.kill("SIGTERM");
  await exit;
}
async function start() {
  const health = `http://127.0.0.1:${port}/${packaged ? "api/" : ""}health`;
  try {
    const r = await fetch(health);
    if (r.ok) throw Error("QA port is already occupied.");
  } catch (e) {
    if (e.message.includes("occupied")) throw e;
  }
  server = spawn(
    path.join(appRoot, "backend/.venv/Scripts/python.exe"),
    packaged
      ? [
          "-m",
          "app.launch",
          ...(process.env.ATLAS_QA_PORT ? ["--port", String(port)] : []),
          "--no-browser",
        ]
      : ["-m", "app.dev", "--no-reload"],
    {
      cwd: path.join(appRoot, "backend"),
      windowsHide: true,
      stdio: ["ignore", log, log],
    },
  );
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null)
      throw Error("Owned backend exited during startup.");
    try {
      if ((await fetch(health)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw Error("Backend readiness timed out.");
}
async function restart() {
  restarting = true;
  await stop();
  await start();
  report.restarts++;
}
(async () => {
  let browser;
  try {
    await start();
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await context.addInitScript(() => {
      if (!localStorage.getItem("atlas.preferences.v1")) {
        localStorage.setItem("atlas.dataMode.v1", "demo");
        localStorage.setItem(
          "atlas.preferences.v1",
          JSON.stringify({
            imagery: "ion",
            motion: "reduce",
            sidebar: "auto",
            density: "comfortable",
          }),
        );
        for (const l of [
          "aircraft",
          "satellites",
          "maritime",
          "weather",
          "seismic",
        ])
          localStorage.setItem("atlas.layer." + l + ".v1", "false");
      }
    });
    const p = await context.newPage();
    const pending = [];
    let externalRequests = 0;
    p.on("pageerror", (e) => report.errors.push(redact(e.message)));
    p.on("console", (m) => {
      if (m.type() === "error") {
        const target =
          restarting && m.text().includes("ERR_CONNECTION_REFUSED")
            ? report.expectedRestartErrors
            : report.errors;
        target.push(redact(m.text()));
      }
    });
    p.on("request", (r) => {
      if (new URL(r.url()).origin !== new URL(url).origin) externalRequests++;
      if (token && r.url().includes(token))
        report.errors.push("Original token appeared in browser request URL.");
    });
    p.on("response", (r) => {
      const u = new URL(r.url());
      if (
        u.hostname.includes("virtualearth.net") &&
        u.pathname.includes("/tiles/") &&
        r.status() === 200
      )
        report.imageryResponses++;
      if (
        u.hostname === "assets.ion.cesium.com" &&
        u.pathname.includes(".terrain") &&
        r.status() === 200
      )
        report.terrainResponses++;
      if (u.pathname.startsWith("/api/v1/local/ion/")) {
        report.statuses.push({ path: u.pathname, status: r.status() });
        if (token)
          pending.push(
            r
              .text()
              .then((s) =>
                assert(
                  !s.includes(token),
                  "No API response returns saved ion token",
                ),
              )
              .catch((e) => report.errors.push(redact(e.message))),
          );
      }
    });
    const status = () =>
      p.getByLabel("Basemap status", { exact: true }).textContent();
    const ready = async () => {
      await p.waitForFunction(
        () => {
          const s = document.querySelector(
            '[aria-label="Basemap status"]',
          )?.textContent;
          return s?.includes("Cesium ion") && !s.includes("Loading");
        },
        null,
        { timeout: 25000 },
      );
      await p.waitForTimeout(600);
      assert(
        !(await status()).includes("Using offline"),
        "real ion remains active",
      );
      restarting = false;
    };
    const settings = () =>
      p.getByRole("button", { name: "Change basemap", exact: true }).click();
    await p.goto(url);
    await ready();
    assert(
      report.imageryResponses > 0,
      "real Bing imagery loaded automatically",
    );
    report.checks.push(
      "Automatic protected configuration loads real HD imagery.",
    );
    if (!packaged) {
      assert(
        !fs.existsSync(".tools/step19-ion-token.txt"),
        "verified plaintext migration removes source",
      );
      const stored = fs.readFileSync(
        path.join(
          process.env.LOCALAPPDATA,
          "ATLAS/credentials/cesium-ion.dpapi",
        ),
      );
      assert(
        !stored.includes(Buffer.from(token)),
        "DPAPI file contains no plaintext token",
      );
      report.checks.push(
        importing
          ? "Development plaintext file migrated to current-user DPAPI and removed."
          : "Existing protected configuration restored without a plaintext import file.",
      );
    }
    await p.keyboard.press("Control+k");
    await p.getByRole("searchbox").fill("32.7767, -96.7970");
    await p.locator(".search-panel form").press("Enter");
    await p.locator(".location-result").first().click();
    await p.waitForTimeout(500);
    const close = p.getByRole("button", {
      name: "Close inspector",
      exact: true,
    });
    if (await close.count()) await close.click();
    for (let i = 0; i < 7; i++) {
      await p.getByRole("button", { name: "Zoom in", exact: true }).click();
      await p.waitForTimeout(160);
    }
    await ready();
    await p.screenshot({
      path: `docs/screenshots/ion-persistence-${packaged ? "packaged" : "dev"}-hd.png`,
    });
    await p.reload();
    await ready();
    report.checks.push(
      "HD restored after browser refresh without token entry.",
    );
    await restart();
    await p.reload();
    await ready();
    report.checks.push(
      "HD restored after ATLAS process restart without token entry.",
    );
    if (!packaged) {
      await settings();
      await p
        .getByText("Configure high-resolution imagery", { exact: true })
        .click();
      await p.locator("#ion-session-token").fill(token);
      await p
        .getByRole("button", { name: "Apply and load aerial", exact: true })
        .click();
      await p.waitForTimeout(500);
      assert(
        (await p.locator("#ion-session-token").inputValue()) === "",
        "replacement input cleared",
      );
      await p.keyboard.press("Escape");
      await ready();
      await p.reload();
      await ready();
      report.checks.push("Settings replacement persists across refresh.");
      await settings();
      await p
        .getByText("Configure high-resolution imagery", { exact: true })
        .click();
      await p
        .getByRole("button", { name: "Forget token", exact: true })
        .click();
      await p.waitForTimeout(500);
      assert(
        await p.locator('option[value="ion"]').isDisabled(),
        "Remove disables saved ion",
      );
      await p.keyboard.press("Escape");
      await restart();
      const before = report.imageryResponses;
      await p.reload();
      await p.waitForTimeout(1600);
      await settings();
      assert(
        await p.locator('option[value="ion"]').isDisabled(),
        "removal survives process restart",
      );
      assert(
        report.imageryResponses === before,
        "removed credential makes no imagery requests",
      );
      await p
        .getByText("Configure high-resolution imagery", { exact: true })
        .click();
      await p.locator("#ion-session-token").fill(token);
      await p
        .getByRole("button", { name: "Apply and load aerial", exact: true })
        .click();
      await p.waitForTimeout(500);
      await p.keyboard.press("Escape");
      await ready();
      report.checks.push(
        "Settings removal survives restart, suppresses re-import; original token restored through Settings.",
      );
      await restart();
      await p.reload();
      await ready();
    }
    await settings();
    await p.locator("#terrain-preference").check();
    await p.keyboard.press("Escape");
    await p.waitForFunction(
      () => {
        const s = document.querySelector(
          '[aria-label="Basemap status"]',
        ).textContent;
        return s.includes("elevation") && !s.includes("Loading");
      },
      null,
      { timeout: 25000 },
    );
    await p.waitForTimeout(700);
    await ready();
    assert(
      report.terrainResponses > 0,
      "real terrain tiles use provider-scoped credentials",
    );
    report.checks.push(
      "World Terrain still loads with provider-scoped credentials.",
    );
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await settings();
      await p
        .getByText("Configure high-resolution imagery", { exact: true })
        .click();
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert(!overflow, "configuration layout has no overflow");
      report.viewports.push({ width, height, overflow });
      if (width === 390)
        await p.screenshot({
          path: `docs/screenshots/ion-persistence-${packaged ? "packaged" : "dev"}-settings-mobile.png`,
        });
      await p.keyboard.press("Escape");
    }
    const state = await p.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    if (token) assert(!state.includes(token), "no token in browser storage");
    await settings();
    await p.locator("#terrain-preference").uncheck();
    await p.locator("#imagery-preference").selectOption("blue-marble");
    await p.keyboard.press("Escape");
    await p.route("**/api/v1/local/ion/endpoint/2", async (r) => {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      await r.continue().catch(() => {});
    });
    await settings();
    await p.locator("#imagery-preference").selectOption("ion");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(100);
    await p.getByLabel("Data mode", { exact: true }).selectOption("offline");
    await p.waitForTimeout(400);
    const offlineRequests = externalRequests;
    await p.waitForTimeout(2100);
    assert(
      externalRequests === offlineRequests,
      "Offline cancels delayed credential provisioning without new provider requests",
    );
    report.checks.push(
      "Offline cancels deferred credential provisioning without new provider requests.",
    );
    await Promise.all(pending);
    assert(report.errors.length === 0, "no browser errors or token disclosure");
  } finally {
    if (browser) await browser.close();
    await stop();
    fs.closeSync(log);
    const logs = fs.readFileSync(logPath, "utf8");
    if (token) assert(!logs.includes(token), "no credential in server logs");
    fs.writeFileSync(
      `.tools/ion-persistence-${packaged ? "packaged" : "dev"}.json`,
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
  }
})().catch((e) => {
  console.error(redact(e.message));
  process.exitCode = 1;
});
