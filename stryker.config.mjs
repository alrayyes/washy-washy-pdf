// @stryker-mutator/core has no official Bun runner yet (open upstream
// request, stryker-mutator/stryker-js#5424). `@hughescr/stryker-bun-runner`
// is chosen over `stryker-mutator-bun-runner` (npm's `latest` is 0.4.0,
// published 2025-07-07, peer-pinned to `@stryker-mutator/core ^9.0.0`, reads
// stalled) and over falling back to `@stryker-mutator/jest-runner` (this
// repo's suite imports from "bun:test", which doesn't exist outside the Bun
// runtime — running it under real Jest isn't a drop-in swap). See
// washy-washy-pdf#89 for the full evaluation.
/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  // Stryker's default plugin glob is "@stryker-mutator/*" — the bun runner
  // lives outside that scope, so it has to be named explicitly.
  plugins: ["@hughescr/stryker-bun-runner"],
  testRunner: "bun",
  coverageAnalysis: "perTest",
  mutate: ["src/**/*.ts", "src/**/*.tsx"],
  // A mutant's limit is Stryker's measured test time times `timeoutFactor`,
  // plus its overhead, plus this. The measurement misses nearly all of this
  // suite's synchronous rendering (202 tests: 3 to 5s "net" inside a run of
  // about 50s), so with the default 5s a mutant that no test catches timed out
  // before it could survive, and Stryker counts a timeout as detected (#198).
  timeoutMS: 60_000,
  bun: {
    // `bun.timeout` bounds the dry run only (mutant runs follow the limit
    // above). It covers the *entire* `bun test` subprocess, not one test, and
    // the runner forces `--concurrency=1` for reliable coverage correlation,
    // so the dry run pays this suite's full serial wall-clock. The 10s default
    // timed it out outright on this machine.
    timeout: 120_000,
  },
  thresholds: {
    high: 100,
    low: 100,
    break: 100,
  },
  reporters: ["html", "clear-text", "progress"],
};
