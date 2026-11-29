import { describe, expect, test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { fitToOnePage } from "../src/render";

async function pdfWithPages(count: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i += 1) doc.addPage();
  // Plain objects: countPages reads page dictionaries, which pdf-lib would
  // otherwise pack into object streams.
  return doc.save({ useObjectStreams: false });
}

describe("fitToOnePage", () => {
  test("throws once the growth phase exhausts its step budget without ever fitting", async () => {
    // A render that never comes back as a single page, regardless of the
    // height it's asked for — growAndBisect's growth phase can never
    // succeed, so the search gives up rather than looping forever.
    await expect(fitToOnePage(async () => pdfWithPages(2), 100, 1)).rejects.toThrow(
      "could not fit the content onto one page",
    );
  });

  test("returns the single-page pdf whose height it settled on", async () => {
    const result = await fitToOnePage(async (height) => pdfWithPages(height >= 200 ? 1 : 2), 50, 1);

    expect(await PDFDocument.load(result.pdf).then((d) => d.getPageCount())).toBe(1);
    expect(result.height).toBeGreaterThanOrEqual(200);
  });

  // react-pdf never returns for a page too short to lay anything out in, and it
  // loops synchronously, so no test timeout can stop it (#198). A page count
  // that is wrong in the "one page" direction used to bisect straight there.
  test("never renders a page shorter than 100 points, however short still fits", async () => {
    const asked: number[] = [];

    const result = await fitToOnePage(
      async (height) => {
        asked.push(height);
        return pdfWithPages(1);
      },
      400,
      8,
    );

    expect(Math.min(...asked)).toBe(100);
    expect(result.height).toBe(100);
  });
});
