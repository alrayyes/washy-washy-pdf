import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { unneededOverrides } from "./overrides";

const roots: string[] = [];

/** A throwaway project: a root manifest plus the packages found in node_modules. */
function project(
  overrides: Record<string, string>,
  devDependencies: Record<string, string>,
  installed: Record<string, Record<string, string>>,
): string {
  const root = mkdtempSync(join(tmpdir(), "overrides-"));
  roots.push(root);
  writeFileSync(join(root, "package.json"), JSON.stringify({ overrides, devDependencies }));
  for (const [name, dependencies] of Object.entries(installed)) {
    const dir = join(root, "node_modules", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ name, version: "1.0.0", dependencies }),
    );
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("unneededOverrides", () => {
  test("keeps an override while a package still asks for a range it excludes", () => {
    const root = project(
      { minimatch: "$minimatch" },
      { minimatch: "11.0.10" },
      { typedoc: { minimatch: "^10.2.5" } },
    );

    expect(unneededOverrides(root)).toEqual([]);
  });

  test("flags an override once every package asks for a range that accepts it", () => {
    const root = project(
      { minimatch: "$minimatch" },
      { minimatch: "11.0.10" },
      { typedoc: { minimatch: "^11.0.1" }, stryker: { minimatch: "~11.0.9" } },
    );

    expect(unneededOverrides(root)).toEqual([{ name: "minimatch", version: "11.0.10" }]);
  });

  test("sees a package nested under another one", () => {
    const root = project({ qs: "$qs" }, { qs: "6.17.1" }, { "typed-rest-client": {} });
    const nested = join(root, "node_modules", "typed-rest-client", "node_modules", "inner");
    mkdirSync(nested, { recursive: true });
    writeFileSync(
      join(nested, "package.json"),
      JSON.stringify({ name: "inner", dependencies: { qs: "6.15.1" } }),
    );

    expect(unneededOverrides(root)).toEqual([]);
  });

  test("reads a scoped package", () => {
    const root = project({ qs: "$qs" }, { qs: "6.17.1" }, { "@scope/tool": { qs: "6.15.1" } });

    expect(unneededOverrides(root)).toEqual([]);
  });

  test("flags an override nothing installed asks for at all", () => {
    const root = project({ qs: "$qs" }, { qs: "6.17.1" }, { other: { left: "^1.0.0" } });

    expect(unneededOverrides(root)).toEqual([{ name: "qs", version: "6.17.1" }]);
  });

  test("leaves out an override it's told is permanent", () => {
    const root = project({ katex: "$katex" }, { katex: "0.19.1" }, { math: { katex: "^0.16.0" } });

    expect(unneededOverrides(root, ["katex"])).toEqual([]);
  });

  test("keeps an override while a package asks for something that isn't a semver range", () => {
    // Bun.semver.satisfies says yes to all of these, so they have to be told apart first.
    for (const range of [
      "npm:minimatch@^10",
      "github:a/b",
      "file:../x",
      "workspace:*",
      "latest",
      "next",
      "garbage",
      "",
    ]) {
      const root = project(
        { minimatch: "$minimatch" },
        { minimatch: "11.0.10" },
        { tool: { minimatch: range } },
      );

      expect(unneededOverrides(root)).toEqual([]);
    }
  });

  test("reads a range with operators and alternatives as semver", () => {
    for (const range of ["~11.0.9", "^11.0.1", "11.x", "*", ">=11 <12", "^10 || ^11"]) {
      const root = project(
        { minimatch: "$minimatch" },
        { minimatch: "11.0.10" },
        { tool: { minimatch: range } },
      );

      expect(unneededOverrides(root)).toEqual([{ name: "minimatch", version: "11.0.10" }]);
    }
  });

  test("says nothing before dependencies are installed", () => {
    const root = mkdtempSync(join(tmpdir(), "overrides-"));
    roots.push(root);
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ overrides: { qs: "$qs" }, devDependencies: { qs: "6.17.1" } }),
    );

    expect(unneededOverrides(root)).toEqual([]);
  });

  test("ignores an override that pins a literal version", () => {
    const root = project({ "@react-pdf/font": "4.0.11" }, {}, {});

    expect(unneededOverrides(root)).toEqual([]);
  });
});

describe("this repository's overrides", () => {
  // katex is permanent: micromark-extension-math, which markdownlint reaches, asks
  // for ^0.16.0 and its maintainers won't prioritise a change
  // (https://github.com/micromark/micromark-extension-math/issues/16).
  const permanent = ["katex"];

  test("are each still needed", () => {
    const root = fileURLToPath(new URL("..", import.meta.url));

    // Failing here means a bump (typedoc, Stryker or markdownlint) now asks for a
    // range the override already satisfies. Delete the override and the matching
    // devDependency, plus the typedoc patch and test/typedoc-glob.test.ts if the
    // minimatch one was the last reason for them, and run `bun audit`.
    expect(unneededOverrides(root, permanent)).toEqual([]);
  });
});
