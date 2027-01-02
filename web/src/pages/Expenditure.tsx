import { timestampDate, timestampFromDate } from "@bufbuild/protobuf/wkt";
import { useMutation, useQuery } from "@connectrpc/connect-query";
import { createColumnHelper } from "@tanstack/react-table";
import Papa from "papaparse";
import { useMemo, useRef, useState, type ReactNode } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { DataTable, type DataTableFeatures } from "../components/ui/data-table";
import { DateRangePicker } from "../components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { MoneyInput } from "../components/ui/money-input";
import { Select } from "../components/ui/select";
import { BudgetService } from "../gen/yaba/v1/budget_pb";
import {
  ExpenditureService,
  type Expenditure as Row,
  type NewExpenditure,
} from "../gen/yaba/v1/expenditure_pb";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import { evaluate } from "../lib/statement/evaluate";
import { formatMoney } from "../lib/money";

// An undefined date or amount could not be read.
type Draft = Partial<Omit<NewExpenditure, "$typeName" | "$unknown">>;

const helper = createColumnHelper<DataTableFeatures, Row>();
const draftHelper = createColumnHelper<DataTableFeatures, Draft>();

const utc = (d: Date) =>
  timestampFromDate(
    new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())),
  );

const fail = (e: Error) => toast.error(e.message);

function parseCsv(text: string, source: string) {
  const { transactions, ignored, balanced } = evaluate(
    Papa.parse<string[]>(text, { skipEmptyLines: true }).data,
  );
  const drafts = transactions.map(({ date, name, amount, extra }): Draft => ({
    date: timestampFromDate(date),
    name,
    amount,
    budgetCategory: extra.budget_category,
    rewardCategory: extra.reward_category?.toUpperCase(),
    comment: extra.comment,
    source,
  }));
  const warnings = ignored.map((line) => `Skipped: ${line.join(" ")}`);
  if (!balanced)
    warnings.unshift("The amounts don't add up to the balances in the file.");
  return { drafts, warnings };
}

export default function Expenditure() {
  const [range, setRange] = useState<DateRange>();
  const [methodId, setMethodId] = useState("");
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState(10);
  const list = useQuery(ExpenditureService.method.listExpenditures, {
    since: range?.from && utc(range.from),
    until: range?.to && utc(range.to),
    paymentMethodId: methodId || undefined,
    budgetCategory: category || undefined,
    limit,
  });
  const methods = useQuery(PaymentMethodService.method.listPaymentMethods, {});
  const budgets = useQuery(BudgetService.method.listBudgets, { limit: 1 });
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
        <UploadFile methodOptions={methodOptions} onSaved={list.refetch} />
        <a
          download
          href={`/api/export/expenditure?startDate=0000-01-01&endDate=${new Date().toLocaleDateString("en-CA")}`}
        >
          Export
        </a>
      </div>
    </div>
  );
}

function UploadFile({
  methodOptions,
  onSaved,
}: {
  methodOptions: ReactNode;
  onSaved: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string>();
  const [drafts, setDrafts] = useState<Draft[]>();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const close = () => setName(undefined);
  const create = useMutation(ExpenditureService.method.createExpenditures, {
    onSuccess: () => {
      toast.success("Expenditures uploaded");
      close();
      onSaved();
    },
    onError: fail,
  });
  // Memoized so that inputs keep focus while typing.
  const columns = useMemo(() => {
    const edit = (i: number, p: Draft) =>
      setDrafts((all) => all!.map((d, j) => (j === i ? { ...d, ...p } : d)));
    const text = (
      key: "name" | "budgetCategory" | "rewardCategory" | "comment",
      header: string,
    ) =>
      draftHelper.display({
        id: key,
        header,
        cell: ({ row }) => (
          <Input
            key={row.original[key]}
            aria-label={header}
            className="min-w-40"
            defaultValue={row.original[key]}
            // Saving on every key press is slow with hundreds of rows.
            onBlur={(e) => edit(row.index, { [key]: e.target.value })}
          />
        ),
      });
    return draftHelper.columns([
      draftHelper.display({
        id: "date",
        header: "Date",
        cell: ({ row: { index, original } }) => (
          <Input
            type="date"
            aria-label="Date"
            aria-invalid={!original.date}
            value={
              original.date
                ? timestampDate(original.date).toISOString().slice(0, 10)
                : ""
            }
            onChange={({ target: { valueAsDate: d } }) =>
              edit(index, { date: d ? timestampFromDate(d) : undefined })
            }
          />
        ),
      }),
      text("name", "Name"),
      draftHelper.display({
        id: "amount",
        header: "Amount",
        cell: ({ row: { index, original } }) => (
          <MoneyInput
            aria-label="Amount"
            aria-invalid={original.amount === undefined}
            className="min-w-24"
            value={original.amount}
            onChange={(amount) => edit(index, { amount })}
          />
        ),
      }),
      text("budgetCategory", "Budget Category"),
      text("rewardCategory", "Reward Category"),
      text("comment", "Comment"),
      draftHelper.display({
        id: "remove",
        cell: ({ row }) => (
          <Button
            variant="ghost"
            onClick={() =>
              setDrafts((all) => all!.filter((_, j) => j !== row.index))
            }
          >
            Remove
          </Button>
        ),
      }),
    ]);
  }, []);

  return (
    <>
      <Button onClick={() => input.current!.click()}>Upload file</Button>
      <input
        ref={input}
        type="file"
        aria-label="File to upload"
        accept=".csv"
        hidden
        onChange={(e) => {
          const file = e.target.files![0];
          e.target.value = "";
          if (!file) return;
          setName(file.name);
          setDrafts(undefined);
          file
            .text()
            .then((text) => {
              const parsed = parseCsv(text, file.name);
              setDrafts(parsed.drafts);
              setWarnings(parsed.warnings);
            })
            .catch(fail);
        }}
      />
      <Dialog open={!!name} onOpenChange={close}>
        <DialogContent
          className="sm:max-w-6xl"
          onInteractOutside={(e) => e.preventDefault()} // keep edits
        >
          <DialogHeader>
            <DialogTitle>Upload {name}</DialogTitle>
            <DialogDescription>
              {drafts
                ? `${drafts.length} rows. Fix anything outlined in red. Nothing is saved until you upload.`
                : "Reading the file…"}
            </DialogDescription>
          </DialogHeader>
          {(!drafts || create.isPending) && (
            <div
              role="progressbar"
              aria-label={drafts ? "Uploading" : "Reading"}
              className="h-2 overflow-hidden rounded-full bg-secondary"
            >
              <div className="h-full w-1/3 -translate-x-full animate-[slide_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
            </div>
          )}
          {drafts && (
            <>
              <Label>
                Payment method
                <Select
                  value={paymentMethodId}
                  onChange={(e) => setPaymentMethodId(e.target.value)}
                >
                  <option value="">None</option>
                  {methodOptions}
                </Select>
              </Label>
              {!!warnings.length && (
                <p className="max-h-24 overflow-y-auto text-sm whitespace-pre-line text-destructive">
                  {warnings.join("\n")}
                </p>
              )}
              <div className="max-h-[55dvh] min-w-0 overflow-y-auto">
                <DataTable columns={columns} data={drafts} showAll />
              </div>
              <Button
                className="justify-self-end"
                disabled={
                  create.isPending ||
                  !drafts.length ||
                  drafts.some((d) => !d.date || d.amount === undefined)
                }
                onClick={() =>
                  create.mutate({
                    expenditures: drafts.map((d) => ({
                      ...d,
                      paymentMethodId,
                    })),
                  })
                }
              >
                Upload
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
