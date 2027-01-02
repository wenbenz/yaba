import { expect, it } from "vitest";
import {
  compareToBalance,
  findBalanceColumn,
  findNameColumn,
  isMoney,
  makeColumn,
} from "./columns";

it.each([
  ["cents", "", ["4.50", "", "900"], true],
  ["whole numbers under a money header", "Amount", ["5", "12"], true],
  ["whole numbers under another header", "Cheque Number", ["100214"], false],
  ["text", "Amount", ["5.00", "n/a"], false],
  ["an empty column", "Deposits", ["", ""], false],
])("isMoney judges %s", (_, header, cells, expected) => {
  expect(isMoney(makeColumn(header, cells))).toBe(expected);
});

it("finds the name by its header", () => {
  const type = makeColumn("Type", ["A LONG TRANSACTION TYPE"]);
  const payee = makeColumn("Payee", ["GAS"]);
  expect(findNameColumn([type, payee])).toBe(payee);
});

it("finds the name by its varied text", () => {
  const date = makeColumn("", ["05-Jan-26", "06-Jan-26", "07-Jan-26"]);
  const type = makeColumn("", ["PURCHASE", "PURCHASE", "PURCHASE"]);
  const shop = makeColumn("", ["RENT", "GAS", "TAXI"]);
  expect(findNameColumn([date, type, shop])).toBe(shop);
});

const balance = makeColumn("", ["95.00", "93.00", "103.00"]);

it("counts the rows that match a change in the balance", () => {
  const amount = makeColumn("", ["5.00", "2.00", "-10.00"]);
  expect(compareToBalance(amount, balance)).toEqual({ spending: 2, income: 0 });
  const flipped = makeColumn("", ["-5.00", "-2.00", "7.00"]);
  expect(compareToBalance(flipped, balance)).toEqual({
    spending: 0,
    income: 1,
  });
});

it("finds the balance by its header, or by the amounts that explain it", () => {
  const debit = makeColumn("", ["5.00", "2.00", ""]);
  const credit = makeColumn("", ["", "", "10.00"]);
  expect(findBalanceColumn([debit, credit, balance])).toBe(balance);
  expect(findBalanceColumn([debit, credit])).toBeUndefined();

  const named = makeColumn("Balance", ["1.00", "1.00", "1.00"]);
  expect(findBalanceColumn([debit, balance, named])).toBe(named);
});
