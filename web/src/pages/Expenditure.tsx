import { timestampDate } from "@bufbuild/protobuf/wkt";
import { useMutation, useQuery } from "@connectrpc/connect-query";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { DataTable, type DataTableFeatures } from "../components/ui/data-table";
import { DateRangePicker } from "../components/ui/date-picker";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select } from "../components/ui/select";
import { BudgetService } from "../gen/yaba/v1/budget_pb";
import {
  ExpenditureService,
  type Expenditure as Row,
} from "../gen/yaba/v1/expenditure_pb";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import { utc } from "../lib/date";
import { formatMoney } from "../lib/money";
import { accept, readExpenditures } from "../lib/upload";

const helper = createColumnHelper<DataTableFeatures, Row>();

const fail = (e: Error) => toast.error(e.message);

export default function Expenditure() {
  const [range, setRange] = useState<DateRange>();
  const [methodId, setMethodId] = useState("");
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState(10);
  const [uploadMethodId, setUploadMethodId] = useState("");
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
          Upload file
          <Input
            type="file"
            accept={accept}
            onChange={(e) => {
              const input = e.currentTarget;
              const file = input.files![0];
              input.value = "";
              readExpenditures(file, uploadMethodId)
                .then((expenditures) => create.mutate({ expenditures }))
                .catch(fail);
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
    </div>
  );
}
