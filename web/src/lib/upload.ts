import Papa from "papaparse";
import { parseMoney } from "./money";

// A row as text, ready to be edited in the preview.
export type Draft = {
  date: string; // YYYY-MM-DD, or empty if unreadable
  name: string;
  amount: string;
  budgetCategory: string;
  rewardCategory: string;
  comment: string;
};

// Each supported file type is read into a table of text cells.
const readers: Record<string, (file: File) => Promise<string[][]>> = {
  ".csv": async (file) =>
    Papa.parse<string[]>(await file.text(), { skipEmptyLines: true }).data,
};

export const accept = Object.keys(readers).join();

function isoDate(text = "") {
  if (/^\d{4}-\d\d-\d\d$/.test(text)) return text;
  const d = new Date(text);
  return isNaN(+d) ? "" : d.toLocaleDateString("en-CA");
}

export async function readDrafts(file: File): Promise<Draft[]> {
  const read = readers[/\.\w+$/.exec(file.name.toLowerCase())?.[0] ?? ""];
  if (!read) throw new Error(`Can't read ${file.name}. Supported: ${accept}`);
  const [header = [], ...lines] = await read(file);
  if (!lines.length) throw new Error(`No rows found in ${file.name}`);
  const cols = header.map((c) => c.trim().toLowerCase().replaceAll(" ", "_"));
  return lines.map((line) => {
    const row: Record<string, string | undefined> = Object.fromEntries(
      line.map((v, i) => [cols[i], v.trim()]),
    );
    const amount = row.amount ?? "";
    return {
      date: isoDate(row.date),
      name: row.name ?? row.description ?? "",
      amount: parseMoney(amount) === undefined ? "" : amount,
      budgetCategory: row.budget_category ?? "",
      rewardCategory: row.reward_category?.toUpperCase() ?? "",
      comment: row.comment ?? "",
    };
  });
}
