import { isBalanced, readAmounts } from "./amounts";
import { readDates } from "./cells";
import {
  findBalanceColumn,
  findNameColumn,
  isMoney,
  makeColumn,
} from "./columns";

// Works out what the columns of a statement mean and reads its transactions,
// oldest first. Positive amounts are spending.
export function evaluate(table: string[][]) {
  const dates = readDates(table);
  const rows = table
    .map((cells, i) => ({ cells, date: dates[i] }))
    .filter((row) => isFinite(row.date));
  if (!rows.length) return { transactions: [], ignored: table, balanced: true };

  const isNewestFirst = rows[0].date > rows[rows.length - 1].date;
  if (isNewestFirst) rows.reverse();

  const headerLine = table[dates.findIndex(isFinite) - 1] ?? [];
  const columns = rows[0].cells.map((_, i) => {
    const cells = rows.map((row) => (row.cells[i] ?? "").trim());
    const header = (headerLine[i] ?? "").trim();
    return makeColumn(header, cells);
  });

  const nameColumn = findNameColumn(columns);
  const moneyColumns = columns.filter(isMoney);
  const balanceColumn = findBalanceColumn(moneyColumns);
  const amounts = readAmounts(moneyColumns, balanceColumn);

  const used = new Set([headerLine]);
  const transactions = rows.flatMap(({ cells, date }, row) => {
    if (!amounts[row]) return [];
    used.add(cells);
    return {
      date: new Date(date),
      name: nameColumn.cells[row],
      amount: BigInt(amounts[row]),
      // All cells by header, for the categories and comment.
      extra: Object.fromEntries(
        columns.map((column) => [
          column.header.toLowerCase().replaceAll(" ", "_"),
          column.cells[row],
        ]),
      ) as Record<string, string | undefined>,
    };
  });
  return {
    transactions,
    ignored: table.filter((line) => !used.has(line)),
    balanced: !balanceColumn || isBalanced(amounts, balanceColumn),
  };
}
