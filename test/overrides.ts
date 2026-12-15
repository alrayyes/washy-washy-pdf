import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Manifest = {
  overrides?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

function readManifest(dir: string): Manifest {
  return JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
}

function* packageAt(dir: string): Generator<Manifest> {
  if (!existsSync(join(dir, "package.json"))) return;
  yield readManifest(dir);
  yield* installedManifests(join(dir, "node_modules"));
}

/**
 * Every package under a node_modules folder, nested copies and scopes included.
 * Dot folders are skipped, which fits Bun's default hoisted layout; the isolated
 * linker keeps packages under `.bun`, so this would see only the top level there.
 */
function* installedManifests(nodeModules: string): Generator<Manifest> {
  if (!existsSync(nodeModules)) return;
  for (const entry of readdirSync(nodeModules)) {
    if (entry.startsWith(".")) continue;
    const dir = join(nodeModules, entry);
    if (entry.startsWith("@")) {
      for (const scoped of readdirSync(dir)) yield* packageAt(join(dir, scoped));
    } else {
      yield* packageAt(dir);
    }
  }
}

/**
 * Bun.semver.satisfies answers true for anything it can't parse (`npm:` aliases,
 * git URLs, `workspace:*`, `latest`), so only a plain range counts as one.
 * Anything else is treated as excluding the pinned version: the override stays.
 */
function acceptsVersion(range: string, version: string): boolean {
  return /^[\s\d.xX*^~<>=|v-]+$/.test(range) && Bun.semver.satisfies(version, range);
}

export type UnneededOverride = { name: string; version: string };

/**
 * The `$name` overrides in `root`'s package.json that no longer do anything.
 * An override earns its place while some installed package asks for a range
 * that excludes the version it forces. Once every package asks for a range that
 * accepts it, a plain install picks that version unaided. `permanent` names
 * overrides to leave out because upstream isn't going to change.
 */
export function unneededOverrides(root: string, permanent: string[] = []): UnneededOverride[] {
  const manifest = readManifest(root);
  const pinned = { ...manifest.dependencies, ...manifest.devDependencies };
  // Nothing installed yet means nothing to compare, not that every override is spare.
  if (!existsSync(join(root, "node_modules"))) return [];
  const installed = [...installedManifests(join(root, "node_modules"))];
  const unneeded: UnneededOverride[] = [];

  for (const [name, value] of Object.entries(manifest.overrides ?? {})) {
    if (permanent.includes(name) || !value.startsWith("$")) continue;
    const version = pinned[value.slice(1)];
    if (version === undefined) continue;

    const excluded = installed.some((pkg) => {
      const range = pkg.dependencies?.[name] ?? pkg.optionalDependencies?.[name];
      return range !== undefined && !acceptsVersion(range, version);
    });
    if (!excluded) unneeded.push({ name, version });
  }
  return unneeded;
}
