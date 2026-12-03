import { parseMoney } from "./money";

export type TextItem = { str: string; x: number; y: number; page: number };
export type StatementRow = {
  date: string;
  name: string;
  amountCents: bigint;
  page: number;
};
export type Statement = {
  rows: StatementRow[];
  ignored: { page: number; text: string }[];
};

type Word = { s: string; x: number };

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

// Rule 5: YYYY-MM-DD | MM/DD/YYYY | DD Mon YYYY | Mon DD, YYYY
const DATE =
  /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{2})\/(\d{2})\/(\d{4})|(\d{2}) ([a-z]{3}) (\d{4})|([a-z]{3}) (\d{2}), (\d{4}))(?= |$)/i;

// Rule 6: optional - or (...), optional $, digits, exactly two decimals.
const AMOUNT = String.raw`\$?(?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2}`;
const MONEY = new RegExp(`^(?:-?${AMOUNT}|\\(${AMOUNT}\\))$`);

const mon = (s: string) =>
  String(MONTHS.indexOf(s.toLowerCase()) + 1).padStart(2, "0");

function dateAt(words: Word[], i: number) {
  const m = DATE.exec(
    words
      .slice(i, i + 3)
      .map((w) => w.s)
      .join(" "),
  );
  if (!m) return undefined;
  const [y, mm, dd] = m[1]
    ? [m[1], m[2], m[3]]
    : m[4]
      ? [m[6], m[4], m[5]]
      : m[7]
        ? [m[9], mon(m[8]), m[7]]
        : [m[12], mon(m[10]), m[11]];
  const date = `${y}-${mm}-${dd}`;
  // Impossible dates (02/30/2026, unknown month) don't round-trip.
  const utc = new Date(Date.UTC(+y, +mm - 1, +dd));
  if (utc.toISOString().slice(0, 10) !== date) return undefined;
  return { date, n: m[0].split(" ").length };
}

// Rule 7: DATE NAME AMOUNT [BALANCE]. Rule 8: -, (...) or CR is a credit.
function parseRow(words: Word[], page: number) {
  const d = dateAt(words, 0);
  if (!d) return undefined;
  const money: { s: string; credit: boolean }[] = [];
  let j = words.length;
  while (j > d.n) {
    if (words[j - 1].s === "CR" && MONEY.test(words[j - 2].s)) {
      money.push({ s: words[j - 2].s, credit: true });
      j -= 2;
    } else if (MONEY.test(words[j - 1].s)) {
      money.push({ s: words[j - 1].s, credit: false });
      j -= 1;
    } else break;
  }
  if (!money.length || money.length > 2 || j === d.n) return undefined;
  // Scanned right to left: the last token is the amount, the other the balance.
  const amount = money[money.length - 1];
  const credit = amount.credit || /^[-(]/.test(amount.s);
  const cents = parseMoney(amount.s.replace(/[-()]/g, ""))!;
  const row: StatementRow = {
    date: d.date,
    name: words
      .slice(d.n, j)
      .map((w) => w.s)
      .join(" "),
    amountCents: credit ? -cents : cents,
    page,
  };
  return { row, nameX: words[d.n].x };
}

// Rule 9: no date or money token, and starts within 2pt of the NAME x.
const continues = (words: Word[], nameX: number) =>
  !words.some((w, i) => MONEY.test(w.s) || dateAt(words, i)) &&
  Math.abs(words[0].x - nameX) <= 2;

export function parseStatement(items: TextItem[], pages: number): Statement {
  const rows: StatementRow[] = [];
  const ignored: Statement["ignored"] = [];
  for (let page = 1; page <= pages; page++) {
    const sorted = items
      .filter((it) => it.page === page)
      .sort((a, b) => b.y - a.y || a.x - b.x);
    if (!sorted.length) {
      ignored.push({ page, text: "no text" });
      continue;
    }
    // Rule 4: join items within 2pt of the line's first (anchor) y.
    const lines: TextItem[][] = [];
    for (const it of sorted) {
      const line = lines.at(-1);
      if (line && Math.abs(it.y - line[0].y) <= 2) line.push(it);
      else lines.push([it]);
    }
    let last: { row: StatementRow; nameX: number } | undefined;
    for (const line of lines) {
      const words = line
        .sort((a, b) => a.x - b.x)
        .flatMap((it) => it.str.split(/\s+/).map((s) => ({ s, x: it.x })));
      const text = words.map((w) => w.s).join(" ");
      const parsed = parseRow(words, page);
      if (parsed) {
        rows.push(parsed.row);
        last = parsed;
      } else if (last && continues(words, last.nameX)) {
        last.row.name += " " + text;
      } else {
        // Rule 10: headers, footers and everything else.
        ignored.push({ page, text });
        last = undefined;
      }
    }
  }
  return { rows, ignored };
}
