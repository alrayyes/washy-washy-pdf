<!--
Maintainer note (not rendered): every badge here measures something real —
do not add one that reads "unknown".
-->

[![check](https://github.com/alrayyes/washy-washy-pdf/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/alrayyes/washy-washy-pdf/actions/workflows/check.yml)
[![Codecov](https://codecov.io/gh/alrayyes/washy-washy-pdf/graph/badge.svg)](https://codecov.io/gh/alrayyes/washy-washy-pdf)
[![release](https://github.com/alrayyes/washy-washy-pdf/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/alrayyes/washy-washy-pdf/actions/workflows/release.yml)
[![npm](https://img.shields.io/npm/v/@washy-washy/pdf)](https://www.npmjs.com/package/@washy-washy/pdf)
[![docs](https://img.shields.io/website?url=https%3A%2F%2Fapis.ryankes.eu%2Fwashy-washy-pdf%2F&label=docs)](https://apis.ryankes.eu/washy-washy-pdf/)
[![licence: GPL v3+](https://img.shields.io/badge/licence-GPL--3.0--or--later-blue.svg)](LICENSE)

# @washy-washy/pdf

The `@react-pdf/renderer` components that draw a laundry chart into a PDF —
the phone sheet, the print sheet, and the per-pile reference cards — plus the
layout-fitting logic that measures each one until it lands on exactly one
page. This is the rendering half of [washy-washy-cli](https://github.com/alrayyes/washy-washy-cli),
split out so it can be depended on without the CLI's Bun-specific tooling.
The data half — chart parsing, mixing rules, machine validation — is its
sibling package, [`@washy-washy/core`](https://github.com/alrayyes/washy-washy-core).

| The phone sheet, from the top                                                                                                                                                   | A card from the printable set                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/phone.png" alt="The top of the phone PDF: a loads table with a run time against each load, a note explaining the dial drawings, and the first card" width="260"> | <img src="docs/print-card.png" alt="An A4 page of the printable PDF showing a card with a programme dial, temperature and spin chips, and the iron's thermostat ring with its steam zone marked" width="420"> |

That's a small example chart, not anyone's real laundry — five piles, chosen
to show a load that shares a drum, a jumper that never sees the iron, and a
thermostat ring with its steam band marked. Every picture below is a link to
the PDF it came out of, so you can read the whole sheet rather than a picture
of the top of it.

**Phone**, top of each sheet:

<p>
  <a href="docs/phone.pdf"
    ><img
      src="docs/phone.png"
      alt="The phone sheet: loads, the dial legend and the first card"
      width="150"
    ></a
  >
  <a href="docs/phone-wash.pdf"
    ><img
      src="docs/phone-wash.png"
      alt="The washing-only phone sheet, with no iron on the cards"
      width="150"
    ></a
  >
  <a href="docs/phone-iron.pdf"
    ><img
      src="docs/phone-iron.png"
      alt="The ironing-only phone sheet, one card per thermostat position"
      width="150"
    ></a
  >
</p>

**Printable**, the reference sheet each one opens with:

<p>
  <a href="docs/print.pdf"
    ><img
      src="docs/print.png"
      alt="The reference sheet: loads, an at-a-glance table and the compatibility matrix"
      width="200"
    ></a
  >
  <a href="docs/print-wash.pdf"
    ><img
      src="docs/print-wash.png"
      alt="The washing-only reference sheet, with no iron column"
      width="200"
    ></a
  >
  <a href="docs/print-iron.pdf"
    ><img
      src="docs/print-iron.png"
      alt="The ironing-only reference sheet, every pile against its thermostat position"
      width="200"
    ></a
  >
</p>

`bun run examples` redraws all six from [`scripts/example-chart.ts`](scripts/example-chart.ts);
`bun run screenshots` re-shoots the PNGs from them. [`test/screenshots.test.ts`](test/screenshots.test.ts)
fails if the two ever fall out of step.

## Requirements

- [Bun](https://bun.sh) or Node, with React 19 available.
- A [`Machine`](https://github.com/alrayyes/washy-washy-core) describing the
  washer and iron the chart is drawn for — this package draws nothing without
  one.

## Installation

```sh
bun add @washy-washy/pdf @washy-washy/core react
```

This package pins `@react-pdf/renderer` to `4.7.0` and overrides its
transitive `@react-pdf/font` dependency to `4.0.11`, to keep raw `pdfkit`
(which breaks under a flattened single-executable build such as
`bun build --compile`) out of the resolved tree. Raw `pdfkit` loads its
bundled fonts through a self-referencing `#standard-fonts/*` import in its own
`package.json`, and flattening removes that package boundary, so a compiled
binary fails with `Cannot find module '#standard-fonts/Helvetica'`. That override
only binds this package's own install: `@react-pdf/renderer@4.7.0` depends
on `@react-pdf/font` via a caret range (`^4.0.11`), and npm's and Bun's
`overrides` fields declared in a dependency's `package.json` don't
propagate to a consumer's install. **A consumer building a flattened
executable needs the same `"@react-pdf/font": "4.0.11"` override in its
own `package.json`**, or a fresh install can still resolve
`@react-pdf/font` to `4.1.0+` and pull raw `pdfkit` back in. The compiled
binaries of [`washy-washy-cli`](https://github.com/alrayyes/washy-washy-cli)
only rendered again once it added the same override.

## Usage

```tsx
import { renderCard, renderPhone, renderPrint } from "@washy-washy/pdf";
import { resolve } from "@washy-washy/core";

const items = resolve(instructions); // Instruction[] -> ResolvedInstruction[]

const phone = await renderPhone(items, machine); // { pdf, height, attempts, dropped }
const print = await renderPrint(items, machine); // { pdf, dropped }
const card = await renderCard(items.slice(0, 1), machine); // one pile's group -> { pdf, height, attempts, dropped }
```

`renderPhone` and `renderCard` render repeatedly and bisect the page height,
and `renderPrint` bisects the table density, until the sheet fits on
exactly one page — see [CONTRIBUTING.md](CONTRIBUTING.md#gotchas) for why,
and how far each one can stretch before it gives up.

`dropped` lists the distinct characters the chart carried that this
package's Helvetica font can't render — usually empty. What has a WinAnsi
equivalent (curly quotes, `≈`, `✓`, an ellipsis) is transliterated
automatically; anything else is stripped and named here instead of just
vanishing from the PDF.

Every drawing function takes a `variant` — `"full"`, `"wash"`, or `"iron"` —
for the split sheets: the same chart with the iron's half or the machine's
half left out, for whichever room you're standing in.

`PhoneDocument`, `PrintDocument`, `ReferenceDocument`, and `CardDocument` are
also exported directly, for rendering with your own `@react-pdf/renderer`
pipeline instead of the bisecting helpers above.

The full API reference — every export, its signature, and a runnable
example — is generated with TypeDoc and published at
[`alrayyes.github.io/washy-washy-pdf`](https://alrayyes.github.io/washy-washy-pdf/).
`@washy-washy/core`'s own reference lives at
[`alrayyes.github.io/washy-washy-core`](https://alrayyes.github.io/washy-washy-core/).

## Reports

Every push to `main` publishes its test and coverage reports next to the API reference:

- [Test results](https://apis.ryankes.eu/washy-washy-pdf/reports/tests/unit.xml) (JUnit XML)
- [Coverage](https://apis.ryankes.eu/washy-washy-pdf/reports/coverage/), with
  [`coverage.xml`](https://apis.ryankes.eu/washy-washy-pdf/reports/coverage/coverage.xml) (Cobertura)
  and [`lcov.info`](https://apis.ryankes.eu/washy-washy-pdf/reports/coverage/lcov.info)
- [Index](https://apis.ryankes.eu/washy-washy-pdf/reports/), with the commit and date

## Contributing

Everything about working on this — the commands, the linters, the tests, the
git hooks and how a release is cut — is in
[CONTRIBUTING.md](CONTRIBUTING.md). Short version: `bun run check` before you
push, commit under [Conventional Commits](https://www.conventionalcommits.org/).
[gitleaks](https://github.com/gitleaks/gitleaks) scans for secrets in the git
hooks and in CI, from a pinned Docker image.

## Licence

GPL-3.0-or-later. Use it, change it, pass it on — but anything you distribute
that is built on it comes with the same freedom attached, source included.
