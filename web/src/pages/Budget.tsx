import { create } from "@bufbuild/protobuf";
import {
  createConnectQueryKey,
  useMutation,
  useQuery,
} from "@connectrpc/connect-query";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Legend, Pie, PieChart } from "recharts";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { ChartContainer } from "../components/ui/chart";
import { Checkbox } from "../components/ui/checkbox";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { MoneyInput } from "../components/ui/money-input";
import {
  BudgetService,
  ExpenseSchema,
  IncomeSchema,
  type Budget as BudgetData,
  type Expense,
  type Income,
} from "../gen/yaba/v1/budget_pb";
import { formatMoney } from "../lib/money";

const template = {
  name: "My Budget",
  incomes: [{ source: "Work", amount: 240000n }],
  expenses: [
    { category: "Rent", amount: 100000n, isFixed: true },
    { category: "Groceries", amount: 60000n },
    { category: "Miscellaneous", amount: 80000n, isSlack: true },
  ],
};

export function Budget() {
  const list = useQuery(BudgetService.method.listBudgets, { limit: 1 });
  const { mutate, data, error } = useMutation(
    BudgetService.method.createBudget,
  );
  const empty = list.data?.budgets.length === 0 && !list.isFetching;
  useEffect(() => {
    if (empty) mutate(template);
  }, [empty, mutate]);

  if (list.error || error) return <p>An unexpected error has occurred.</p>;
  const budget = list.data?.budgets[0] ?? data?.budget;
  if (!budget) return <p>Loading…</p>;
  return (
    <>
      {data && (
        <p>No existing budget found. New budget created from template.</p>
      )}
      <Editor key={budget.id} initial={budget} />
    </>
  );
}

function Editor({ initial }: { initial: BudgetData }) {
  const [budget, setBudget] = useState(initial);
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const update = useMutation(BudgetService.method.updateBudget);
  const queryClient = useQueryClient();

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (status !== "Saved") return;
    const t = setTimeout(() => setStatus(""), 2000);
    return () => clearTimeout(t);
  }, [status]);

  const save = (next: BudgetData) => {
    setStatus("Saving…");
    update.mutate(
      { budget: next, updateMask: { paths: ["name", "incomes", "expenses"] } },
      {
        onSuccess: (res) => {
          setBudget((cur) => (cur === next ? res.budget! : cur));
          queryClient.setQueriesData(
            {
              queryKey: createConnectQueryKey({
                schema: BudgetService.method.listBudgets,
                cardinality: "finite",
              }),
            },
            (old) => old && { ...old, budgets: [res.budget!] },
          );
          setStatus("Saved");
        },
        onError: () => setStatus("Save failed"),
      },
    );
  };
  const edit = (p: Partial<BudgetData>) => {
    const next = { ...budget, ...p };
    setBudget(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), 1000);
  };
  const setIncome = (i: number, p: Partial<Income>) =>
    edit({
      incomes: budget.incomes.map((x, j) => (j === i ? { ...x, ...p } : x)),
    });
  const setExpense = (i: number, p: Partial<Expense>) =>
    edit({
      expenses: budget.expenses.map((x, j) => (j === i ? { ...x, ...p } : x)),
    });

  const income = budget.incomes.reduce((a, x) => a + x.amount, 0n);
  const expenses = budget.expenses.reduce((a, x) => a + x.amount, 0n);
  const data = [...budget.expenses]
    .sort((a, b) => Number(b.amount - a.amount))
    .map((e, i) => ({
      name: e.category,
      value: Number(e.amount),
      fill: `var(--chart-${(i % 5) + 1})`,
    }));

  const row = (e: Expense, i: number) => (
    <div key={i} className="flex items-center gap-2">
      <Input
        aria-label="Category"
        value={e.category}
        onChange={(ev) => setExpense(i, { category: ev.target.value })}
      />
      <MoneyInput
        aria-label="Expense amount"
        value={e.amount}
        onChange={(amount) => setExpense(i, { amount: amount ?? 0n })}
      />
      {!e.isSlack && (
        <>
          <Label>
            <Checkbox
              checked={e.isFixed}
              onChange={(ev) => setExpense(i, { isFixed: ev.target.checked })}
            />
            Fixed
          </Label>
          <Button
            variant="ghost"
            onClick={() =>
              edit({ expenses: budget.expenses.filter((_, j) => j !== i) })
            }
          >
            Remove
          </Button>
        </>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Expenses</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer>
            <PieChart>
              <Pie data={data} dataKey="value" innerRadius="60%" />
              <Legend />
            </PieChart>
          </ChartContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Budget Editor</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Label>
            Budget Name
            <Input
              value={budget.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
          </Label>
          {budget.incomes.map((x, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                aria-label="Source"
                value={x.source}
                onChange={(e) => setIncome(i, { source: e.target.value })}
              />
              <MoneyInput
                aria-label="Income amount"
                value={x.amount}
                onChange={(amount) => setIncome(i, { amount: amount ?? 0n })}
              />
              <Button
                variant="ghost"
                onClick={() =>
                  edit({ incomes: budget.incomes.filter((_, j) => j !== i) })
                }
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            onClick={() =>
              edit({ incomes: [...budget.incomes, create(IncomeSchema)] })
            }
          >
            Add income
          </Button>
          {budget.expenses.map((e, i) => !e.isSlack && row(e, i))}
          <Button
            onClick={() =>
              edit({ expenses: [...budget.expenses, create(ExpenseSchema)] })
            }
          >
            Add expense
          </Button>
          <h3 className="font-semibold">All other expenses</h3>
          {budget.expenses.map((e, i) => e.isSlack && row(e, i))}
          <p>Total income: {formatMoney(income)}</p>
          <p>Total expenses: {formatMoney(expenses)}</p>
          <p
            className={income < expenses ? "text-destructive" : "text-success"}
          >
            Extra: {formatMoney(income - expenses)}
          </p>
          <p
            className={
              status === "Save failed" ? "text-destructive" : undefined
            }
          >
            {status}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
