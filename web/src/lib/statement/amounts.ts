import { compareToBalance, type Column } from "./columns";

const INCOME_HEADER = /deposit|credit(?! card)|\bin\b/i;

// Whether positive amounts in the column are income. The balance knows best,
// then the header. Without either, the second column is the deposits.
function isIncome(column: Column, position: number, balance?: Column): boolean {
  if (balance) {
    const { spending, income } = compareToBalance(column, balance);
    if (spending !== income) return income > spending;
  }
  if (column.header) return INCOME_HEADER.test(column.header);
  return position > 0;
}

// Returns what was spent on each row, negative for income. A row that doesn't
// have exactly one amount gives 0.
export function readAmounts(
  moneyColumns: Column[],
  balance?: Column,
): number[] {
  const spending = moneyColumns
    .filter((column) => column !== balance)
    .map((column, position) =>
      isIncome(column, position, balance)
        ? column.cents.map((cents) => -cents)
        : column.cents,
    );
  const rowCount = moneyColumns[0]?.cells.length ?? 0;
  return Array.from({ length: rowCount }, (_, row) => {
    const filled = spending.map((cents) => cents[row]).filter((cents) => cents);
    return filled.length === 1 ? filled[0] : 0;
  });
}

// Whether each balance is the previous balance minus what was spent since.
export function isBalanced(amounts: number[], balance: Column): boolean {
  let expected = NaN; // unknown until the first balance
  for (const [row, actual] of balance.cents.entries()) {
    expected -= amounts[row];
    if (isNaN(actual)) continue;
    if (!isNaN(expected) && expected !== actual) return false;
    expected = actual;
  }
  return true;
}
