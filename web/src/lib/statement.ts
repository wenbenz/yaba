export type TextItem = {
  str: string;
  x: number;
  y: number; // PDF user space: larger is higher on the page
  width: number;
  page: number;
};
export type StatementRow = {
  date: string; // YYYY-MM-DD
  name: string;
  amountCents: bigint; // positive is spending
  page: number;
};
export type Statement = {
  rows: StatementRow[];
  ignored: { page: number; text: string }[];
  // Whether the amounts explain every printed balance; undefined without balances.
  balanced?: boolean;
};

type Word = { s: string; x0: number; x1: number };
type Money = { cents: number; x0: number; x1: number };
type Line = { page: number; y: number; words: Word[] };
type DateToken = { y?: number; m: number; d: number; slash?: boolean };
type Row = {
  line: Line;
  date?: string;
  money: Money[];
  segments: Word[][];
  extra: Word[][];
};

const DAY = 86_400_000;
const MONTHS = [
  "jan janv janvier january",
  "feb fév févr février february",
  "mar mars march",
  "apr avr avril april",
  "may mai",
  "jun juin june",
  "jul juil juillet july",
  "aug août august",
  "sep sept septembre september",
  "oct octobre october",
  "nov novembre november",
  "dec déc décembre december",
].map((names) => names.split(" "));

const MONEY =
  /^(?:[-+(]{0,2}\$?-?\d{1,3}(?:,?\d{3})*\.\d\d\)?-?(?:CR)?|[-+]?\d{1,3},\d\d)$/i;
const NOT_A_ROW =
  /balance|total|solde|foreign|interest rate|limit|payment due|minimum/i;

// What a money column can hold. "signed" is spending when positive, "flipped" when negative.
const HEADERS = {
  debit: /^(withdraw|debit|out$|cheques|retraits|débits)/i,
  credit: /^(deposit|credit|in$|dépôts|crédits)/i,
  balance: /^(balance|solde|closing)/i,
  signed: /^(amount|charge|montant)/i,
};
type Role = keyof typeof HEADERS | "flipped" | "unused";
const ROLES: Role[] = [
  "debit",
  "credit",
  "signed",
  "flipped",
  "balance",
  "unused",
];

const text = (words: Word[]) => words.map((w) => w.s).join(" ");

function toLines(items: TextItem[]): Line[] {
  const lines: Line[] = [];
  for (const it of [...items].sort((a, b) => a.page - b.page || b.y - a.y)) {
    // pdf.js gives one width per item, so word positions are prorated.
    const words = [...it.str.matchAll(/\S+/g)].map((m) => ({
      s: m[0],
      x0: it.x + (it.width * m.index) / it.str.length,
      x1: it.x + (it.width * (m.index + m[0].length)) / it.str.length,
    }));
    const line = lines.at(-1);
    if (line?.page === it.page && line.y - it.y <= 2) line.words.push(...words);
    else lines.push({ page: it.page, y: it.y, words });
  }
  for (const l of lines) l.words.sort((a, b) => a.x0 - b.x0);
  return lines.filter((l) => l.words.length);
}

// A two-digit year needs dashes (05-Jan-26) or has to match the statement's year.
function readDate(str: string, statementYear?: number): DateToken | undefined {
  const s = str.toLowerCase().replace(/[,.](?!\d)/g, "");
  let m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = /^(\d\d?)\/(\d\d?)(?:\/(\d{4}))?$/.exec(s);
  if (m)
    return { y: m[3] ? +m[3] : undefined, m: +m[1], d: +m[2], slash: true };
  m = /^(?<mon>[a-zà-ÿ]+) ?(?<d>\d\d?)(?: (?<y>20\d\d))?$/.exec(s);
  m ??= /^(?<d>\d\d?)[ -]?(?<mon>[a-zà-ÿ]+)(?:[ -](?<y>20\d\d|\d\d))?$/.exec(s);
  const { mon, d, y } = m?.groups ?? {};
  const month = MONTHS.findIndex((names) => names.includes(mon)) + 1;
  if (!month) return undefined;
  const year = y && (y.length === 2 ? 2000 + +y : +y);
  if (y?.length === 2 && !s.includes("-") && year !== statementYear)
    return undefined;
  return { y: year || undefined, m: month, d: +d };
}

// Reads the longest date starting at word i.
function dateAt(words: Word[], i: number, year?: number) {
  for (const n of [3, 2, 1]) {
    const date =
      i + n <= words.length && readDate(text(words.slice(i, i + n)), year);
    if (date) return { date, n };
  }
}

function utc(y: number, m: number, d: number): number | undefined {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? +t : undefined;
}

// Without a year, the date nearest to the statement's own dates wins.
function resolve(t: DateToken, dayFirst: boolean, ref?: number) {
  const [m, d] = t.slash && dayFirst ? [t.d, t.m] : [t.m, t.d];
  if (t.y) return utc(t.y, m, d);
  if (ref === undefined) return undefined;
  const y = new Date(ref).getUTCFullYear();
  return [y - 1, y, y + 1]
    .map((year) => utc(year, m, d))
    .filter((v) => v !== undefined)
    .sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref))[0];
}

// The median of all dates printed with a year.
function statementDate(lines: Line[]) {
  const found = lines
    .flatMap(({ words }) => words.map((_, i) => dateAt(words, i)?.date))
    .filter((t) => t?.y)
    .flatMap((t) => [resolve(t!, false), t!.slash && resolve(t!, true)])
    .filter((v) => typeof v === "number")
    .sort((a, b) => a - b);
  return found[found.length >> 1] as number | undefined;
}

// Splits a line into its leading dates, its money and the remaining text cells.
function readLine({ words }: Line, year?: number) {
  const used = new Set<number>();
  const dates: DateToken[] = [];
  for (let i = 0; i < Math.min(8, words.length) && dates.length < 2;) {
    const found = dateAt(words, i, year);
    if (found) {
      dates.push(found.date);
      for (let k = 0; k < found.n; k++) used.add(i++);
    } else if (dates.length) break;
    else i++;
  }
  const money: Money[] = [];
  words.forEach((w, i) => {
    if (used.has(i) || !MONEY.test(w.s)) return;
    let { s, x0, x1 } = w;
    let j = i - 1;
    // French thousands are separate words: 1 200,45
    const french = /^\d{1,3},\d\d$/.test(s);
    while (
      french &&
      j >= 0 &&
      !used.has(j) &&
      /^[-+]?\d{1,3}$/.test(words[j].s) &&
      words[j + 1].x0 - words[j].x1 < 8
    ) {
      x0 = words[j].x0;
      s = words[j].s + s;
      used.add(j--);
    }
    if (words[j]?.s === "-") {
      s = "-" + s;
      x0 = words[j].x0;
      used.add(j);
    }
    if (words[i + 1]?.s === "CR") {
      s += "CR";
      x1 = words[i + 1].x1;
      used.add(i + 1);
    }
    used.add(i);
    const cents = +s.replace(/\D/g, "");
    money.push({ cents: /[-(]|CR/i.test(s) ? -cents : cents, x0, x1 });
  });
  const segments: Word[][] = [];
  words.forEach((w, i) => {
    if (used.has(i) || /^[$€]$/.test(w.s)) return;
    const last = segments.at(-1);
    if (last && !used.has(i - 1) && w.x0 - last.at(-1)!.x1 < 9) last.push(w);
    else segments.push([w]);
  });
  return { dates, money, segments };
}

// Loose, because pdf.js may merge the date and name into one prorated item.
const aligned = (a: Word[], x: number) => Math.abs(a[0].x0 - x) < 8;

// The description is the most varied text column; reference numbers and
// categories are not.
function nameColumn(rows: Row[]) {
  const columns = new Map<number, string[]>();
  for (const seg of rows.flatMap((r) => r.segments)) {
    const x = [...columns.keys()].find((k) => aligned(seg, k)) ?? seg[0].x0;
    columns.set(x, [...(columns.get(x) ?? []), text(seg)]);
  }
  const variety = (cells: string[]) => {
    const numbers = cells.filter((c) => /^[\d ]{5,}$/.test(c)).length;
    if (numbers > 0.8 * cells.length) return 0;
    const distinct = new Set(cells.map((c) => c.replace(/\d/g, ""))).size;
    return Math.sqrt(distinct) * cells.join("").length;
  };
  return [...columns].sort((a, b) => variety(b[1]) - variety(a[1]))[0][0];
}

// Positions of the money columns, from the last four that are used regularly.
function moneyColumns(rows: Row[], edge: "x0" | "x1") {
  const clusters: number[][] = [];
  const edges = rows.flatMap((r) => r.money.map((m) => m[edge]));
  for (const x of edges.sort((a, b) => a - b)) {
    const last = clusters.at(-1);
    if (last && x - last.at(-1)! <= 6) last.push(x);
    else clusters.push([x]);
  }
  return clusters
    .filter((c) => c.length >= 0.02 * rows.length)
    .slice(-4)
    .map((c) => c.reduce((a, b) => a + b) / c.length);
}

function assignments(n: number): Role[][] {
  if (!n) return [[]];
  return assignments(n - 1).flatMap((rest) =>
    ROLES.filter((r) => r === "unused" || !rest.includes(r)).map((r) => [
      ...rest,
      r,
    ]),
  );
}

function readAmounts(cells: (number | undefined)[], roles: Role[]) {
  let amount: number | undefined;
  let balance: number | undefined;
  cells.forEach((c, i) => {
    if (c === undefined) return;
    if (roles[i] === "balance") balance = c;
    else if (roles[i] === "debit") amount = Math.abs(c);
    else if (roles[i] === "credit") amount = -Math.abs(c);
    else if (roles[i] === "signed") amount = c;
    else if (roles[i] === "flipped") amount = -c;
  });
  return { amount, balance };
}

// Counts how many printed balances follow from the previous one.
function checkBalances(rows: ReturnType<typeof readAmounts>[]) {
  let previous: number | undefined;
  let spent = 0;
  let steps = 0;
  let ok = 0;
  for (const { amount = 0, balance } of rows) {
    spent += amount;
    if (balance === undefined) continue;
    if (previous !== undefined) {
      steps++;
      if (previous - spent === balance) ok++;
    }
    previous = balance;
    spent = 0;
  }
  return { steps, ok };
}

// Tries every meaning of the money columns. Arithmetic decides, headers break ties.
function readColumns(rows: Row[], headers: Word[]) {
  // Amounts line up on one side; the other side gives more, ragged columns.
  const right = moneyColumns(rows, "x1");
  const left = moneyColumns(rows, "x0");
  const edge = left.length < right.length ? "x0" : "x1";
  const columns = edge === "x0" ? left : right;
  const table = rows.map((r) => {
    const cells: (number | undefined)[] = columns.map(() => undefined);
    for (const m of r.money) {
      const distance = columns.map((x) => Math.abs(x - m[edge]));
      cells[distance.indexOf(Math.min(...distance))] = m.cents;
    }
    return cells;
  });
  let best = {
    score: -Infinity,
    amounts: [] as ReturnType<typeof readAmounts>[],
  };
  for (const roles of assignments(columns.length)) {
    const split = roles.includes("debit") || roles.includes("credit");
    const kinds = [split, roles.includes("signed"), roles.includes("flipped")];
    if (kinds.filter(Boolean).length !== 1) continue;
    const amounts = table.map((cells) => readAmounts(cells, roles));
    const { steps, ok } = checkBalances(amounts);
    const missing = amounts.filter((a) => a.amount === undefined).length;
    const named = roles.flatMap((role, i) => {
      if (role === "unused") return [];
      const header = HEADERS[role === "flipped" ? "signed" : role];
      return headers.filter(
        (w) => header.test(w.s) && Math.abs(w[edge] - columns[i]) < 25,
      );
    }).length;
    const score =
      (steps && (10 * ok) / steps) +
      Math.min(named, 4) / 2 -
      (3 * missing) / rows.length -
      0.3 * roles.filter((r) => r === "unused").length -
      (roles.includes("flipped") ? 0.1 : 0) +
      (roles.at(-1) === "signed" ? 0.05 : 0);
    if (score > best.score) best = { score, amounts };
  }
  return best.amounts;
}

export function parseStatement(items: TextItem[]): Statement {
  const lines = toLines(items);
  const ref = statementDate(lines);
  const year = ref && new Date(ref).getUTCFullYear();
  const parsed = lines.map((line) => ({ line, ...readLine(line, year) }));

  const slashes = parsed
    .filter((p) => p.money.length)
    .flatMap((p) => p.dates.filter((d) => d.slash));
  const fits = (dayFirst: boolean) =>
    slashes.filter((t) => {
      const v = resolve(t, dayFirst, ref);
      return v && Math.abs(v - ref!) < 200 * DAY;
    }).length;
  const dayFirst = fits(true) > fits(false);

  const rows: Row[] = [];
  const headers: Word[] = [];
  let current: Row | undefined;
  let date: string | undefined;
  let page = 0;
  for (const { line, dates, money, segments } of parsed) {
    if (line.page !== page) {
      page = line.page;
      current = date = undefined;
    }
    if (!money.length && !dates.length) headers.push(...line.words);
    if (dates.length && money.length) {
      // Statements may print a posting date too; the purchase comes first.
      const all = dates
        .map((t) => resolve(t, dayFirst, ref))
        .filter((v) => v !== undefined);
      date = all.length
        ? new Date(Math.min(...all)).toISOString().slice(0, 10)
        : undefined;
    }
    const inTable =
      current && money.some((m) => m.x1 <= current!.money.at(-1)!.x1 + 10);
    if (
      date &&
      segments.length &&
      !NOT_A_ROW.test(text(segments[0])) &&
      money.some((m) => m.cents)
    ) {
      current = { line, date, money, segments, extra: [] };
      rows.push(current);
    } else if (inTable) {
      current = undefined;
    } else if (current && current.line.y - line.y < 45) {
      // Wrapped descriptions continue under one of the row's text cells.
      current.extra.push(
        ...segments.filter(
          (s) =>
            !NOT_A_ROW.test(text(s)) &&
            current!.segments.some((c) => aligned(s, c[0].x0)),
        ),
      );
    }
  }
  const ignore = (kept: Set<Line>) =>
    lines
      .filter((l) => !kept.has(l))
      .map((l) => ({ page: l.page, text: text(l.words) }));
  if (!rows.length) return { rows: [], ignored: ignore(new Set()) };

  const nameX = nameColumn(rows);
  const nameOf = (r: Row) => {
    const cells = r.segments.filter((s) => aligned(s, nameX));
    // Never drop a row: fall back to the cell nearest to the name column.
    const [nearest] = [...r.segments].sort(
      (a, b) => Math.abs(a[0].x0 - nameX) - Math.abs(b[0].x0 - nameX),
    );
    const name = cells.length ? cells : [nearest];
    const wrapped = r.extra.filter((s) => aligned(s, name[0][0].x0));
    return [...name, ...wrapped].map(text).join(" ");
  };
  const amounts = readColumns(rows, headers);
  const { steps, ok } = checkBalances(amounts);
  const complete = rows.flatMap((r, i) =>
    amounts[i]?.amount ? [{ ...r, amount: amounts[i].amount }] : [],
  );
  return {
    rows: complete.map((r) => ({
      date: r.date!,
      name: nameOf(r),
      amountCents: BigInt(r.amount),
      page: r.line.page,
    })),
    ignored: ignore(new Set(complete.map((r) => r.line))),
    balanced: steps ? ok === steps : undefined,
  };
}
