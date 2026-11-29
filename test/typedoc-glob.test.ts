import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

/**
 * The minimatch override is a major TypeDoc doesn't declare. 11.x removed the
 * matcher TypeDoc 0.28 calls while walking directories, which only a glob entry
 * point reaches, so `bun run docs` alone stays green. patches/ carries the fix
 * from TypeStrong/typedoc#3151.
 */
test("TypeDoc expands a glob entry point", async () => {
  const run = Bun.spawn(
    [
      "bun",
      "x",
      "typedoc",
      "--entryPoints",
      "src/**/index.ts",
      "--emit",
      "none",
      // The test files import dist/, which may not be built, or is being rebuilt.
      "--skipErrorChecking",
    ],
    { cwd: fileURLToPath(new URL("..", import.meta.url)), stdout: "pipe", stderr: "pipe" },
  );
  const output = (await new Response(run.stdout).text()) + (await new Response(run.stderr).text());

  expect(output).not.toContain("TypeError");
  expect(await run.exited).toBe(0);
}, 60_000);
