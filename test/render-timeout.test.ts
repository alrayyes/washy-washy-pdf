import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

/**
 * #193, #197: a real render takes about a second alone and several beside a
 * build, which is enough to pass bun's 5 s default. setDefaultTimeout holds
 * only for the file that calls it (a preload or bunfig.toml can't set it for
 * all of them), so this checks that each rendering file does.
 */
const dir = new URL(".", import.meta.url);
const RENDERS = /import \{[^}]*\brender(?:Print|Phone|Card)\b[^}]*\} from "\.\.\/src\/render"/;

const rendering = readdirSync(dir)
  .filter((file) => file.endsWith(".test.ts"))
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
