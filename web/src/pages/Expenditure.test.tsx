import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { ConnectError, createRouterTransport } from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { toast } from "sonner";
import { expect, it, vi } from "vitest";
import { BudgetService } from "../gen/yaba/v1/budget_pb";
import {
  ExpenditureService,
  type CreateExpendituresRequest,
  type ListExpendituresRequest,
} from "../gen/yaba/v1/expenditure_pb";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import { readStatement } from "../lib/pdf";
import Expenditure from "./Expenditure";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../lib/pdf", () => ({ readStatement: vi.fn() }));

const PM_ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const utc = (y: number, m: number, d: number) =>
  timestampFromDate(new Date(Date.UTC(y, m, d)));

function renderPage() {
  const requests: ListExpendituresRequest[] = [];
  const created: CreateExpendituresRequest[] = [];
  const transport = createRouterTransport((router) => {
    router.service(ExpenditureService, {
      listExpenditures: (req) => {
        requests.push(req);
        return {
          expenditures: Array(req.limit === 20 ? 11 : 1).fill({
            id: 1n,
            name: "Coffee",
            amount: 1234n,
            date: utc(2024, 0, 5),
            paymentMethodId: PM_ID,
            budgetCategory: "Food",
            rewardCategory: "DINING",
            comment: "c",
          }),
        };
      },
      createExpenditures: (req) => {
        created.push(req);
        if (!req.expenditures.length) throw new ConnectError("bad");
        return {};
      },
    });
    router.service(PaymentMethodService, {
      listPaymentMethods: () => ({
        paymentMethods: [{ id: PM_ID, displayName: "Visa" }],
      }),
    });
    router.service(BudgetService, {
      listBudgets: () => ({ budgets: [{ expenses: [{ category: "Food" }] }] }),
    });
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={queryClient}>
        <Expenditure />
      </QueryClientProvider>
    </TransportProvider>,
  );
  return { requests, created };
}

it("lists formatted expenditures from an unfiltered first request of 10", async () => {
  const { requests } = renderPage();

  await screen.findByRole("cell", { name: "Visa" });

  expect(screen.getAllByRole("cell").map((c) => c.textContent)).toEqual([
    "2024-01-05",
    "Coffee",
    "$12.34",
    "Visa",
    "Food",
    "DINING",
    "c",
  ]);
  expect(requests[0]).toEqual({
    $typeName: "yaba.v1.ListExpendituresRequest",
    limit: 10,
  });
});

it("requests the chosen method, category, UTC-midnight range and grown limit", async () => {
  const { requests } = renderPage();
  await screen.findByRole("option", { name: "Food" });
  await screen.findAllByRole("option", { name: "Visa" });

  fireEvent.change(screen.getByLabelText("Payment method"), {
    target: { value: PM_ID },
  });
  fireEvent.change(screen.getByLabelText("Budget category"), {
    target: { value: "Food" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Pick a date range" }));
  fireEvent.click(screen.getByText("15"));
  fireEvent.click(screen.getByText("20"));
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));

  const now = new Date();
  await waitFor(() =>
    expect(requests.at(-1)).toMatchObject({
      paymentMethodId: PM_ID,
      budgetCategory: "Food",
      limit: 20,
      since: utc(now.getFullYear(), now.getMonth(), 15),
      until: utc(now.getFullYear(), now.getMonth(), 20),
    }),
  );
  await waitFor(() =>
    expect(screen.getAllByRole("cell", { name: "Coffee" })).toHaveLength(11),
  );
});

it("uploads parsed CSV rows with the chosen payment method, toasts and refetches", async () => {
  vi.stubEnv("TZ", "Asia/Tokyo");
  const { requests, created } = renderPage();
  await screen.findByRole("cell", { name: "Visa" });
  const csv =
    'Date,Amount,Description,Budget_Category,Reward_Category,Comment\r\n\r\n2024-02-03,5.50,Tea,Food,dining,hot\r\n2/4/2024,"1,000",Rent,Home,,"a, b"\r\n';

  fireEvent.change(screen.getByLabelText("Upload payment method"), {
    target: { value: PM_ID },
  });
  fireEvent.change(screen.getByLabelText("Upload CSV or PDF"), {
    target: { files: [{ name: "bank.csv", text: async () => csv }] },
  });

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Expenditures uploaded"),
  );
  expect(created[0].expenditures).toMatchObject([
    {
      date: utc(2024, 1, 3),
      amount: 550n,
      name: "Tea",
      paymentMethodId: PM_ID,
      budgetCategory: "Food",
      rewardCategory: "DINING",
      comment: "hot",
      source: "bank.csv",
    },
    { date: utc(2024, 1, 4), amount: 100000n, name: "Rent", comment: "a, b" },
  ]);
  await waitFor(() => expect(requests).toHaveLength(2));
  vi.unstubAllEnvs();
});

it("toasts the server error when a header-only CSV is rejected", async () => {
  renderPage();

  fireEvent.change(screen.getByLabelText("Upload CSV or PDF"), {
    target: {
      files: [{ name: "empty.csv", text: async () => "date,amount\n" }],
    },
  });

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("bad")),
  );
});

it("previews PDF rows, sends nothing on Cancel and exactly them on Confirm", async () => {
  const { created } = renderPage();
  await screen.findByRole("cell", { name: "Visa" });
  vi.mocked(readStatement).mockResolvedValue({
    rows: [
      { date: "2026-01-05", name: "Tea", amountCents: 450n, page: 1 },
      { date: "2026-01-06", name: "Refund", amountCents: -1234n, page: 2 },
    ],
    ignored: [{ page: 1, text: "Total 4.50" }],
  });
  const pick = () =>
    fireEvent.change(screen.getByLabelText("Upload CSV or PDF"), {
      target: { files: [{ name: "statement.pdf" }] },
    });
  fireEvent.change(screen.getByLabelText("Upload payment method"), {
    target: { value: PM_ID },
  });

  pick();
  await screen.findByText("2 rows");
  const preview = screen.getByRole("cell", { name: "Tea" }).closest("table")!;
  const cells = within(preview)
    .getAllByRole("cell")
    .map((c) => c.textContent);
  expect(cells).toEqual([
    "2026-01-05",
    "Tea",
    "$4.50",
    "1",
    "2026-01-06",
    "Refund",
    "-$12.34",
    "2",
  ]);
  expect(created).toEqual([]);
  expect(screen.getByText("1 lines ignored")).toBeInTheDocument();
  expect(screen.getByText("page 1: Total 4.50")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByText("2 rows")).toBeNull();

  pick();
  fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));

  await waitFor(() => expect(screen.queryByText("2 rows")).toBeNull());
  expect(created).toMatchObject([
    {
      expenditures: [
        {
          date: utc(2026, 0, 5),
          name: "Tea",
          amount: 450n,
          paymentMethodId: PM_ID,
          source: "statement.pdf",
        },
        {
          date: utc(2026, 0, 6),
          name: "Refund",
          amount: -1234n,
          paymentMethodId: PM_ID,
          source: "statement.pdf",
        },
      ],
    },
  ]);
});

it("toasts and disables Confirm when a PDF has no rows", async () => {
  renderPage();
  vi.mocked(readStatement).mockResolvedValue({
    rows: [],
    ignored: [{ page: 1, text: "no text" }],
  });

  fireEvent.change(screen.getByLabelText("Upload CSV or PDF"), {
    target: { files: [{ name: "scan.PDF" }] },
  });

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("No transaction rows matched"),
  );
  expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
  expect(screen.getByText("page 1: no text")).toBeInTheDocument();
});

it("links Export to the all-time expenditure download", () => {
  renderPage();

  const link = screen.getByRole("link", { name: "Export" });
  expect(link).toHaveAttribute(
    "href",
    `/api/export/expenditure?startDate=0000-01-01&endDate=${new Date().toLocaleDateString("en-CA")}`,
  );
  expect(link).toHaveAttribute("download");
});
