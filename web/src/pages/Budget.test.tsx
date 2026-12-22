import {
  ConnectError,
  createRouterTransport,
  type ServiceImpl,
} from "@connectrpc/connect";
import {
  createConnectQueryKey,
  TransportProvider,
} from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  BudgetService,
  type UpdateBudgetRequest,
} from "../gen/yaba/v1/budget_pb";
import { Budget } from "./Budget";

const budget = {
  id: "b1",
  name: "Test Budget",
  incomes: [{ source: "Work", amount: 240000n }],
  expenses: [
    { id: "e1", category: "Rent", amount: 100000n, isFixed: true },
    { id: "e2", category: "Misc", amount: 20000n, isSlack: true },
  ],
};

function renderPage(impl: Partial<ServiceImpl<typeof BudgetService>>) {
  const transport = createRouterTransport((router) =>
    router.service(BudgetService, {
      listBudgets: () => ({ budgets: [budget] }),
      ...impl,
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return Object.assign(
    render(
      <TransportProvider transport={transport}>
        <QueryClientProvider client={client}>
          <Budget />
        </QueryClientProvider>
      </TransportProvider>,
    ),
    { client },
  );
}

async function load(impl: Partial<ServiceImpl<typeof BudgetService>>) {
  const view = renderPage(impl);
  await screen.findByDisplayValue("Test Budget");
  vi.useFakeTimers();
  return view;
}

const change = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } });

afterEach(() => {
  vi.useRealTimers();
});

it("edits the budget and autosaves the final state once", async () => {
  const update = vi.fn((req: UpdateBudgetRequest) => ({
    budget: {
      ...req.budget!,
      expenses: req.budget!.expenses.map((e) => ({ ...e, id: e.id || "e3" })),
    },
  }));
  const { client } = await load({ updateBudget: update });
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(update).not.toHaveBeenCalled();
  expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(2);

  change(screen.getByLabelText("Budget Name"), "Home");
  fireEvent.click(screen.getByRole("button", { name: "Add income" }));
  change(screen.getAllByLabelText("Source")[1], "Gift");
  change(screen.getAllByLabelText("Income amount")[1], "100");
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  change(screen.getAllByLabelText("Category")[1], "Fun");
  change(screen.getAllByLabelText("Expense amount")[1], "50");
  fireEvent.click(screen.getAllByLabelText("Fixed")[1]);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
  await act(() => vi.advanceTimersByTimeAsync(999));
  expect(update).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(1));

  expect(update).toHaveBeenCalledOnce();
  expect(update.mock.calls[0][0]).toMatchObject({
    budget: {
      id: "b1",
      name: "Home",
      incomes: [{ source: "Gift", amount: 10000n }],
      expenses: [
        { id: "e2", category: "Misc", amount: 20000n, isSlack: true },
        { category: "Fun", amount: 5000n, isFixed: true },
      ],
    },
    updateMask: { paths: ["name", "incomes", "expenses"] },
  });
  expect(
    client.getQueriesData({
      queryKey: createConnectQueryKey({
        schema: BudgetService.method.listBudgets,
        cardinality: "finite",
      }),
    })[0][1],
  ).toMatchObject({ budgets: [{ name: "Home" }] });
  screen.getByText(/\$100\.00/);
  screen.getByText(/\$250\.00/);
  expect(screen.getByText(/-\$150\.00/)).toHaveClass("text-destructive");

  change(screen.getAllByLabelText("Category")[0], "Fun2");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(update.mock.lastCall?.[0].budget?.expenses[1]).toMatchObject({
    id: "e3",
    category: "Fun2",
  });
});

it("shows Saving…, keeps Save failed until a success, clears Saved after 2000 ms", async () => {
  const update = vi.fn((req: UpdateBudgetRequest) => ({ budget: req.budget }));
  update.mockImplementationOnce(() => {
    throw new ConnectError("duplicate category");
  });
  await load({ updateBudget: update });
  change(screen.getByLabelText("Budget Name"), "A");
  act(() => vi.advanceTimersByTime(1000));
  screen.getByText("Saving…");
  await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(screen.getByText("Save failed")).toHaveClass("text-destructive");

  change(screen.getByLabelText("Budget Name"), "B");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  await act(() => vi.advanceTimersByTimeAsync(1999));
  screen.getByText("Saved");
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(screen.queryByText("Saved")).toBeNull();
});

it("cancels a pending save on unmount", async () => {
  const update = vi.fn();
  const { unmount } = await load({ updateBudget: update });
  change(screen.getByLabelText("Budget Name"), "A");
  unmount();
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(update).not.toHaveBeenCalled();
});

it("creates the template budget when none exists", async () => {
  renderPage({
    listBudgets: () => ({ budgets: [] }),
    createBudget: ({ name, incomes, expenses }) => ({
      budget: { id: "b2", name, incomes, expenses },
    }),
  });
  await screen.findByDisplayValue("My Budget");
  screen.getByText(
    "No existing budget found. New budget created from template.",
  );
});

it("shows an error when budgets fail to load", async () => {
  renderPage({
    listBudgets: () => {
      throw new ConnectError("boom");
    },
  });
  screen.getByText("Loading…");
  await screen.findByText("An unexpected error has occurred.");
});

it("creates the template once under StrictMode with a cached empty list", async () => {
  const createBudget = vi.fn(({ name, incomes, expenses }) => ({
    budget: { id: "b2", name, incomes, expenses },
  }));
  const transport = createRouterTransport((router) =>
    router.service(BudgetService, {
      listBudgets: () => ({ budgets: [] }),
      createBudget,
    }),
  );
  const client = new QueryClient();
  client.setQueryData(
    createConnectQueryKey({
      schema: BudgetService.method.listBudgets,
      input: { limit: 1 },
      transport,
      cardinality: "finite",
    }),
    { budgets: [] } as never,
  );
  render(
    <StrictMode>
      <TransportProvider transport={transport}>
        <QueryClientProvider client={client}>
          <Budget />
        </QueryClientProvider>
      </TransportProvider>
    </StrictMode>,
  );
  await screen.findByDisplayValue("My Budget");
  await act(() => new Promise((r) => setTimeout(r, 100)));
  expect(createBudget).toHaveBeenCalledTimes(1);
});
