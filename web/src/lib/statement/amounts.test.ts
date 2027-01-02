import { expect, it } from "vitest";
import { isBalanced, readAmounts } from "./amounts";
import { makeColumn } from "./columns";

const balance = makeColumn("Balance", ["95.00", "93.00", "103.00"]);

it("lets the balance decide which amounts are spending", () => {
  const amount = makeColumn("Amount", ["-5.00", "-2.00", "10.00"]);
  expect(readAmounts([amount, balance], balance)).toEqual([500, 200, -1000]);
});

it.each([
  ["an amount", ["Amount"], [["5.00", "-2.00"]], [500, -200]],
  ["a credit card", ["Credit Card Amount"], [["5.00", "-2.00"]], [500, -200]],
  [
    "deposits first",
    ["Deposits", "Withdrawals"],
    [
      ["", "2.00"],
      ["5.00", ""],
    ],
    [500, -200],
  ],
  [
    "no headers",
    ["", ""],
    [
      ["5.00", ""],
      ["", "2.00"],
    ],
    [500, -200],
  ],
  [
    "rows with two amounts or none",
    ["", ""],
    [
      ["5.00", ""],
      ["5.00", "0.00"],
    ],
    [0, 0],
  ],
])("without a balance, reads %s", (_, headers, cells, amounts) => {
  expect(readAmounts(headers.map((h, i) => makeColumn(h, cells[i])))).toEqual(
    amounts,
  );
});

it("checks that the amounts add up to the balances", () => {
  expect(isBalanced([500, 200, -1000], balance)).toBe(true);
  expect(isBalanced([500, 200, -900], balance)).toBe(false);
  const gaps = makeColumn("Balance", ["95.00", "", "103.00"]);
  expect(isBalanced([500, 200, -1000], gaps)).toBe(true);
});
