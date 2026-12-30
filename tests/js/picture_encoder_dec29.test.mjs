// The worker that compresses drawn card pictures (picture-encoder-worker.js): it always answers, so no card waits forever.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const PICTURE = { id: 3, type: "image/jpeg", quality: 0.85 };
let answers, bitmap;
beforeEach(async () => {
  vi.resetModules();
  answers = [];
  bitmap = { width: 432, height: 630, close: vi.fn() };
  vi.stubGlobal("self", { postMessage: (answer) => answers.push(answer) });
  await import("../../android/web/src/cosmetics/picture-encoder-worker.js");
});
afterEach(() => vi.unstubAllGlobals());

it("answers with the compressed picture and frees the drawn one", async () => {
  const convertToBlob = vi.fn(async () => "jpeg");
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ drawImage() {} });
      convertToBlob = convertToBlob;
    },
  );
  await self.onmessage({ data: { ...PICTURE, bitmap } });
  expect(answers).toEqual([{ id: 3, blob: "jpeg" }]);
  expect(convertToBlob).toHaveBeenCalledWith({
    type: "image/jpeg",
    quality: 0.85,
  });
  expect(bitmap.close).toHaveBeenCalled();
});

it("answers without a picture where the browser cannot compress in a worker", async () => {
  vi.stubGlobal("OffscreenCanvas", undefined);
  await self.onmessage({ data: { ...PICTURE, bitmap } });
  expect(answers).toEqual([{ id: 3, blob: undefined }]);
  expect(bitmap.close).toHaveBeenCalled();
});
