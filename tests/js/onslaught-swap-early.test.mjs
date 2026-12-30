// Swapping a side out and straight back changes nothing (first half of the seeds). Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import { expectSwapsChangeNothing } from "./onslaught-swap.mjs";
import { engine } from "./onslaught-script.mjs";

describe.skipIf(!engine)(
  "swapping a whole player out and straight back in",
  () => {
    it("changes neither the state nor the rest of the duel", () => {
      expectSwapsChangeNothing(1, 20);
    }, 120000);
  },
);
