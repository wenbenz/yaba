import type { MessageInitShape } from "@bufbuild/protobuf";
import { timestampDate, timestampFromDate } from "@bufbuild/protobuf/wkt";
import { useMutation, useQuery } from "@connectrpc/connect-query";
import { createColumnHelper } from "@tanstack/react-table";
import Papa from "papaparse";
import { useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { DataTable, type DataTableFeatures } from "../components/ui/data-table";
import { DateRangePicker } from "../components/ui/date-picker";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select } from "../components/ui/select";
import { Table, TableCell, TableHead, TableRow } from "../components/ui/table";
import { BudgetService } from "../gen/yaba/v1/budget_pb";
import {
  ExpenditureService,
  NewExpenditureSchema,
  type Expenditure as Row,
} from "../gen/yaba/v1/expenditure_pb";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import { formatMoney, parseMoney } from "../lib/money";
import { readStatement } from "../lib/pdf";
import type { Statement } from "../lib/statement";

const helper = createColumnHelper<DataTableFeatures, Row>();

const utc = (d: Date) =>
  timestampFromDate(
    new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())),
  );

const fail = (e: Error) => toast.error(e.message);

function parseCsv(
  text: string,
  source: string,
  paymentMethodId: string,
): MessageInitShape<typeof NewExpenditureSchema>[] {
  const [header, ...lines] = Papa.parse<string[]>(text, {
    skipEmptyLines: true,
  }).data;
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
      paymentMethodId,
      budgetCategory: row.budget_category,
      rewardCategory: row.reward_category?.toUpperCase(),
      comment: row.comment,
      source,
    };
  });
}

export default function Expenditure() {
  const [range, setRange] = useState<DateRange>();
  const [methodId, setMethodId] = useState("");
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState(10);
  const [uploadMethodId, setUploadMethodId] = useState("");
  const [pdf, setPdf] = useState<Statement & { file: string }>();
  const list = useQuery(ExpenditureService.method.listExpenditures, {
    since: range?.from && utc(range.from),
    until: range?.to && utc(range.to),
    paymentMethodId: methodId || undefined,
    budgetCategory: category || undefined,
    limit,
  });
  const methods = useQuery(PaymentMethodService.method.listPaymentMethods, {});
  const budgets = useQuery(BudgetService.method.listBudgets, { limit: 1 });
  const create = useMutation(ExpenditureService.method.createExpenditures, {
    onSuccess: () => {
      toast.success("Expenditures uploaded");
      list.refetch();
    },
    onError: fail,
  });
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor(
          (e) => timestampDate(e.date!).toISOString().slice(0, 10),
          { id: "date", header: "Date" },
        ),
        helper.accessor("name", { header: "Name" }),
        helper.accessor((e) => formatMoney(e.amount), {
          id: "amount",
          header: "Amount",
          enableSorting: false,
        }),
        helper.accessor(
          (e) =>
            methods.data?.paymentMethods.find(
              (m) => m.id === e.paymentMethodId,
            )?.displayName,
          { id: "method", header: "Method" },
        ),
        helper.accessor("budgetCategory", { header: "Budget Category" }),
        helper.accessor("rewardCategory", { header: "Reward Category" }),
        helper.accessor("comment", { header: "Comment" }),
      ]),
    [methods.data],
  );
  const methodOptions = methods.data?.paymentMethods.map((m) => (
    <option key={m.id} value={m.id}>
      {m.displayName}
    </option>
  ));

  return (
    <div className="flex flex-col gap-4">
      <h1>Expenditure</h1>
      <div className="flex flex-wrap items-end gap-4">
        <DateRangePicker value={range} onChange={setRange} />
        <Label>
          Payment method
          <Select
            value={methodId}
            onChange={(e) => setMethodId(e.target.value)}
          >
            <option value="">All</option>
            {methodOptions}
          </Select>
        </Label>
        <Label>
          Budget category
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All</option>
            {budgets.data?.budgets[0]?.expenses.map((x) => (
              <option key={x.id} value={x.category}>
                {x.category}
              </option>
            ))}
          </Select>
        </Label>
      </div>
      <DataTable
        columns={columns}
        data={list.data?.expenditures ?? []}
        loading={list.isPending}
        error={list.error}
        showAll
      />
      <Button
        variant="outline"
        className="self-start"
        onClick={() => setLimit(limit + 10)}
      >
        Load more
      </Button>
      <div className="flex flex-wrap items-end gap-4">
        <Label>
          Upload payment method
          <Select
            value={uploadMethodId}
            onChange={(e) => setUploadMethodId(e.target.value)}
          >
            <option value="">None</option>
            {methodOptions}
          </Select>
        </Label>
        <Label>
          Upload CSV or PDF
          <Input
            type="file"
            accept=".csv,.pdf"
            onChange={(e) => {
              const input = e.currentTarget;
              const file = input.files![0];
              input.value = "";
              if (/\.pdf$/i.test(file.name)) {
                readStatement(file)
                  .then((s) => {
                    setPdf({ ...s, file: file.name });
                    if (!s.rows.length)
                      toast.error("No transaction rows matched");
                  })
                  .catch(fail);
              } else {
                file
                  .text()
                  .then((text) =>
                    create.mutate({
                      expenditures: parseCsv(text, file.name, uploadMethodId),
                    }),
                  )
                  .catch(fail);
              }
            }}
          />
        </Label>
        <a
          download
          href={`/api/export/expenditure?startDate=0000-01-01&endDate=${new Date().toLocaleDateString("en-CA")}`}
        >
          Export
        </a>
      </div>
      {pdf && (
        <div className="flex flex-col gap-2">
          <p>{pdf.rows.length} rows</p>
          <Table>
            <thead>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Page</TableHead>
              </TableRow>
            </thead>
            <tbody>
              {pdf.rows.map((r, i) => (
                <TableRow key={i}>
                  <TableCell>{r.date}</TableCell>
                  <TableCell>{r.name}</TableCell>
                  <TableCell>{formatMoney(r.amountCents)}</TableCell>
                  <TableCell>{r.page}</TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
          <details>
            <summary>{pdf.ignored.length} lines ignored</summary>
            <ul>
              {pdf.ignored.map((l, i) => (
                <li key={i}>
                  page {l.page}: {l.text}
                </li>
              ))}
            </ul>
          </details>
          <div className="flex gap-2">
            <Button
              disabled={!pdf.rows.length}
              onClick={() =>
                create.mutate(
                  {
                    expenditures: pdf.rows.map((r) => ({
                      date: timestampFromDate(new Date(r.date)),
                      name: r.name,
                      amount: r.amountCents,
                      paymentMethodId: uploadMethodId,
                      source: pdf.file,
                    })),
                  },
                  { onSuccess: () => setPdf(undefined) },
                )
              }
            >
              Confirm
            </Button>
            <Button variant="outline" onClick={() => setPdf(undefined)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
