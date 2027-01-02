// HD card art (Settings > Display in the installed apps): the window's texts for each state, the requests to the app,
// and when a large card gets its HD picture.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const drawTranslatedCard = vi.fn(async () => null);
vi.mock("../../android/web/src/cards/localized-cards.js", () => ({
  drawTranslatedCard: (...given) => drawTranslatedCard(...given),
}));

const MANIFEST = {
  tag: "hd-card-art-v1",
  packs: [
    { name: "hd-cards-001.zip", bytes: 3000, sha256: "a", ids: [1, 2] },
    { name: "hd-cards-002.zip", bytes: 1000, sha256: "b", ids: [3, 4, 5] },
  ],
};
const BASE = "https://pictures.test/";
const answer = (given) => ({
  base: BASE,
  free: 1e9,
  packs: [],
  running: false,
  pack: null,
  received: 0,
  error: null,
  ...given,
});

let art, view, app, html, pictures;

// A page of image tags, as far as hd-card-art.js looks at one.
function fakeImage(id, src) {
  const attributes = { "data-large-card": String(id), src };
  return {
    getAttribute: (name) => attributes[name],
    set src(value) {
      attributes.src = value;
    },
  };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(async () => {
  vi.resetModules();
  drawTranslatedCard.mockClear();
  html = new Set();
  pictures = [];
  vi.stubGlobal("document", {
    documentElement: { classList: { contains: (name) => html.has(name) } },
    querySelectorAll: () => pictures,
    querySelector: () => null,
  });
  vi.stubGlobal("navigator", { deviceMemory: 8 });
  vi.stubGlobal(
    "Image",
    class {
      decode() {
        return this.src.endsWith("/2.webp")
          ? Promise.reject(Error("missing"))
          : Promise.resolve();
      }
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => MANIFEST })),
  );
  app = { hdCardArt: vi.fn(async () => answer()) };
  vi.stubGlobal("ShadowDesktop", app);
  art = await import("../../android/web/src/cards/hd-card-art.js");
  view = await import("../../android/web/src/cards/hd-card-art-window.js");
  view.setupHdCardArtWindow({
    btn: (label, action, extra = "") =>
      `<button data-do="${action}" ${extra}>${label}</button>`,
    size: (bytes) => `${bytes} B`,
    dialog: vi.fn(),
    toast: vi.fn(),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("where it is offered", () => {
  it("shows no Settings row and asks nothing in the browser version", () => {
    vi.stubGlobal("ShadowDesktop", undefined);
    expect(view.hdCardArtSetting()).toBe("");
    art.showHdPictures({ querySelectorAll: () => [fakeImage(1, "x")] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows no Settings row in an app version without the download", () => {
    vi.stubGlobal("ShadowDesktop", { platform: "linux" });
    expect(view.hdCardArtSetting()).toBe("");
  });

  it("shows the row in the desktop apps and in Android's", () => {
    expect(view.hdCardArtSetting()).toContain("hd-card-art-open");
    vi.stubGlobal("ShadowDesktop", undefined);
    vi.stubGlobal("ShadowNative", { hdCardArt: () => "{}" });
    expect(view.hdCardArtSetting()).toContain("hd-card-art-open");
  });
});

describe("requests to the app", () => {
  it("asks only for the packs that are missing", async () => {
    app.hdCardArt.mockResolvedValue(answer({ packs: ["hd-cards-001.zip"] }));
    await art.startHdCardArt();
    const [op, data] = app.hdCardArt.mock.lastCall;
    expect(op).toBe("start");
    expect(JSON.parse(data)).toEqual({
      tag: "hd-card-art-v1",
      packs: [{ name: "hd-cards-002.zip", bytes: 1000, sha256: "b" }],
    });
  });

  it("reads Android's JSON text and counts a pack that is half there", async () => {
    vi.stubGlobal("ShadowDesktop", undefined);
    vi.stubGlobal("ShadowNative", {
      hdCardArt: () =>
        JSON.stringify(
          answer({
            packs: ["hd-cards-002.zip"],
            pack: "hd-cards-001.zip",
            received: 1500,
          }),
        ),
    });
    expect(await art.readHdCardArt()).toMatchObject({
      cards: 5,
      bytes: 4000,
      doneCards: 4,
      doneBytes: 2500,
      complete: false,
    });
  });
});

describe("the window", () => {
  const status = (given) => ({
    running: false,
    error: "",
    free: 1e9,
    cards: 5,
    bytes: 4000,
    doneCards: 0,
    doneBytes: 0,
    largestPack: 3000,
    complete: false,
    ...given,
  });

  it("names the size and the free space before a download", () => {
    const markup = view.hdCardArtMarkup(status());
    expect(markup).toContain("<dd>4000 B</dd>");
    expect(markup).toContain("<dd>1000000000 B</dd>");
    expect(markup).toMatch(/hd-card-art-start" >Download/);
    expect(markup).not.toContain("Wi-Fi");
  });

  it("recommends Wi-Fi on Android only", () => {
    vi.stubGlobal("ShadowNative", {});
    expect(view.hdCardArtMarkup(status())).not.toContain("Wi-Fi");
    vi.stubGlobal("ShadowDesktop", undefined);
    expect(view.hdCardArtMarkup(status())).toContain("Wi-Fi");
  });

  it("does not start without enough space", () => {
    const markup = view.hdCardArtMarkup(status({ free: 5000 }));
    expect(markup).toContain("not enough free space");
    expect(markup).toMatch(/hd-card-art-start" disabled/);
  });

  it("shows progress with Pause while it runs, and Continue after an error", () => {
    const running = status({ running: true, doneCards: 2, doneBytes: 3000 });
    expect(view.hdCardArtMarkup(running)).toContain("2 of 5 cards");
    expect(view.hdCardArtMarkup(running)).toContain("hd-card-art-pause");
    const stopped = view.hdCardArtMarkup(status({ error: "offline" }));
    expect(stopped).toContain("connection was lost");
    expect(stopped).toMatch(/hd-card-art-start" >Continue/);
  });

  it("offers only Delete once everything is there", () => {
    const markup = view.hdCardArtMarkup(
      status({ complete: true, doneCards: 5, doneBytes: 4000 }),
    );
    expect(markup).toContain("hd-card-art-ask");
    expect(markup).not.toContain("hd-card-art-start");
  });

  it("offers no download where the small pictures stay", () => {
    const markup = view.hdCardArtMarkup(status(), "compatibility");
    expect(markup).toContain("Compatibility Mode is on");
    expect(markup).not.toContain("hd-card-art-start");
  });
});

describe("a card shown large", () => {
  const show = async (id, language = "en", usesScan = () => true) => {
    app.hdCardArt.mockResolvedValue(answer({ packs: ["hd-cards-001.zip"] }));
    art.setupHdCardArt({ usesScan, language: () => language, shown: String });
    const image = fakeImage(id, "small");
    pictures = [image];
    art.showHdPictures({ querySelectorAll: () => pictures });
    await settled();
    return image.getAttribute("src");
  };

  it("gets its HD picture, and at once the next time", async () => {
    expect(await show(1)).toBe(`${BASE}1.webp`);
    expect(art.largePicture(1, "small")).toBe(`${BASE}1.webp`);
  });

  it("keeps the small one without an HD version or when it cannot be read", async () => {
    expect(await show(3)).toBe("small");
    expect(await show(2)).toBe("small");
  });

  it("keeps a picture of its own, and all in Compatibility Mode", async () => {
    expect(await show(1, "en", () => false)).toBe("small");
    html.add("compatibility-mode");
    expect(await show(1)).toBe("small");
    vi.stubGlobal("navigator", { deviceMemory: 2 });
    html.clear();
    expect(await show(1)).toBe("small");
  });

  it("draws the player's language over it after a moment", async () => {
    vi.stubGlobal("URL", { createObjectURL: () => "blob:french" });
    drawTranslatedCard.mockResolvedValue({});
    expect(await show(1, "fr")).toBe("small");
    await vi.waitFor(() =>
      expect(pictures[0].getAttribute("src")).toBe("blob:french"),
    );
  });
});
