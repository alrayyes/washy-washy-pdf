import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = Bun.YAML.parse(
  readFileSync(new URL("../.github/workflows/dependabot-auto-merge.yml", import.meta.url), "utf8"),
) as {
  on: string;
  permissions: Record<string, string>;
  env?: Record<string, string>;
  jobs: Record<
    string,
    {
      env?: Record<string, string>;
      steps: { uses?: string; run: string; env?: Record<string, string> }[];
    }
  >;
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

test("the job grants GITHUB_TOKEN nothing", () => {
  expect(workflow.permissions).toEqual({});
  for (const job of Object.values(workflow.jobs)) {
    expect(job).not.toHaveProperty("permissions");
  }
});

// gh reads GITHUB_TOKEN when GH_TOKEN is empty, so an entry anywhere is a fallback.
test("no env offers gh another token", () => {
  for (const part of [workflow, ...Object.values(workflow.jobs), ...steps]) {
    expect(part.env ?? {}).not.toHaveProperty("GITHUB_TOKEN");
  }
});

test("a failed merge command fails the step", () => {
  const bin = mkdtempSync(join(tmpdir(), "gh-stub-"));
  writeFileSync(join(bin, "gh"), "#!/bin/sh\nexit 4\n", { mode: 0o755 });
  const result = Bun.spawnSync(["bash", "-e", "-c", steps.at(-1)?.run ?? ""], {
    env: { PATH: `${bin}:${process.env.PATH}`, PR_TITLE: "ci: bump x", PR_URL: "x" },
  });
  rmSync(bin, { recursive: true });
  expect(result.exitCode).toBe(4);
});

// The trigger decides which secret store is read, and it runs with the token in
// reach, so no step may check out or run anyone else's code.
test("the job holding the token runs on pull_request and uses no action", () => {
  expect(workflow.on).toBe("pull_request");
  expect(steps.filter((step) => step.uses)).toEqual([]);
});
