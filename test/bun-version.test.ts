import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

/**
 * #190: the mutation job mutates nothing on a change that leaves src/ alone, so
 * a Bun too old for the Stryker runner stayed green until one didn't.
 */
const root = new URL("..", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const { engines } = JSON.parse(read("node_modules/@hughescr/stryker-bun-runner/package.json"));

const pins = readdirSync(new URL(".github/workflows", root)).flatMap((file) =>
  [...read(`.github/workflows/${file}`).matchAll(/bun-version: *"?([\d.]+)/g)].map(
    ([, version]) => ({ file, version: version as string }),
  ),
);

test("every workflow's Bun is new enough for the Stryker runner", () => {
  expect(pins.length).toBeGreaterThan(0);
  expect(pins.filter(({ version }) => !Bun.semver.satisfies(version, engines.bun))).toEqual([]);
});
