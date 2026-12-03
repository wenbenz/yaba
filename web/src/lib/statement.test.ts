import { expect, it } from "vitest";
import { parseStatement, type TextItem } from "./statement";

// One statement line: items at the same y, given as [x, str] cells.
const at = (
  page: number,
  y: number,
  ...cells: [number, string][]
): TextItem[] => cells.map(([x, str]) => ({ str, x, y, page }));

const row = (date: string, name: string, amountCents: bigint, page = 1) => ({
  date,
  name,
  amountCents,
  page,
});

it("keeps identical rows, ignores headers and totals, and is deterministic", () => {
  // prettier-ignore
  const items = [
    at(1, 780, [10, "Statement January 2026"]),
    at(1, 760, [10, "Date"],       [20, "Description"], [90, "Amount"]),
    at(1, 740, [10, "2026-01-05"], [20, "Coffee Shop"], [90, "4.50"]),
    at(1, 720, [10, "2026-01-05"], [20, "Coffee Shop"], [90, "4.50"]),
    at(1, 700,                     [20, "Total"],       [90, "9.00"]),
  ].flat();

  const got = parseStatement(items, 1);

  expect(got).toEqual({
    rows: [
      row("2026-01-05", "Coffee Shop", 450n),
      row("2026-01-05", "Coffee Shop", 450n),
    ],
    ignored: [
      { page: 1, text: "Statement January 2026" },
      { page: 1, text: "Date Description Amount" },
      { page: 1, text: "Total 9.00" },
    ],
  });
  expect(parseStatement(items, 1)).toEqual(got);
});

it("orders rows by page, ignores repeated headers and footers, reports an empty page", () => {
  // prettier-ignore
  const items = [
    at(3, 780, [10, "Date"],       [20, "Description"], [90, "Amount"]),
    at(3, 740, [10, "2026-01-20"], [20, "Book"],        [90, "12.00"]),
    at(3, 40,  [50, "Page 3 of 3"]),
    at(1, 780, [10, "Date"],       [20, "Description"], [90, "Amount"]),
    at(1, 740, [10, "2026-01-02"], [20, "Tea"],         [90, "3.25"]),
    at(1, 40,  [50, "Page 1 of 3"]),
  ].flat();

  expect(parseStatement(items, 3)).toEqual({
    rows: [
      row("2026-01-02", "Tea", 325n, 1),
      row("2026-01-20", "Book", 1200n, 3),
    ],
    ignored: [
      { page: 1, text: "Date Description Amount" },
      { page: 1, text: "Page 1 of 3" },
      { page: 2, text: "no text" },
      { page: 3, text: "Date Description Amount" },
      { page: 3, text: "Page 3 of 3" },
    ],
  });
});

it("drops the running balance and rejects 3 trailing amounts or an empty name", () => {
  // prettier-ignore
  const items = [
    at(1, 740, [10, "2026-01-05"], [20, "Coffee"],         [80, "4.50"], [90, "95.50"]),
    at(1, 720, [10, "2026-01-06"], [20, "Order 12.00 x2"], [80, "3.00"]),
    at(1, 700, [10, "2026-01-07"], [20, "Rent"], [70, "1.00"], [80, "2.00"], [90, "3.00"]),
    at(1, 680, [10, "2026-01-08"],                         [80, "5.00"], [90, "6.00"]),
  ].flat();

  expect(parseStatement(items, 1)).toEqual({
    rows: [
      row("2026-01-05", "Coffee", 450n),
      row("2026-01-06", "Order 12.00 x2", 300n),
    ],
    ignored: [
      { page: 1, text: "2026-01-07 Rent 1.00 2.00 3.00" },
      { page: 1, text: "2026-01-08 5.00 6.00" },
    ],
  });
});

it("negates minus, parenthesized and CR credits and parses grouped dollars", () => {
  // prettier-ignore
  const items = [
    at(1, 740, [10, "2026-01-05"], [20, "Minus"],  [80, "-12.34"]),
    at(1, 720, [10, "2026-01-05"], [20, "Parens"], [80, "(12.34)"]),
    at(1, 700, [10, "2026-01-05"], [20, "Credit"], [80, "12.34 CR"], [90, "100.00"]),
    at(1, 680, [10, "2026-01-05"], [20, "Laptop"], [80, "$1,234.56"]),
  ].flat();

  expect(parseStatement(items, 1)).toEqual({
    rows: [
      row("2026-01-05", "Minus", -1234n),
      row("2026-01-05", "Parens", -1234n),
      row("2026-01-05", "Credit", -1234n),
      row("2026-01-05", "Laptop", 123456n),
    ],
    ignored: [],
  });
});

it("joins aligned continuation lines on the same page and ignores the rest", () => {
  // prettier-ignore
  const items = [
    at(1, 740, [10, "2026-01-05"], [20, "Coffee Shop"], [90, "4.50"]),
    at(1, 728,                     [21, "#12"]),
    at(1, 716,                     [19, "Downtown"]),
    at(1, 704,                     [30, "misaligned"]),
    at(1, 692,                     [20, "Orphan"]),
    at(1, 680, [10, "2026-01-06 Book Store"],           [90, "9.99"]),
    at(1, 668, [10, "Paperbacks"]),
    at(1, 656, [10, "Posted 2026-01-08"]),
    at(1, 644, [10, "2026-01-07"], [20, "Gym"],         [90, "30.00"]),
    at(1, 632,                     [20, "Ref 3.00"]),
    at(1, 620, [10, "2026-01-09"], [20, "Rent"],        [90, "500.00"]),
    at(2, 740,                     [20, "Membership"]),
  ].flat();

  expect(parseStatement(items, 2)).toEqual({
    rows: [
      row("2026-01-05", "Coffee Shop #12 Downtown", 450n),
      row("2026-01-06", "Book Store Paperbacks", 999n),
      row("2026-01-07", "Gym", 3000n),
      row("2026-01-09", "Rent", 50000n),
    ],
    ignored: [
      { page: 1, text: "misaligned" },
      { page: 1, text: "Orphan" },
      { page: 1, text: "Posted 2026-01-08" },
      { page: 1, text: "Ref 3.00" },
      { page: 2, text: "Membership" },
    ],
  });
});

it("accepts the 4 date formats and ignores near-miss dates and amounts", () => {
  // prettier-ignore
  const items = [
    at(1, 740, [10, "2026-01-05"],               [20, "Iso"],          [90, "1.00"]),
    at(1, 720, [10, "01/06/2026"],               [20, "Slash"],        [90, "2.00"]),
    at(1, 700, [10, "07"], [13, "jan"], [16, "2026"], [20, "Spaced"],  [90, "3.00"]),
    at(1, 680, [10, "FEB 29, 2024"],             [20, "Comma"],        [90, "4.00"]),
    at(1, 660, [10, "2026-01-08"],               [20, "Short cents"],  [90, "12.3"]),
    at(1, 640, [10, "2026-01-09"],               [20, "Bad grouping"], [90, "1,23.45"]),
    at(1, 620, [10, "02/30/2026"],               [20, "No such day"],  [90, "5.00"]),
    at(1, 600, [10, "1/06/2026"],                [20, "One digit"],    [90, "6.00"]),
    at(1, 580, [10, "Sept 01, 2026"],            [20, "Long month"],   [90, "7.00"]),
  ].flat();

  expect(parseStatement(items, 1)).toEqual({
    rows: [
      row("2026-01-05", "Iso", 100n),
      row("2026-01-06", "Slash", 200n),
      row("2026-01-07", "Spaced", 300n),
      row("2024-02-29", "Comma", 400n),
    ],
    ignored: [
      { page: 1, text: "2026-01-08 Short cents 12.3" },
      { page: 1, text: "2026-01-09 Bad grouping 1,23.45" },
      { page: 1, text: "02/30/2026 No such day 5.00" },
      { page: 1, text: "1/06/2026 One digit 6.00" },
      { page: 1, text: "Sept 01, 2026 Long month 7.00" },
    ],
  });
});

it("groups items within 2pt of the line's first y and splits beyond", () => {
  // prettier-ignore
  const items = [
    at(1, 700,   [90, "4.50"]),
    at(1, 702,   [10, "2026-01-05"]),
    at(1, 700.5, [20, "Coffee"]),
    at(1, 699.5, [50, "late"]),
  ].flat();

  expect(parseStatement(items, 1)).toEqual({
    rows: [row("2026-01-05", "Coffee", 450n)],
    ignored: [{ page: 1, text: "late" }],
  });
});
