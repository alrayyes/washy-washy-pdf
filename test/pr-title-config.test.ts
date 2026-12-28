import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Dependabot writes its own group titles and they often pass 100 characters.
// Only its pull requests get the config without that limit.
const root = fileURLToPath(new URL("..", import.meta.url));
const { jobs } = Bun.YAML.parse(
  readFileSync(new URL("../.github/workflows/pr-title.yml", import.meta.url), "utf8"),
) as {
  jobs: Record<
    string,
    { if?: string; steps: { name?: string; run?: string; env?: Record<string, string> }[] }
  >;
};
const step = jobs["pr-title"]?.steps.find((s) => s.name === "Lint the pull request title");

const long =
  "ci(deps): bump googleapis/release-please-action from 5.0.3 to 5.0.4 in the actions group across 1 directory";

function accepts(config: string, title: string) {
  return Bun.spawnSync(["bunx", "--bun", "commitlint", "--config", config], {
    cwd: root,
    stdin: Buffer.from(`${title}\n`),
  }).success;
}

test("the title job runs for Dependabot and picks its config by author", () => {
  expect(jobs["pr-title"]?.if).toBeUndefined();
  expect(step?.env?.CONFIG).toBe(
    `\${{ github.event.pull_request.user.login == 'dependabot[bot]' && '.commitlintrc.dependabot.json' || 'commitlint.config.js' }}`,
  );
  expect(step?.run).toContain('commitlint --config "$CONFIG"');
});

test("only Dependabot's config lets a title past 100 characters", () => {
  expect(accepts(".commitlintrc.dependabot.json", long)).toBe(true);
  expect(accepts("commitlint.config.js", long)).toBe(false);
});

test("Dependabot's title still has to be a Conventional Commit", () => {
  expect(accepts(".commitlintrc.dependabot.json", "Bump a thing")).toBe(false);
});
