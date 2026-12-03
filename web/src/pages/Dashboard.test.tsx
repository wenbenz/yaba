import { timestampFromMs } from "@bufbuild/protobuf/wkt";
import { Code, ConnectError, createRouterTransport } from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import type { DateRange } from "react-day-picker";
import { expect, it, vi } from "vitest";
import { BudgetService } from "../gen/yaba/v1/budget_pb";
import {
  type AggregateExpendituresRequest,
  Aggregation,
  ExpenditureService,
  GroupBy,
  Timespan,
} from "../gen/yaba/v1/expenditure_pb";
import Dashboard from "./Dashboard";

vi.mock("recharts", async (importOriginal) => {
  const { cloneElement } = await import("react");
  return {
    ...(await importOriginal<typeof import("recharts")>()),
    ResponsiveContainer: ({
      children,
    }: {
      children: ReactElement<{ width: number; height: number }>;
    }) => cloneElement(children, { width: 800, height: 400 }),
  };
});

vi.mock("../components/ui/date-picker", () => ({
  DateRangePicker: ({ onChange }: { onChange: (r?: DateRange) => void }) => (
    <>
      <button onClick={() => onChange({ from: new Date(2026, 1, 1) })}>
        partial
      </button>
      <button
        onClick={() =>
          onChange({ from: new Date(2026, 1, 1), to: new Date(2026, 1, 3) })
        }
      >
        complete
      </button>
    </>
  ),
}));

vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date(2026, 2, 15, 12));

function renderDashboard(
  listBudgets = () => ({
    budgets: [
      { expenses: [{ id: "g", category: "Groceries", amount: 30000n }] },
    ],
  }),
) {
  const requests: AggregateExpendituresRequest[] = [];
  const transport = createRouterTransport((router) => {
    router.service(BudgetService, { listBudgets });
    router.service(ExpenditureService, {
      aggregateExpenditures: (req) => {
        requests.push(req);
        return {
          groups: [
            {
              category: "g",
              amount: 5000n,
              spanStart: timestampFromMs(Date.UTC(2026, 0, 5)),
            },
            {
              category: "00000000-0000-0000-0000-000000000000",
              amount: 2000n,
              spanStart: timestampFromMs(Date.UTC(2026, 0, 12)),
            },
          ],
        };
      },
    });
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={client}>
        <Dashboard />
      </QueryClientProvider>
    </TransportProvider>,
  );
  return requests;
}

it("charts year-to-date spending against the prorated budget by category", async () => {
  const requests = renderDashboard();

  await screen.findByText("Budget $69.04");
  await screen.findByText("Uncategorized");
  expect(screen.getByText("Groceries")).toBeInTheDocument();
  const jan5 = new Date(Date.UTC(2026, 0, 5));
  expect(
    screen.getByText(jan5.toLocaleDateString(undefined, { timeZone: "UTC" })),
  ).toBeInTheDocument();
  expect(requests[0]).toMatchObject({
    since: timestampFromMs(Date.UTC(2026, 0, 1)),
    until: timestampFromMs(Date.UTC(2026, 2, 15)),
    span: Timespan.WEEK,
    groupBy: GroupBy.BUDGET_CATEGORY,
    aggregation: Aggregation.SUM,
  });
});

it("re-queries only for a complete range", async () => {
  const requests = renderDashboard();
  await waitFor(() => expect(requests).toHaveLength(1));

  fireEvent.click(screen.getByText("partial"));
  fireEvent.click(screen.getByText("complete"));

  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1]).toMatchObject({
    until: timestampFromMs(Date.UTC(2026, 1, 3)),
    span: Timespan.DAY,
  });
});

it("shows an error when loading fails", async () => {
  renderDashboard(() => {
    throw new ConnectError("boom", Code.Internal);
  });

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not load the dashboard.",
  );
});
