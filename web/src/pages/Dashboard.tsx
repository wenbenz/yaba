import { timestampDate, timestampFromDate } from "@bufbuild/protobuf/wkt";
import { useQuery } from "@connectrpc/connect-query";
import { useState } from "react";
import type { DateRange } from "react-day-picker";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { ChartContainer } from "../components/ui/chart";
import { DateRangePicker } from "../components/ui/date-picker";
import { BudgetService } from "../gen/yaba/v1/budget_pb";
import {
  Aggregation,
  ExpenditureService,
  GroupBy,
  Timespan,
} from "../gen/yaba/v1/expenditure_pb";
import { formatMoney } from "../lib/money";

const DAY_MS = 864e5;

// [max range days, bucket span, bucket days]
const spans = [
  [31, Timespan.DAY, 1],
  [210, Timespan.WEEK, 7],
  [Infinity, Timespan.MONTH, 365 / 12],
] as const;

function ytd() {
  const now = new Date();
  return { from: new Date(now.getFullYear(), 0, 1), to: now };
}

function utcDay(d: Date) {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

function fmt(cents: number) {
  return formatMoney(BigInt(Math.round(cents)));
}

function perDay(monthly: bigint) {
  return (Number(monthly) * 12) / 365;
}

export default function Dashboard() {
  const [range, setRange] = useState<DateRange | undefined>(ytd);
  const [applied, setApplied] = useState(ytd);
  const since = utcDay(applied.from);
  const until = utcDay(applied.to);
  const days = (until.getTime() - since.getTime()) / DAY_MS + 1;
  const [, span, bucketDays] = spans.find(([max]) => days <= max)!;
  const budgets = useQuery(BudgetService.method.listBudgets, { limit: 1 });
  const aggregate = useQuery(ExpenditureService.method.aggregateExpenditures, {
    since: timestampFromDate(since),
    until: timestampFromDate(until),
    span,
    groupBy: GroupBy.BUDGET_CATEGORY,
    aggregation: Aggregation.SUM,
  });

  const expenses = budgets.data?.budgets[0]?.expenses ?? [];
  const byCategory = Object.fromEntries(
    expenses.map((e) => [
      e.category,
      { category: e.category, budgeted: perDay(e.amount) * days, spent: 0 },
    ]),
  );
  const buckets: Record<string, { label: string; spent: number }> = {};
  for (const g of aggregate.data?.groups ?? []) {
    const amount = Number(g.amount);
    const label = timestampDate(g.spanStart!).toLocaleDateString(undefined, {
      timeZone: "UTC",
    });
    buckets[label] ??= { label, spent: 0 };
    buckets[label].spent += amount;
    const name =
      expenses.find((e) => e.id === g.category)?.category ?? "Uncategorized";
    byCategory[name] ??= { category: name, budgeted: 0, spent: 0 };
    byCategory[name].spent += amount;
  }
  const bucketBudget =
    perDay(expenses.reduce((sum, e) => sum + e.amount, 0n)) * bucketDays;
  const error = budgets.error ?? aggregate.error;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <DateRangePicker
          value={range}
          onChange={(r) => {
            setRange(r);
            if (r?.from && r.to) setApplied({ from: r.from, to: r.to });
          }}
        />
      </div>
      {error ? (
        <p role="alert">Could not load the dashboard.</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Budget vs spending</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer>
                <BarChart data={Object.values(buckets)}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" />
                  <YAxis width={80} tickFormatter={fmt} />
                  <Tooltip formatter={(v) => fmt(Number(v))} />
                  <Bar dataKey="spent" name="Spent" fill="var(--chart-1)" />
                  <ReferenceLine
                    y={bucketBudget}
                    label={`Budget ${fmt(bucketBudget)}`}
                    stroke="var(--chart-2)"
                    ifOverflow="extendDomain"
                  />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Spending by category</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer>
                <BarChart data={Object.values(byCategory)}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="category" interval={0} />
                  <YAxis width={80} tickFormatter={fmt} />
                  <Tooltip formatter={(v) => fmt(Number(v))} />
                  <Legend />
                  <Bar
                    dataKey="budgeted"
                    name="Budgeted"
                    fill="var(--chart-2)"
                  />
                  <Bar dataKey="spent" name="Spent" fill="var(--chart-1)" />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
