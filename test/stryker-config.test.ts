import { describe, expect, test } from "bun:test";
import config from "../stryker.config.mjs";

// Stryker works out each mutant's time limit from the time it attributes to
// tests, which misses nearly all of this suite's synchronous rendering. With
// the default headroom, a mutant that no test catches ran out of time before
// it could survive, and a timeout counts as detected (#198).
describe("mutation time limits", () => {
  test("give a mutant a minute beyond the measured time", () => {
    expect(config.timeoutMS ?? 5_000).toBeGreaterThanOrEqual(60_000);
  });
});
