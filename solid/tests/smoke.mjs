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
    await p.goto(root + "/gyms");
    await p.waitForTimeout(400);
    await p.getByPlaceholder("Find a gym").fill("Belmont");
    await p.waitForFunction(() => document.querySelectorAll("h2").length < 10);
    const fav = p.getByRole("button", {
      name: "Favourite Belmont",
      exact: true,
    });
    await fav.click();
    await p.waitForFunction(() =>
      localStorage.gymFavorites?.includes("Belmont"),
    );
    await p.locator('a[href="/gyms/Belmont"]').first().click();
    await p.locator("svg[role=application]").first().waitFor();
    await p
      .getByRole("button", { name: "Remove Belmont from favourites" })
      .click();
    await p.waitForFunction(() => localStorage.gymFavorites === "[]");
    console.log(width, "search, favourites, gym navigation OK");
    await p.locator('button[aria-label^="View "]').first().click();
    await p.getByRole("button", { name: "Today", exact: true }).first().click();
    await p.locator("svg[role=application]").first().waitFor();
    await p.goto(root + "/");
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
