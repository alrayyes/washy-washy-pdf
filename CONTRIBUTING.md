# Contributing

The [README](README.md) is for whoever installs this package. This file is for
whoever changes it.

This package draws the PDFs `washy-washy-cli` generates, and the web app
previews — the `@react-pdf/renderer` components and the layout-fitting logic,
split out so either can depend on just the rendering layer.

## Layout

Everything that ships is under `src/`, one concern per file:

- `render.ts` — the public `render*` functions: sanitize, measure, bisect,
  return bytes. The only place that calls `sanitizeInstructions` or asks
  `react-pdf` for a page count.
- `documents.tsx` — the `<Document>`/`<Page>` trees themselves: `Card`,
  `IronCard`, `Loads`, `Legend`, and the four exported `*Document` wrappers
  around them.
- `components.tsx` — the smaller pieces `documents.tsx` composes: the dial
  drawings, chips, and panels.
- `appliances.ts` — `ApplianceContext`, the one piece of React state in the
  package: the `Machine` a tree is rendering against, handed down instead of
  imported, so two charts for two machines can render in the same process.
- `theme.ts` — every colour, font size, and spacing value, named for where it
  reads rather than derived from a formula.
- `sanitize.ts` — the WinAnsi transliteration table `render.ts` runs every
  chart through; see [Gotchas](#gotchas).

Outside `src/`:

- `test/` is organized by behaviour rather than one file per `src/` module —
  `render-phone.test.ts`, `render-card.test.ts`, and `overflow-guards.test.ts`
  sit alongside `documents.test.ts` and `theme.test.ts`. `fixtures.ts` is a
  self-contained `Machine` and pile builder (no CLI, no data file) and
  `pdf-text.ts` scrapes drawn text back out of a rendered PDF's content
  stream for assertions.
- `scripts/` are dev-only entry points, not part of what ships:
  `example-chart.ts` is the chart every example and screenshot renders from,
  `examples.ts` and `screenshots.ts` regenerate `docs/`, and `vale.sh` runs
  Vale from its pinned image.
- `docs/` holds the six generated example PDFs and their PNG screenshots the
  README links — output, not prose documentation. Regenerate with
  `bun run examples` then `bun run screenshots`; don't hand-edit them.
- `styles/` holds `config/vocabularies/House`, this repo's own accepted-terms
  list for Vale.

There's no separate state-management layer to learn: every `render*` call is
a pure function of its arguments in, PDF bytes out, and `ApplianceContext`
above is the only state that exists, scoped to a single render pass rather
than the module.

## Getting set up

```sh
bun install --frozen-lockfile
```

`bun install` puts the git hooks in place: lefthook is pinned like every other
tool here and the `prepare` script runs `lefthook install`, so there's no step
to forget and no clone that quietly has no hooks.

[gitleaks](https://github.com/gitleaks/gitleaks) runs from the image
`.github/gitleaks/Dockerfile` pins, and the hooks run Vale in a container too,
so Docker has to be running.

`@washy-washy/core` is one of the three runtime dependencies, next to
`@react-pdf/renderer` and `react`, and pinned like them. To develop against a
local checkout of it, run `bun link` there, then `bun link @washy-washy/core`
here. Build core first with `bun run build`, since its exports point at `dist/`.
`package.json` stays as it is. To go back to the published version, remove the
link and install again: `rm node_modules/@washy-washy/core && bun install`.

`bunfig.toml` makes Bun skip any version published less than seven days ago,
transitive ones included, so a compromised release has time to be caught.
`bun install --frozen-lockfile` isn't affected. When you need a newer one, such
as a fresh `@washy-washy/core`, name the version and say so for that one command:
`bun add --exact --minimum-release-age=0 @washy-washy/core@<version>`. After editing
`overrides`, run `bun install --minimum-release-age=0`. Either way young
transitive versions get in too, so read the lockfile diff.

`package.json` forces `minimatch`, `qs` and `katex` past what TypeDoc, Stryker
and markdownlint declare, so `bun audit` stays clean. Each is a pinned
`devDependency` that `overrides` points at with `$name`.

`test/overrides.test.ts` fails once one of them stops earning its place: when every
installed package asks for a range that already accepts the pinned version. That
comes with the Dependabot bump that makes the override removable, so no ticket has
to stand in as a reminder. When it fails, delete the override and its
`devDependency`, then run `bun audit`. `katex` is the exception and the test skips
it: `micromark-extension-math`, which markdownlint reaches, asks for `^0.16.0`, and
its maintainers [won't prioritise a change](https://github.com/micromark/micromark-extension-math/issues/16).
The `@react-pdf/font` override is a literal pin, kept on purpose (see the README), and
the test ignores it.

The `minimatch` override is a major TypeDoc doesn't ask for, so `patches/` carries
the matching TypeDoc fix. A TypeDoc bump drops the patch: keep
`test/typedoc-glob.test.ts` green, or carry the patch forward. Once TypeDoc
ships the fix itself ([TypeDoc pull request 3151](https://github.com/TypeStrong/typedoc/pull/3151)),
drop the patch, that test and the override together.

Dependabot's updater runs Bun inside this repository, so expect a security fix
younger than seven days to fail there until it ages. Add it by hand as above.

## The commands

```sh
bun run check              # every linter, the build, tsc --noEmit, then the tests
bun run build              # tsdown, producing dist/index.{js,d.ts}
bun run format             # let Biome lay the Markdown and YAML out
bun run lint:prose:advice  # Vale's style advice, warnings and all
bun test                   # just the tests, against src/
bun run test:dist          # render a PDF through the built dist/, after a build
bun run docs               # TypeDoc, into docs-site/
```

Two formatters, split by file type and never overlapping. Biome owns
everything it supports except Markdown, which `biome.json` excludes. That and
YAML go to Biome and `.biomeignore` names the file types Biome must
keep its hands off. Biome runs before markdownlint, never after — Biome
decides the layout and markdownlint judges what came out, so the rules the two
would argue over (list markers, list indentation, emphasis characters) are
switched off on markdownlint's side. Nothing judges the YAML after Biome
has laid it out, so `lint:yaml` is the check on its own.

## The prose is linted too

The README is the whole manual for this thing, so it gets checked the way the
code does. markdownlint only judges structure — headings, list markers, blank
lines — and happily passes a document that says `an unique setting`. Two more
tiers sit over it, and they are deliberately answered differently. The
specimen in the last sentence is in backticks because otherwise the mechanics
tier finds it, which is the point:

- **Mechanics** — [LTeX+](https://github.com/ltex-plus/ltex-ls-plus) wrapping
  LanguageTool: grammar, spelling, punctuation, the phonetic article. These
  have a right answer, so the `ltex` job blocks the run. It reports findings
  with exit code **3**, not 1, which is worth knowing before you write anything
  that tests for a number. It stays out of the git hooks because it is a 300 MB
  download carrying its own Java runtime; cache the archive under
  `$XDG_CACHE_HOME` and run it yourself before pushing, since it's the one
  check here that no hook covers.
- **Style** — [Vale](https://vale.sh) with the Google and proselint packages:
  house voice, wordiness, clichés. This is advice, and Vale exits non-zero
  only on error-severity alerts, so its warnings are reported without
  blocking. It is fast, so the commit hook runs it too, but only at error
  level. `scripts/vale.sh` runs it from a
  [container image](https://github.com/alrayyes/vale) that carries both style
  packages, so nothing downloads Vale or its styles. `.github/vale/Dockerfile`
  is the one place the image is pinned, and Dependabot bumps it there.

`.vale.ini` and `.ltex.json` each say why a rule was turned off. The short
version: spelling belongs to LTeX alone, because two tools underlining the
same word is how you learn to ignore both, and the em dashes and missing
serial commas here are house style rather than mistakes. Product names and
tooling terms go in the dictionaries —
`styles/config/vocabularies/House/accept.txt` and the `dictionary` block in
`.ltex.json` — never in an ignore comment buried in the prose.

## Tests

`test/render.test.ts` renders against a self-contained fixture machine — no
CLI, no `data/` directory, nothing this package can't build from a literal —
and checks that the reference sheet stays on one page as more piles are
added, rather than silently coming back nearly blank when the content
overflows.

## The git hooks

`lefthook.yml` runs the same commands CI does, so the two cannot drift. On
commit, gitleaks scans the staged changes for secrets, Biome, Biome and
markdownlint fix what they can over the staged files and restage it, Vale checks the prose for errors, and commitlint reads
the message. On push, every linter runs again in check mode over the whole
tree and gitleaks scans the whole history, followed by the typecheck and the tests — nothing at that point writes,
so the commit you push is the one you reviewed.

Every hook is skippable with `--no-verify`, which is why CI checks the same
things again (gitleaks runs in its own `gitleaks` workflow, unfiltered, over
a full-depth checkout) and why the message check runs a second time over the whole
range of a pull request. These messages decide the version a release tool
picks, so they are worth a gate rather than only a reminder.

## Secrets

Two repository secrets, both under Settings → Secrets and variables →
Actions — no application-level environment variables exist; this package
takes every input as a function argument (`items`, `machine`, `variant`).

- `CODECOV_TOKEN` — the `check` job uploads coverage and test results to
  Codecov. Both uploads set `fail_ci_if_error: false`, so a failed one
  doesn't fail `check`. Without the secret, as on a pull request from a fork
  or from Dependabot, the upload is all you may lose: the tests still run and
  still gate.
- `RELEASE_TOKEN` — see [Releasing](#releasing) below for what it needs and
  why the default job token isn't enough.

`RELEASE_TOKEN` also has to exist as a Dependabot secret, under Settings →
Secrets and variables → Dependabot, because a Dependabot run can't read Actions
secrets. If that copy is empty or expired, the `auto-merge` job fails and the
pull request doesn't merge by itself. Rotate both copies together.

## Gotchas

- Only Helvetica is embedded, so the PDFs can only render WinAnsi characters.
  `•`, `°`, `—`, `–` are fine; anything else — curly quotes, `≈`, `✓`, an
  emoji — goes through `sanitizeText`/`sanitizeInstructions` first, which
  every `render*` function calls automatically. What has a faithful
  equivalent gets transliterated (curly quotes to straight, `≈` to `~`, `✓`
  to `v`); what doesn't gets stripped and reported in the render result's
  `dropped` array, rather than silently vanishing from the PDF with nothing
  said about it.
- The phone page's height is _measured_, not chosen: `renderPhone` renders the
  document repeatedly and bisects until it fits on one page with under 8 pt to
  spare. That is why the return value reports a number of layout passes.
  `renderCard` sizes a single card's sheet the same way, sharing the same
  `fitToOnePage` bisection in `src/render.ts` rather than each promising its
  own tolerance.
- The reference sheet is measured the same way, in the other direction. Its
  page size is fixed at A4, so what gives is the type: `renderPrint` renders
  the sheet on its own and bisects the size of the two tables down until it
  comes back one page. Adding piles sets them tighter rather than spilling
  onto a second sheet, and past roughly thirty the run stops with an error
  instead.

## Pull requests

Branch, commit under
[Conventional Commits](https://www.conventionalcommits.org/), open a pull
request. Run `bun run check` first.

Those commit subjects are not decoration:
[release-please](https://github.com/googleapis/release-please) reads them when
a pull request lands to decide the next version. `feat:` takes the minor,
`fix:` the patch, a `BREAKING CHANGE:` footer the major, and a branch of
nothing but `docs:` and `chore:` releases nothing at all.

**The pull request title matters as much as the commits.** Merges here are
squashes, so the title is what lands on `main` and the branch commits become
the body. Give it the same Conventional Commit subject you would give the
commit, or release-please reads a subject with no type, finds nothing
releasable and skips the version without failing.

The `pr-title` job holds you to it, running the same commitlint and the same
config the `commits` job uses. It has a workflow of its own because it
re-runs on `edited`, so retitling rechecks the pull request.

Dependabot's group titles often pass commitlint's 100 character header limit, so
`pr-title` reads `.commitlintrc.dependabot.json`, without that limit, for its
pull requests only. Everything else in the config still applies to them.

One change per pull request. If the title needs an "and", it is two.

### Labels

Every issue and pull request takes two:

- `kind/feature`, `kind/bug`, `kind/chore`, `kind/docs` — what it is.
- `topic/packaging`, plus whatever else earns its place as the codebase
  grows.

Reach for an existing one before inventing a label. A taxonomy grown a ticket
at a time is a filter nobody can use.

## Dead code

[Knip](https://knip.dev) runs twice. `bun run knip` fails on an unused file,
export or dependency, in the pre-push hook and in CI. `bun run knip:production`
leaves the tests out, so it also lists code that only a test reaches. It runs
in CI only and never fails on a finding. Read a finding before you delete
anything: an export a test imports may still be used inside its own file.

The findings that were there when the check arrived are listed in
`.knip-suppressions.production.json`. Don't add to it. In `knip.jsonc`, a
trailing `!` marks what counts as production.

## Releasing

Nobody picks a version, and nobody edits the version or `CHANGELOG.md` by hand.
release-please keeps a release pull request open with both. It merges itself
once its checks are green, and `release.yml` then tags it, writes the GitHub
release and publishes `@washy-washy/pdf` to npm with provenance. A commit that
touches only `.github/`, `docs/`, `scripts/`, `styles/` or `test/` releases
nothing, whatever its type. For single files such as `README.md`, the commit
type is what stops a release.

npm publishing uses [Trusted Publishing](https://docs.npmjs.com/trusted-publishers)
(OIDC) rather than a stored token. npm accepts the job's own GitHub Actions
identity because this repository and the file name `release.yml` are linked as a
trusted publisher on npmjs.com, with no environment. If someone renames the
file, or adds a deployment environment to the publishing job, npm rejects the
upload until the trusted publisher matches. The runner's own npm (11.5.1 or
newer) publishes, never a repository dependency.

`release.yml` does that in two jobs. `pack` installs, builds and uploads the
tarball, with no right to publish. `publish-npm` holds the OIDC token and only
publishes that tarball, so a dependency's code never runs beside the token.
`test/release-workflow.test.ts` holds it to that.

The GitHub side needs one secret, `RELEASE_TOKEN`: a fine-grained personal
access token scoped to this repository with **contents** and **pull requests**
set to read and write. The default job token isn't enough, because a pull
request it opens gets no checks and a merge it makes starts no workflow.

If a publishing job fails, use "Re-run failed jobs". If the workflow itself needed a
fix, run `release` by hand with the existing tag, such as `v2.6.5`.

`CHANGELOG.md` keeps its `# Changelog` title, which release-please needs to put
each new entry in the right place. Biome, markdownlint and Vale all leave the
file alone.

A release doesn't re-shoot the screenshots. When the PDFs in `docs/` change, run
`bun run screenshots` in the same pull request;
`test/screenshots.test.ts` fails if you forget.
