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
import Expenditure from "./Expenditure";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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
        if (req.expenditures[0].name === "bad") throw new ConnectError("bad");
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

const pick = (name: string, text = "") =>
  fireEvent.change(screen.getByLabelText("File to upload"), {
    target: { files: [{ name, text: async () => text }] },
  });

it("previews a CSV, then uploads the edited rows and refetches", async () => {
  vi.stubEnv("TZ", "Asia/Tokyo");
  const { requests, created } = renderPage();
  await screen.findByRole("cell", { name: "Visa" });

  pick(
    "bank.csv",
    'Date,Amount,Description,Budget Category,Reward_Category,Comment\r\n\r\n2024-02-03,5.50,Tea,Food,dining,hot\r\n2/4/2024,"1,000",Rent,Home,,"a, b"\r\n2024-02-05,1,Extra,,,\r\n',
  );
  expect(screen.getByRole("progressbar", { name: "Reading" })).toBeVisible();
  const names = await screen.findAllByLabelText("Name");
  expect(created).toHaveLength(0);

  fireEvent.change(names[0], { target: { value: "Green tea" } });
  fireEvent.click(screen.getByRole("button", { name: "Remove Extra" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Payment method"), {
    target: { value: PM_ID },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Upload" }));

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Expenditures uploaded"),
  );
  expect(created).toHaveLength(1);
  expect(created[0].expenditures).toMatchObject([
    {
      date: utc(2024, 1, 3),
      amount: 550n,
      name: "Green tea",
      paymentMethodId: PM_ID,
      budgetCategory: "Food",
      rewardCategory: "DINING",
      comment: "hot",
      source: "bank.csv",
    },
    { date: utc(2024, 1, 4), amount: 100000n, name: "Rent", comment: "a, b" },
  ]);
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(screen.queryByRole("dialog")).toBeNull();
  vi.unstubAllEnvs();
});

it("leaves unreadable cells empty and required", async () => {
  renderPage();

  pick("bank.csv", "date,name,amount\nsoon,Tea,lots\n");

  expect(await screen.findByLabelText("Date")).toBeInvalid();
  expect(screen.getByLabelText("Amount")).toBeInvalid();
  expect(screen.getByLabelText("Name")).toBeValid();
});

it("keeps the preview open when the server rejects the upload", async () => {
  renderPage();

  pick("bank.csv", "date,name,amount\n2024-02-03,bad,1\n");
  fireEvent.click(await screen.findByRole("button", { name: "Upload" }));

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("bad")),
  );
  expect(screen.getByLabelText("Name")).toHaveValue("bad");
});

it.each([
  ["bank.xlsx", "Can't read bank.xlsx. Supported: .csv"],
  ["empty.csv", "No rows found in empty.csv"],
])("explains why %s has no preview", async (name, message) => {
  renderPage();

  pick(name, "date,amount\n");

  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
  expect(screen.queryByRole("dialog")).toBeNull();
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
