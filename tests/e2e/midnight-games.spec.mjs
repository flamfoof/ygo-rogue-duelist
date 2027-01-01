// Midnight Games appears through the ordinary Collection pack and archetype controls.
import { expect, test } from "@playwright/test";

test("opens Midnight Games and filters to the Festival cards", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sooner" }).click();
  await page.getByRole("button", { name: "Not now" }).click();
  const collection = page
    .locator(".menu-card")
    .filter({ hasText: /^Collection$/ });
  await collection.evaluate((button) => button.click());
  await expect(collection).toHaveAttribute("data-distance", "0");
  await collection.click();
  await page.getByRole("button", { name: "Packs", exact: true }).click();
  await page.locator("#collection-search").fill("Midnight Games");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  const pack = page.locator(
    '[data-do="collection-item"][data-id="CUSTOM-MIDNIGHT-GAMES"]',
  );
  await expect(pack.locator("img")).toHaveJSProperty("complete", true);
  expect(
    await pack.locator("img").evaluate((img) => img.naturalWidth),
  ).toBeGreaterThan(0);
  await pack.click();
  const festival = page.locator(
    'dialog[open] [data-pack-term="series"][data-value="Midnight Festival"]',
  );
  await expect(festival).toBeVisible();
  await festival.click();
  await expect(
    page.locator("dialog[open] [data-pack-term-clear]"),
  ).toBeVisible();

  // The booster only Draft Onslaught has: the campaign does not know it, so the client lists its cards itself.
  await page.keyboard.press("Escape");
  await page.locator("#collection-search").fill("Court of the Hourfae");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .locator('[data-do="collection-item"][data-id="CUSTOM-HOURFAE-COURT"]')
    .click();
  await expect(
    page.locator('dialog[open] .cardgrid [data-inspect="190000500"]'),
  ).toBeVisible();
});
