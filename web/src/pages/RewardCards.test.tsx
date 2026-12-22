import {
  Code,
  ConnectError,
  createRouterTransport,
  type ServiceImpl,
} from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Toaster } from "../components/ui/sonner";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import { RewardCardService } from "../gen/yaba/v1/reward_card_pb";
import RewardCards from "./RewardCards";

type Cards = ServiceImpl<typeof RewardCardService>;

const card = {
  id: "0b8e7c1a-3f2d-4c5b-9a6e-1d2f3a4b5c6d",
  issuer: "Amex",
  name: "Cobalt",
  region: "Canada",
  rewardType: "Points",
  categories: [
    { category: "Groceries", rate: 3 },
    { category: "Gas", rate: 1 },
  ],
};
const fields = {
  Name: "Cobalt",
  Issuer: "Amex",
  Region: "Canada",
  "Reward type": "Points",
};

function renderPage(
  createRewardCard = vi.fn<Cards["createRewardCard"]>(() => ({})),
) {
  const listRewardCards = vi.fn<Cards["listRewardCards"]>(() => ({
    rewardCards: [card],
  }));
  const createPaymentMethod = vi.fn<
    ServiceImpl<typeof PaymentMethodService>["createPaymentMethod"]
  >(() => ({}));
  const transport = createRouterTransport((router) => {
    router.service(RewardCardService, { listRewardCards, createRewardCard });
    router.service(PaymentMethodService, { createPaymentMethod });
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={queryClient}>
        <RewardCards />
        <Toaster />
      </QueryClientProvider>
    </TransportProvider>,
  );
  return { listRewardCards, createRewardCard, createPaymentMethod };
}

function openNewCard() {
  fireEvent.click(screen.getByRole("button", { name: "New card" }));
  const dialog = within(screen.getByRole("dialog"));
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(dialog.getByLabelText(label), { target: { value } });
  }
  return dialog;
}

it("lists cards and queries with the typed filters", async () => {
  const { listRewardCards } = renderPage();
  expect(await screen.findByText("Groceries 3x, Gas 1x")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Issuer"), {
    target: { value: "Am" },
  });

  await waitFor(() =>
    expect(listRewardCards.mock.lastCall?.[0]).toMatchObject({
      issuer: "Am",
      name: "",
      region: "",
    }),
  );
});

it("creates a card with numeric rates and refreshes the list", async () => {
  const { listRewardCards, createRewardCard } = renderPage();
  const dialog = openNewCard();
  fireEvent.click(dialog.getByRole("button", { name: "Add category" }));
  fireEvent.change(dialog.getByLabelText("Category"), {
    target: { value: "Groceries" },
  });
  fireEvent.change(dialog.getByLabelText("Rate"), { target: { value: "3" } });
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));

  await waitFor(() =>
    expect(createRewardCard.mock.lastCall?.[0]).toMatchObject({
      name: "Cobalt",
      issuer: "Amex",
      region: "Canada",
      rewardType: "Points",
      categories: [{ category: "Groceries", rate: 3 }],
    }),
  );
  expect(await screen.findByText("Card created")).toBeInTheDocument();
  await waitFor(() => expect(listRewardCards).toHaveBeenCalledTimes(2));
});

it("toasts a create error and keeps the dialog open", async () => {
  renderPage(
    vi.fn<Cards["createRewardCard"]>(() => {
      throw new ConnectError("duplicate card", Code.AlreadyExists);
    }),
  );
  fireEvent.click(openNewCard().getByRole("button", { name: "Create" }));

  expect(await screen.findByText(/duplicate card/)).toBeInTheDocument();
  expect(screen.getByText("New reward card")).toBeInTheDocument();
});

it("adds a card as a payment method with only the picked date", async () => {
  const { createPaymentMethod } = renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("Add Amex Cobalt")).toBeInTheDocument();
  fireEvent.click(dialog.getByLabelText("Acquired date"));
  fireEvent.click(screen.getByText("15"));
  fireEvent.click(dialog.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(createPaymentMethod).toHaveBeenCalled());
  const request = createPaymentMethod.mock.lastCall?.[0];
  expect(request?.cardTypeId).toBe(card.id);
  expect(request?.displayName).toBeUndefined();
  expect(request?.acquiredDate).toBeDefined();
  expect(request?.cancelByDate).toBeUndefined();
  expect(await screen.findByText("Payment method added")).toBeInTheDocument();
});
