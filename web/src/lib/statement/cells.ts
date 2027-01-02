import { parseMoney } from "../money";

const DATE_FORMATS = [
  /^\d{4}-\d\d-\d\d$/, // 2026-01-05
  /^\d\d?\/\d\d?\/\d{2,4}$/, // 1/5/2026
  /^[a-z]{3,9}\.? \d\d?,? \d{4}$/i, // Jan 5, 2026
  /^\d\d?[ -][a-z]{3,9}[ -]\d{2,4}$/i, // 05-Jan-26
];

export const isDate = (text: string) => DATE_FORMATS.some((f) => f.test(text));

// Returns UTC midnight, or NaN if the cell isn't a date.
export function readDate(cell: string, dayFirst: boolean): number {
  let date = cell.trim();
  date = date.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"); // 20260105
  if (dayFirst) date = date.replace(/^(\d+)\/(\d+)\//, "$2/$1/");
  return isDate(date) ? Date.parse(`${date} UTC`) : NaN;
}

// Returns cents, or NaN if the cell isn't money.
export function readMoney(cell: string): number {
  const text = cell.replace(/[$\s]/g, "");
  const isNegative = /[-(]|CR/i.test(text); // -1.00, 1.00-, (1.00) or 1.00 CR
  const digits = text.replace(/^[-+(]+/, "").replace(/(\)|-|CR)+$/i, "");
  const cents = Number(parseMoney(digits));
  return isNegative ? -cents : cents;
}

// Returns a date for each line, or Infinity for lines without one.
function readLineDates(table: string[][], dayFirst: boolean): number[] {
  return table.map((line) => {
    const dates = line.map((cell) => readDate(cell, dayFirst)).filter(isFinite);
    return Math.min(...dates); // the purchase date comes before the posting date
  });
}

// 04/02/2026 is April 2 or February 4. Picks the reading that fits more lines,
// or else the one that puts the dates closer together.
export function readDates(table: string[][]): number[] {
  const monthFirst = readLineDates(table, false);
  const dayFirst = readLineDates(table, true);

  const count = (dates: number[]) => dates.filter(isFinite).length;
  if (count(dayFirst) !== count(monthFirst))
    return count(dayFirst) > count(monthFirst) ? dayFirst : monthFirst;

  const span = (dates: number[]) => {
    const valid = dates.filter(isFinite);
    return Math.max(...valid) - Math.min(...valid);
  };
  return span(dayFirst) < span(monthFirst) ? dayFirst : monthFirst;
}
