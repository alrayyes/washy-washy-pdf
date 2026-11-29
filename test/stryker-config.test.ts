import { describe, expect, test } from "bun:test";
import config from "../stryker.config.mjs";

// Stryker works out each mutant's time limit from the time it attributes to
// tests, which misses nearly all of this suite's synchronous rendering. With
// the default headroom, a mutant that no test catches ran out of time before
// it could survive, and a timeout counts as detected (#198).
describe("mutation time limits", () => {
  const timeoutMS = config.timeoutMS ?? 5_000;

  test("give a mutant a minute beyond the measured time", () => {
    expect(timeoutMS).toBeGreaterThanOrEqual(60_000);
  });

  // `bun.timeout` caps the whole `bun test` process, whatever Stryker allows.
  test("are not cut short by the runner's own cap", () => {
    expect((config.bun as { timeout: number }).timeout).toBeGreaterThanOrEqual(300_000);
  });
});
