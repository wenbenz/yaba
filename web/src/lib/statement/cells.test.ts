import { expect, it } from "vitest";
import { readDate, readDates, readMoney } from "./cells";

it.each([
  ["1,234.56", 123456],
  ["$1,234", 123400],
  ["0.00", 0],
  ["-1.00", -100],
  ["1.00-", -100],
  ["($1.00)", -100],
  ["1.00 cr", -100],
  ["", NaN],
  ["-", NaN],
  ["2026-01-05", NaN],
  ["TAXI 12", NaN],
])("readMoney(%j) is %s", (cell, cents) => {
  expect(readMoney(cell)).toBe(cents);
});

it.each([
  ["2026-01-05", false, "2026-01-05"],
  ["20260105", false, "2026-01-05"],
  ["01/05/2026", false, "2026-01-05"],
  ["01/05/26", true, "2026-05-01"],
  ["Jan. 5, 2026", false, "2026-01-05"],
  ["05-Mar-26", false, "2026-03-05"],
  ["5 foo 2026", false, ""],
  ["TAXI 12", false, ""],
])("readDate(%j, %s) is %j", (cell, dayFirst, day) => {
  expect(readDate(cell, dayFirst)).toBe(Date.parse(day));
});

it.each([
  [
    "the only order that fits",
    ["04/02/2026", "25/02/2026"],
    ["2026-02-04", "2026-02-25"],
  ],
  [
    "the order with the closest dates",
    ["04/02/2026", "06/02/2026"],
    ["2026-02-04", "2026-02-06"],
  ],
  ["month first if both fit equally", ["04/02/2026"], ["2026-04-02"]],
])("readDates picks %s", (_, cells, days) => {
  expect(readDates(cells.map((cell) => [cell]))).toEqual(
    days.map((day) => Date.parse(day)),
  );
});

it("readDates takes the earliest date of each line, or Infinity", () => {
  expect(
    readDates([
      ["Total", "5.50"],
      ["2026-01-07", "2026-01-05"],
    ]),
  ).toEqual([Infinity, Date.parse("2026-01-05")]);
});
