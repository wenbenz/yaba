import type { MessageInitShape } from "@bufbuild/protobuf";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import Papa from "papaparse";
import type { NewExpenditureSchema } from "../gen/yaba/v1/expenditure_pb";
import { utc } from "./date";
import { parseMoney } from "./money";

// Each supported file type is read into a table of text cells.
const readers: Record<string, (file: File) => Promise<string[][]>> = {
  ".csv": async (file) =>
    Papa.parse<string[]>(await file.text(), { skipEmptyLines: true }).data,
};

export const accept = Object.keys(readers).join();

function toExpenditures([header, ...lines]: string[][]) {
  const cols = header.map((c) => c.trim().toLowerCase());
  return lines.map((line) => {
    const row: Record<string, string> = Object.fromEntries(
      line.map((v, i) => [cols[i], v.trim()]),
    );
    return {
      date: /^\d{4}-\d\d-\d\d$/.test(row.date)
        ? timestampFromDate(new Date(row.date))
        : utc(new Date(row.date)),
      amount: parseMoney(row.amount ?? "") ?? 0n,
      name: row.name ?? row.description,
      budgetCategory: row.budget_category,
      rewardCategory: row.reward_category?.toUpperCase(),
      comment: row.comment,
    };
  });
}

export async function readExpenditures(
  file: File,
  paymentMethodId: string,
): Promise<MessageInitShape<typeof NewExpenditureSchema>[]> {
  const read = readers[/\.\w+$/.exec(file.name.toLowerCase())?.[0] ?? ""];
  if (!read) throw new Error(`Can't read ${file.name}. Supported: ${accept}`);
  return toExpenditures(await read(file)).map((e) => ({
    ...e,
    paymentMethodId,
    source: file.name,
  }));
}
