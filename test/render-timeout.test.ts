import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

/**
 * #193, #197: a real render takes about a second alone and several beside a
 * build, which is enough to pass bun's 5 s default. setDefaultTimeout holds
 * only for the file that calls it (a preload or bunfig.toml can't set it for
 * all of them), so this checks that each rendering file does.
 */
const dir = new URL(".", import.meta.url);
// Anything that renders for real, whether it comes from src/, the built
// package or react-pdf itself.
const RENDERS =
  /import \{[^}]*\b(?:render(?:Print|Phone|Card)|fittingDensity|pdf)\b[^}]*\} from "(?:\.\.\/(?:src|dist)(?:\/[\w.-]+)?|@react-pdf\/renderer)"/;

const rendering = readdirSync(dir)
  .filter((file) => /\.(?:test|smoke)\.ts$/.test(file))
  .map((file) => ({ file, source: readFileSync(new URL(file, dir), "utf8") }))
  .filter(({ source }) => RENDERS.test(source));

test("every test file that renders a PDF raises its default timeout", () => {
  expect(rendering.length).toBeGreaterThan(0);
  expect(
    rendering
      .filter(({ source }) => !source.includes("\nsetDefaultTimeout(RENDER_TIMEOUT);\n"))
      .map(({ file }) => file),
  ).toEqual([]);
});
