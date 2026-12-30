// The block editor draws a category's blocks in parts (mod-maker/block-flyout.js): every block comes once and in order,
// the gaps stay, and nothing is drawn while the list is closed. Blockly's own flyout needs a page, so a small one stands in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const VIEW_HEIGHT = 400;
const BLOCK_HEIGHT = 50;
let frames, flyout;

// The parts of Blockly's VerticalFlyout the Maker's flyout builds on.
class FakeFlyout {
  contents = [];
  visible = false;
  scrollTop = 0;
  listeners = [];
  workspace = {
    addChangeListener: (listener) => this.listeners.push(listener),
    setResizesEnabled() {},
    getMetricsManager: () => ({
      getViewMetrics: () => ({ top: this.scrollTop, height: VIEW_HEIGHT }),
      getContentMetrics: () => ({
        top: 0,
        height: this.blocks().length * BLOCK_HEIGHT,
      }),
    }),
  };
  init() {}
  dispose() {}
  reflow() {}
  updateAriaContext() {}
  getWorkspace() {
    return this.workspace;
  }
  isVisible() {
    return this.visible;
  }
  getContents() {
    return this.contents;
  }
  setContents(contents) {
    this.contents = contents;
  }
  clearOldBlocks() {
    this.contents = [];
  }
  createFlyoutInfo(items) {
    return [...items];
  }
  show(items) {
    this.clearOldBlocks();
    this.visible = true;
    this.setContents(this.createFlyoutInfo(items));
  }
  blocks() {
    return this.contents.filter((item) => item.kind === "block");
  }
}
const blockly = {
  VerticalFlyout: FakeFlyout,
  Events: {
    VIEWPORT_CHANGE: "viewport_change",
    getRecordUndo: () => true,
    setRecordUndo() {},
  },
  renderManagement: { triggerQueuedRenders() {} },
};
const items = (count) =>
  Array.from({ length: count }, (_, n) => ({ kind: "block", n }));
const runFrames = () => {
  while (frames.length) frames.shift()();
};
const scrollTo = (top) => {
  flyout.scrollTop = top;
  for (const listener of flyout.listeners)
    listener({ type: "viewport_change" });
  runFrames();
};

beforeEach(async () => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (run) => frames.push(run));
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
  const { partsFlyout } = await import("../../mod-maker/block-flyout.js");
  flyout = new (partsFlyout(blockly))();
  flyout.init({});
});
afterEach(() => vi.unstubAllGlobals());

describe("the block list drawn in parts", () => {
  it("fills the visible part, then draws the rest while scrolling, each block once and in order", () => {
    flyout.show(items(100));
    expect(flyout.blocks().length).toBeLessThan(10);
    runFrames();
    const drawn = flyout.blocks().length;
    expect(drawn * BLOCK_HEIGHT).toBeGreaterThan(VIEW_HEIGHT);
    expect(drawn).toBeLessThan(30);
    for (let top = 0; top < 100 * BLOCK_HEIGHT; top += VIEW_HEIGHT)
      scrollTo(top);
    expect(flyout.blocks().map((item) => item.n)).toEqual(
      items(100).map((item) => item.n),
    );
  });
  it("starts each later part with a separator, so the gap stays", () => {
    flyout.show(items(20));
    const first = flyout.getContents().length;
    runFrames();
    expect(flyout.getContents()[first]).toEqual({ kind: "sep" });
  });
  it("draws nothing after the list closes, and nothing of the old list in a new one", () => {
    flyout.show(items(100));
    flyout.visible = false;
    const drawn = flyout.blocks().length;
    runFrames();
    expect(flyout.blocks()).toHaveLength(drawn);
    flyout.show([{ kind: "block", n: "new" }]);
    runFrames();
    expect(flyout.blocks()).toEqual([{ kind: "block", n: "new" }]);
  });
});
