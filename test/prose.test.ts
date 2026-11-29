import { describe, expect, test } from "bun:test";
import type { Instruction } from "@washy-washy/core/browser";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { Prose } from "../src/components";
import { theme } from "../src/theme";
import { pile } from "./fixtures";

const { colour, font } = theme;

// `Prose` has no state and no hooks, so its rules can be read straight off the
// elements it returns. A rendered page can't tell a row's spacing or which
// rows ask react-pdf to keep room after them (#200).
type Element = ReactElement<{
  children?: ReactNode;
  style?: Record<string, unknown>;
  minPresenceAhead?: number;
}>;

function prose(
  notes: string[],
  extra: Partial<Omit<Parameters<typeof Prose>[0], "items" | "pick">> = {},
) {
  const items = notes.map((note, index) => pile(index + 1, { notes: note }));
  return Prose({ items, pick: (item: Instruction) => item.notes, ...extra }) as Element | null;
}

function elements(node: ReactNode): Element[] {
  return Children.toArray(node).filter((child) => isValidElement(child)) as Element[];
}

/** The pile each row names, read off its bold label. */
function named(block: Element | null): unknown[] {
  return elements(block?.props.children).map(
    (row) => elements(row.props.children)[0]?.props.children,
  );
}

const trailing = "trailing citation";

describe("Prose with nothing to say", () => {
  test("renders nothing at all when every pile is blank", () => {
    expect(prose(["", ""])).toBeNull();
  });

  test("still renders when only some piles are blank", () => {
    expect(prose(["", "Wash cold."])).not.toBeNull();
  });
});

describe("Prose where the piles agree", () => {
  test("reads once, with no pile named", () => {
    const block = prose(["Wash cold.", "Wash cold."]);

    expect(block?.props.children).toBe("Wash cold.");
  });

  test("keeps a trailing element in the same block", () => {
    const block = prose(["Wash cold.", "Wash cold."], { trailing });
    const [row] = elements(block?.props.children);

    expect(row?.props.children).toBe("Wash cold.");
    expect(Children.toArray(block?.props.children)).toContain(trailing);
  });
});

describe("Prose where the piles differ", () => {
  test("names each pile, even when two of them agree", () => {
    expect(named(prose(["Wash cold.", "Wash cold.", "Wash warm."]))).toEqual([
      ["Pile 1", ": "],
      ["Pile 2", ": "],
      ["Pile 3", ": "],
    ]);
  });

  test("leaves out a pile with nothing to say", () => {
    expect(named(prose(["Wash cold.", "", "Wash warm."]))).toEqual([
      ["Pile 1", ": "],
      ["Pile 3", ": "],
    ]);
  });

  test("sets the pile's name apart in bold ink", () => {
    const [row] = elements(prose(["Wash cold.", "Wash warm."])?.props.children);
    const [label] = elements(row?.props.children);

    expect(label?.props.style).toEqual({ fontFamily: font.bold, color: colour.ink });
  });

  test("puts the block's margin on the block and spaces the rows after the first", () => {
    const block = prose(["Wash cold.", "Wash warm.", "Wash hot."], { marginTop: 2.5 });

    expect(block?.props.style).toEqual({ marginTop: 2.5 });
    expect(elements(block?.props.children).map((row) => row.props.style?.marginTop)).toEqual([
      0, 1.5, 1.5,
    ]);
  });
});

describe("Prose keeping rows with a trailing element", () => {
  const protectTrailing = { rows: 2, minPresenceAhead: 40 };

  function requests(block: Element | null) {
    return elements(block?.props.children).map((row) => row.props.minPresenceAhead);
  }

  test("asks for room on the last rows only, as many as it is told", () => {
    const block = prose(["Wash cold.", "Wash warm.", "Wash hot."], { protectTrailing, trailing });

    expect(requests(block)).toEqual([undefined, 40, 40]);
  });

  test("asks for no room when it is not told to protect any rows", () => {
    expect(requests(prose(["Wash cold.", "Wash warm."]))).toEqual([undefined, undefined]);
  });
});
