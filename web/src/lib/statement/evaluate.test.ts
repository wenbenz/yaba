import { expect, it } from "vitest";
import { evaluate } from "./evaluate";

const read = (csv: string) =>
  evaluate(csv.split("\n").map((line) => line.split(",")));

it.each([
  [
    "an amount",
    "Date,Name,Amount\n2026-01-05,A,5\n2026-01-06,B,-2",
    [500, -200],
  ],
  [
    "a debit and credit",
    "Date,Name,Credit,Debit\n2026-01-05,A,,5\n2026-01-06,B,2,",
    [500, -200],
  ],
  [
    "negative spending",
    "Date,Name,Amount,Balance\n2026-01-05,A,-5,95\n2026-01-06,B,-2,93",
    [500, 200],
  ],
  [
    "a missing line",
    "Date,Name,Amount,Balance\n2026-01-05,A,-5,95\n2026-01-06,B,-2,93\n2026-01-08,C,-1,80",
    [500, 200, 100],
    false,
  ],
  [
    "no headers, newest first",
    "2026-01-07,77,C,1.00,,96.00\n2026-01-06,78,B,,2.00,97.00\n2026-01-05,79,A,5.00,,95.00",
    [500, -200, 100],
  ],
])("reads %s", (_, csv, amounts, balanced = true) => {
  const result = read(csv);
  expect(result.transactions.map((t) => Number(t.amount))).toEqual(amounts);
  expect(result.transactions.map((t) => t.name).join("")).toMatch(/^ABC?$/);
  expect(result.balanced).toBe(balanced);
});

it("keeps other columns and lists the lines it can't read", () => {
  const { transactions, ignored } = read(
    "Account 12\nDate,Name,Amount,Budget Category\n2026-01-05,Tea,5.50,Food\nTotal,,5.50,",
  );
  expect(transactions).toMatchObject([{ extra: { budget_category: "Food" } }]);
  expect(ignored).toEqual([["Account 12"], ["Total", "", "5.50", ""]]);
  expect(read("Name,Amount").ignored).toEqual([["Name", "Amount"]]);
});
