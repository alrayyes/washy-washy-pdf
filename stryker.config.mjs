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
  bun: {
    // `bun.timeout`'s default (10s) covers the *entire* `bun test`
    // subprocess, not one test — and the runner forces `--concurrency=1`
    // for reliable coverage correlation, so a dry run pays this suite's
    // full serial wall-clock (real @react-pdf/renderer + pdf-lib rendering
    // across every test file), not the ~40s a normal parallel `bun test`
    // takes. Confirmed live: the default timed out the dry run outright
    // (`Dry run timed out`) on this machine under ordinary load. Generous
    // rather than tuned tight, since a mutant run pays this same ceiling.
    timeout: 120_000,
  },
  thresholds: {
    high: 100,
    low: 100,
    break: 100,
  },
  reporters: ["html", "clear-text", "progress"],
};
