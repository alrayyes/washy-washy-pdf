import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * rules/dependencies.md: a pull request fails only on the advisories it
 * introduces, and a scan of main keeps one ticket for the rest. Neither takes
 * an ignore list, since an ignore hides a finding from the only place that
 * tracks it.
 */
const dir = new URL("../.github/workflows/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, dir), "utf8");

type Step = { uses?: string; run?: string; with?: Record<string, string> };
type Job = { if?: string; permissions?: Record<string, string>; steps: Step[] };
const parse = (name: string) =>
  Bun.YAML.parse(read(name)) as {
    on: Record<string, { branches?: string[]; paths?: string[] }>;
    jobs: Record<string, Job>;
  };

const advisoryScan = (s: Step) => /^alrayyes\/advisory-scan@[0-9a-f]{40}$/.test(s.uses ?? "");

test("no workflow ignores an advisory", () => {
  for (const name of readdirSync(dir)) expect(read(name), name).not.toMatch(/--ignore[= ]/);
});

test("the audit job gates on what the change introduces", () => {
  const audit = parse("check.yml").jobs.audit;
  const gate = audit?.steps.filter(advisoryScan) ?? [];
  expect(gate).toHaveLength(1);
  expect(gate[0]?.with?.mode).toBe("gate");
  expect(gate[0]?.with?.command).toBe("bun audit");
  expect(audit?.steps.some((s) => s.run?.includes("git diff --name-only"))).toBe(true);
});

test("a scan of main keeps the advisory ticket, daily, on lockfile pushes and on dispatch", () => {
  const scan = parse("advisory-scan.yml");
  expect(scan.on.schedule).toHaveLength(1);
  expect(scan.on.push?.branches).toEqual(["main"]);
  expect(scan.on.push?.paths).toEqual(expect.arrayContaining(["package.json", "bun.lock"]));
  expect("workflow_dispatch" in scan.on).toBe(true);
  expect("pull_request" in scan.on).toBe(false);
  const job = Object.values(scan.jobs)[0];
  expect(job?.permissions).toEqual({ contents: "read", issues: "write" });
  const step = job?.steps.find(advisoryScan);
  expect(step?.with?.mode).toBe("scan");
  expect(step?.with?.command).toBe("bun audit");
});

// Runs the step that diffs the pull request, as GitHub would, against a stub git.
function runDiffStep(git: string, cwd = new URL("..", import.meta.url).pathname) {
  const step: { run?: string; shell?: string } | undefined = parse(
    "check.yml",
  ).jobs.audit?.steps.find((s) => s.run?.includes("git diff"));
  const dir = mkdtempSync(join(tmpdir(), "diff-step-"));
  writeFileSync(join(dir, "git"), `#!/bin/sh\n${git}\n`, { mode: 0o755 });
  const output = join(dir, "output");
  writeFileSync(output, "");
  // GitHub's default shell is `bash -e`; `shell: bash` adds `-o pipefail`.
  const flags = step?.shell === "bash" ? ["-eo", "pipefail"] : ["-e"];
  const script = (step?.run ?? "exit 127")
    .replace(/\$\{\{ github\.event_name \}\}/g, "pull_request")
    .replace(/\$\{\{[^}]*\}\}/g, "base");
  const { exitCode } = Bun.spawnSync(["bash", ...flags, "-c", script], {
    cwd,
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      EVENT: "pull_request",
      BASE: "base",
      GITHUB_OUTPUT: output,
    },
  });
  return { exitCode, output: readFileSync(output, "utf8") };
}

// In a pipe, or in an `if`, a failed diff reads as "nothing changed" and the
// checks it gates are skipped, which GitHub counts as a pass.
test("a failed git diff fails the step", () => {
  expect(runDiffStep('[ "$1" != diff ]').exitCode).not.toBe(0);
});

test("the step still reads the diff", () => {
  const changed = runDiffStep('[ "$1" != diff ] || echo package.json');
  expect(changed.exitCode).toBe(0);
  expect(changed.output).toContain("deps=true");
  const unrelated = runDiffStep('[ "$1" != diff ] || echo README.md');
  expect(unrelated.exitCode).toBe(0);
  expect(unrelated.output).not.toContain("deps=true");
});
