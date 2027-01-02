import { isDate, readMoney } from "./cells";

const NAME_HEADER = /^(name|desc|details|merchant|payee)/i;
const BALANCE_HEADER = /balance/i;
const MONEY_HEADER =
  /amount|charge|debit|credit|withdraw|deposit|balance|\b(in|out)\b/i;

// One column of the statement, with one cell per transaction, oldest first.
export type Column = {
  header: string;
  cells: string[];
  cents: number[]; // the cells as money, NaN where they aren't
};

export function makeColumn(header: string, cells: string[]): Column {
  return { header, cells, cents: cells.map(readMoney) };
}

// Whole numbers could be cheque numbers, so money needs cents or a money header.
export function isMoney({ header, cells, cents }: Column): boolean {
  const hasOnlyNumbers = cells.every((cell, i) => !cell || !isNaN(cents[i]));
  const hasCents = cells.some((cell) => /\.\d\d\D*$/.test(cell));
  return (
    cells.some((cell) => cell) &&
    hasOnlyNumbers &&
    (hasCents || MONEY_HEADER.test(header))
  );
}

// Without a header, the name is the column with the most letters. Each distinct
// value counts once, because a type column repeats words such as POS and ATM.
export function findNameColumn(columns: Column[]): Column {
  const byHeader = columns.find((c) => NAME_HEADER.test(c.header));
  if (byHeader) return byHeader;

  const countLetters = ({ cells }: Column) => {
    const distinct = new Set(cells.filter((cell) => !isDate(cell)));
    return [...distinct].join("").replace(/[^a-z]/gi, "").length;
  };
  const most = Math.max(...columns.map(countLetters));
  return columns.find((c) => countLetters(c) === most)!;
}

// Counts the rows where the balance went down (spending) or up (income) by
// exactly the amount in the column.
export function compareToBalance(column: Column, balance: Column) {
  let spending = 0;
  let income = 0;
  for (let row = 1; row < balance.cents.length; row++) {
    const spent = balance.cents[row - 1] - balance.cents[row];
    const amount = column.cents[row];
    if (spent && amount === spent) spending++;
    if (spent && amount === -spent) income++;
  }
  return { spending, income };
}

// Without a header, the balance is the column whose changes match the other
// columns on the most rows.
export function findBalanceColumn(moneyColumns: Column[]): Column | undefined {
  const byHeader = moneyColumns.find((c) => BALANCE_HEADER.test(c.header));
  if (byHeader) return byHeader;

  let best: Column | undefined;
  let mostMatches = 0;
  for (const candidate of moneyColumns) {
    let matches = 0;
    for (const column of moneyColumns) {
      if (column === candidate) continue;
      const { spending, income } = compareToBalance(column, candidate);
      matches += spending + income;
    }
    if (matches > mostMatches) {
      best = candidate;
      mostMatches = matches;
    }
  }
  return best;
}
