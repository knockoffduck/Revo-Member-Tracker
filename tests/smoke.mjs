import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const width of [1280, 390]) {
    const p = await b.newPage({
      userAgent: "Mozilla/5.0 Chrome/132.0.0.0 Safari/537.36",
      viewport: { width, height: 880 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(5000);
    await p.route("**/*", (r) =>
      r.request().url().startsWith("http://127.0.0.1")
        ? r.continue()
        : r.abort(),
    );
    const root = "http://127.0.0.1:4120";
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    if (width === 1280) {
      await p.goto(root + "/about");
      await checkFonts(p);
      const fontUrls = await p
        .locator('link[rel="preload"][as="font"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      assert.equal(fontUrls.length, 2);
      for (const href of fontUrls) {
        const response = await p.request.get(root + href);
        assert.equal(response.status(), 200);
        assert.match(response.headers()["cache-control"], /max-age=[1-9]\d+/);
      }
    }
    await p.goto(root + "/gyms");
    await checkFonts(p);
    await p.waitForTimeout(400);
    await p.getByPlaceholder("Find a gym").fill("Belmont Avenue");
    await p.waitForFunction(() =>
      [...document.querySelectorAll("h2")].some(
        (h) => h.offsetParent !== null && h.textContent?.includes("Belmont"),
      ),
    );
    await p.waitForFunction(() =>
      [...document.querySelectorAll("h2")].every(
        (h) =>
          h.offsetParent === null ||
          !h.textContent ||
          h.textContent.includes("Belmont"),
      ),
    );
    if (width === 1280) {
      const layout = p.getByLabel("Column layout");
      await layout.selectOption("2");
      const live = await (await p.request.get(root + "/live.json")).json();
      const gym = live.data.find((g) => g.gymName === "Belmont");
      await p.route(
        "**/live.json?compact=1*",
        (route) =>
          route.fulfill({
            json: {
              changed: true,
              now: live.now,
              freshness: live.freshness,
              timestamp: gym.created,
              data: [[gym.gymId, 987, gym.percentage]],
            },
          }),
        { times: 1 },
      );
      await p.getByRole("button", { name: "Refresh data" }).click();
      await p.getByText("987 members", { exact: false }).first().waitFor();
      assert.equal(await layout.inputValue(), "2");
      await layout.selectOption("auto");
      for (const [path, expected] of [
        ["nosuch/2026-12-01", 404],
        [gym.gymId + "/2026-02-30", 400],
      ]) {
        assert.equal(
          (await p.request.get(root + "/history/" + path)).status(),
          expected,
        );
      }
    }
    const fav = p.getByRole("button", {
      name: "Favourite Belmont",
      exact: true,
    });
    await fav.click();
    await p.waitForFunction(() =>
      localStorage.gymFavorites?.includes("Belmont"),
    );
    await p.locator('a[href="/gyms/Belmont"]').first().click();
    const chart = p
      .locator("astro-island:not([ssr]) svg[role=application]")
      .first();
    await chart.scrollIntoViewIfNeeded();
    const tooltip = p.locator('[role="status"].pointer-events-none');
    const box = await chart.boundingBox();
    for (const [x, y] of [
      [0.5, 1.1],
      [-0.02, 0.5],
      [0.5, -0.05],
      [1.02, 0.5],
    ]) {
      await chart.hover({
        position: { x: box.width * 0.3, y: box.height * 0.4 },
      });
      await tooltip.waitFor();
      await p.mouse.move(box.x + box.width * x, box.y + box.height * y, {
        steps: 4,
      });
      await tooltip.waitFor({ state: "detached" });
    }
    await chart.focus();
    await chart.press("ArrowRight");
    await tooltip.waitFor();
    await chart.press("Escape");
    await tooltip.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    await p
      .getByRole("button", { name: "Remove Belmont from favourites" })
      .click();
    await p.waitForFunction(() => localStorage.gymFavorites === "[]");
    console.log(width, "search, favourites, gym navigation OK");
    await p.locator('button[aria-label^="View "]').first().click();
    await p.locator("svg[role=application]").first().waitFor();
    const history = p.waitForResponse((r) => r.url().includes("/history/"));
    await p.getByRole("button", { name: "Refresh data" }).click();
    assert.equal((await history).status(), 200);
    await p.getByRole("button", { name: "Today", exact: true }).first().click();
    await p.locator("svg[role=application]").first().waitFor();
    if (width === 1280) {
      const live = await (await p.request.get(root + "/live.json")).json();
      const gym = live.data.find((g) => g.gymName === "Belmont");
      const url = root + "/live.json?gym=" + gym.gymId;
      const tomorrow = await (await p.request.get(url)).json();
      const previous = p.locator('button[aria-label^="View "]').first();
      const oldLabel = await previous.getAttribute("aria-label");
      tomorrow.now += 86400000;
      tomorrow.today = new Intl.DateTimeFormat("sv-SE", {
        timeZone: gym.timezone,
      }).format(tomorrow.now);
      await p.route("**/live.json?gym=*", (route) =>
        route.fulfill({ json: tomorrow }),
      );
      await p.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await p.waitForFunction(
        (label) =>
          document
            .querySelector('button[aria-label^="View "]')
            ?.getAttribute("aria-label") !== label,
        oldLabel,
      );
      assert.equal(
        await p.getByRole("button", { name: "Today", exact: true }).count(),
        0,
      );
      await previous.click();
      await p
        .getByRole("button", { name: "Today", exact: true })
        .first()
        .waitFor();
      assert.equal(await previous.getAttribute("aria-label"), oldLabel);
    }
    // Overview navigation from an informational page must hydrate the map.
    await p.goto(root + "/about");
    await p.locator('nav[aria-label="Tracker"] a[href="/"]').first().click();
    await p.locator("astro-island:not([ssr]) .map-regions").waitFor();
    if (await p.locator("body[data-streets]").count()) {
      await p.locator(".map-regions button").filter({ hasText: "WA" }).click();
      await p.locator(".gym-pin, .gym-cluster").first().waitFor();
      assert.equal(
        await p.locator(".leaflet-container canvas.leaflet-tile-loaded").count(),
        0,
      );
      const tile = p.waitForResponse(
        (r) => r.url().endsWith(".pbf") && r.status() === 200,
      );
      await p.getByRole("button", { name: "Show street map" }).click();
      await tile;
      await p
        .locator(".leaflet-container canvas.leaflet-tile-loaded")
        .first()
        .waitFor();
      await p.locator(".map-regions button").first().click();
      await p.locator(".leaflet-container").waitFor({ state: "detached" });
    }
    const prev = p.getByRole("button", { name: "Previous hour" });
    await p
      .locator("astro-island:not([ssr])")
      .first()
      .waitFor({ state: "attached" });
    if (await prev.isEnabled()) {
      await prev.click();
      await p.getByRole("button", { name: "Next hour" }).click();
    } else await p.locator(".map-regions button").nth(1).click();
    await p.locator(".gym-pin, .gym-cluster").first().waitFor();
    await p.getByRole("button", { name: "Zoom in", exact: true }).click();
    await p.locator(".map-regions button").first().click();
    await p.locator(".leaflet-container").waitFor({ state: "detached" });
    console.log(width, "replay OK");
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}

async function checkFonts(page) {
  const links = page.locator('link[rel="preload"][as="font"][crossorigin]');
  assert.equal(await links.count(), 2);
  const hrefs = await links.evaluateAll((items) =>
    items.map((item) => item.getAttribute("href")),
  );
  assert.ok(hrefs.every((href) => href && href.startsWith("/assets/")));
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    [...document.fonts]
      .filter((face) => face.status === "loaded")
      .map((face) => face.family),
  );
  assert.ok(loaded.includes("DM") && loaded.includes("Space"));
}
