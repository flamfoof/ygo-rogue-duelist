// Mod card pictures on the second screen (Discord, 2027-01-01).
import { expect, it, vi } from "vitest";
import { createThumbnails } from "../../android/web/src/dual-screen/card-thumbnails.js";

it("draws a mod's picture once and leaves the game's own pictures alone", async () => {
  const draw = vi.fn(async (src) => `data:image/webp;base64,${src.length}`);
  const thumbnail = createThumbnails(draw);
  expect(thumbnail("assets/cards/1.jpg")).toBe("");
  expect(thumbnail("blob:game/1")).toBe("");
  await Promise.resolve();
  expect(thumbnail("blob:game/1")).toMatch(/^data:image\/webp;base64,/);
  expect(draw).toHaveBeenCalledTimes(1);
});

it("keeps working when a picture is broken", async () => {
  const thumbnail = createThumbnails(() => Promise.reject(new Error("broken")));
  thumbnail("blob:game/2");
  await Promise.resolve();
  expect(thumbnail("blob:game/2")).toBe("");
});
