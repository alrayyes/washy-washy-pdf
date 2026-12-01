import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const workflow = Bun.YAML.parse(
  readFileSync(new URL("../.github/workflows/dependabot-auto-merge.yml", import.meta.url), "utf8"),
) as {
  jobs: Record<string, { steps: { env?: Record<string, string> }[] }>;
};
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

/**
 * A merge armed with GITHUB_TOKEN starts no workflow run, so main would go
 * unchecked and a fix: bump unreleased (#158, #211). With no fallback, gh fails on
 * an empty secret and nothing merges.
 */
test("a Dependabot merge is armed with RELEASE_TOKEN and no fallback", () => {
  const tokens = steps.flatMap((step) => step.env?.GH_TOKEN ?? []);
  expect(tokens).toEqual(["${{ secrets.RELEASE_TOKEN }}"]);
});

// Either key would skip the merge or hide that it failed.
test("no step is skipped and its failure counts", () => {
  for (const part of [...Object.values(workflow.jobs), ...steps]) {
    expect(part).not.toHaveProperty("continue-on-error");
  }
  expect(steps.filter((step) => "if" in step)).toEqual([]);
});
