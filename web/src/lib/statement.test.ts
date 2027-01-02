import { expect, it } from "vitest";
import { parseStatement, type TextItem } from "./statement";

// One line per entry: [x, text] cells, 5 units per character. A leading "<"
// right-aligns the cell to x.
const page = (lines: [number, string][][], page = 1): TextItem[] =>
  lines.flatMap((cells, i) =>
    cells.map(([x, s]) => {
      const str = s.replace("<", "");
      const width = str.length * 5;
      const left = s.startsWith("<") ? x - width : x;
      return { str, x: left, y: 780 - i * 15, width, page };
    }),
  );
const simple = (items: TextItem[]) =>
  parseStatement(items).rows.map((r) => [r.date, r.name, r.amountCents]);

it("tells debits, credits and balances apart without known headers", () => {
  const statement = parseStatement(
    // prettier-ignore
    page([
      [[40, "Period: Dec 15, 2025 to Jan 14, 2026"]],
      [[40, "When"],   [100, "What"],            [400, "<A"],     [480, "<B"],       [560, "<C"]],
      [[40, "Dec 15"], [100, "Opening balance"],                                     [560, "<1,000.00"]],
      [[40, "Dec 30"], [100, "COFFEE SHOP"],     [400, "<4.50"],                     [560, "<995.50"]],
      [[40, "Jan 2"],  [100, "PAYROLL"],                          [480, "<100.00"],  [560, "<1,095.50"]],
      [               [100, "ACME LTD"]],
      [               [100, "BOOKS"],            [400, "<20.00"],                    [560, "<1,075.50"]],
    ]),
  );

  expect(statement).toEqual({
    rows: [
      { date: "2025-12-30", name: "COFFEE SHOP", amountCents: 450n, page: 1 },
      {
        date: "2026-01-02",
        name: "PAYROLL ACME LTD",
        amountCents: -10000n,
        page: 1,
      },
      { date: "2026-01-02", name: "BOOKS", amountCents: 2000n, page: 1 },
    ],
    ignored: [
      { page: 1, text: "Period: Dec 15, 2025 to Jan 14, 2026" },
      { page: 1, text: "When What A B C" },
      { page: 1, text: "Dec 15 Opening balance 1,000.00" },
      { page: 1, text: "ACME LTD" },
    ],
    balanced: true,
  });
});

it("reads a credit card with posting dates first, references and categories", () => {
  expect(
    // prettier-ignore
    simple(page([
      [[40, "Statement date 2026-03-20"]],
      [[40, "MAR 03"], [90, "MAR 01"], [140, "CEDAR DELI"],   [300, "123456789"], [380, "Food"],   [560, "<12.00"]],
      [[40, "MAR 05"], [90, "MAR 04"], [140, "STAR SHOES"],   [300, "223456789"], [380, "Retail"], [560, "<1,080.00"]],
      [[40, "MAR 09"], [90, "MAR 08"], [140, "PAYMENT"],      [300, "323456789"], [380, "Other"],  [560, "<50.00 CR"]],
      [[40, "MAR 09"], [90, "MAR 08"], [140, "RETURN"],       [300, "523456789"], [380, "Retail"], [560, "<- 5.00"]],
      [[40, "MAR 09"], [90, "MAR 08"], [140, "RECEIPT ONLY"], [300, "423456789"], [380, "Other"],  [560, "<0.00"]],
    ])),
  ).toEqual([
    ["2026-03-01", "CEDAR DELI", 1200n],
    ["2026-03-04", "STAR SHOES", 108000n],
    ["2026-03-08", "PAYMENT", -5000n],
    ["2026-03-08", "RETURN", -500n],
  ]);
});

it("uses balances to read withdrawals printed as negatives", () => {
  expect(
    // prettier-ignore
    simple(page([
      [[40, "2026-01-05"], [120, "RENT"],   [400, "<-900.00"], [560, "<100.00"]],
      [[40, "2026-01-06"], [120, "SALARY"], [400, "<500.00"],  [560, "<600.00"]],
      [[40, "2026-01-07"], [120, "GAS"],    [400, "<-40.00"],  [560, "<560.00"]],
    ])),
  ).toEqual([
    ["2026-01-05", "RENT", 90000n],
    ["2026-01-06", "SALARY", -50000n],
    ["2026-01-07", "GAS", 4000n],
  ]);
});

it("reads French dates and amounts", () => {
  expect(
    // prettier-ignore
    simple(page([
      [[40, "1 janvier 2026 - 31 janvier 2026"]],
      [[120, "Description"],        [400, "<Retraits"],   [480, "<Dépôts"], [560, "<Solde"]],
      [[40, "02 janv. 26"], [120, "HYDRO"], [400, "<1 200,45 $"],                    [560, "<8 799,55 $"]],
      [[40, "03 janv. 26"], [120, "PAIE"],                        [480, "<100,00 $"], [560, "<8 899,55 $"]],
    ])),
  ).toEqual([
    ["2026-01-02", "HYDRO", 120045n],
    ["2026-01-03", "PAIE", -10000n],
  ]);
});

it("works out day-first dates from the whole statement", () => {
  expect(
    // prettier-ignore
    simple(page([
      [[40, "03/02/2026"], [120, "LUNCH"], [560, "<9.00"]],
      [[40, "17/02/2026"], [120, "TAXI"],  [560, "<21.00"]],
    ])),
  ).toEqual([
    ["2026-02-03", "LUNCH", 900n],
    ["2026-02-17", "TAXI", 2100n],
  ]);
});

it("flags amounts that do not explain the balances", () => {
  expect(
    // prettier-ignore
    parseStatement(page([
      [[40, "2026-01-05"], [120, "RENT"], [400, "<900.00"], [560, "<100.00"]],
      [[40, "2026-01-06"], [120, "FOOD"], [400, "<30.00"],  [560, "<70.00"]],
      [[40, "2026-01-07"], [120, "GAS"],  [400, "<40.00"],  [560, "<20.00"]],
    ])).balanced,
  ).toBe(false);
});

it("returns only ignored lines when nothing looks like a transaction", () => {
  expect(parseStatement(page([[[40, "Terms and conditions"]]]))).toEqual({
    rows: [],
    ignored: [{ page: 1, text: "Terms and conditions" }],
  });
});
