import { Code, ConnectError, createRouterTransport } from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Toaster } from "../components/ui/sonner";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import { RewardCardService } from "../gen/yaba/v1/reward_card_pb";
import PaymentMethods from "./PaymentMethods";

function renderPage() {
  const updatePaymentMethod = vi.fn(() => ({}));
  const deletePaymentMethod = vi.fn(() => ({}));
  const transport = createRouterTransport((router) => {
    router.service(PaymentMethodService, {
      listPaymentMethods: () => ({
        paymentMethods: [
          { id: "p1", displayName: "My Freedom", cardTypeId: "c1" },
        ],
      }),
      updatePaymentMethod,
      deletePaymentMethod,
    });
    router.service(RewardCardService, {
      listRewardCards: () => ({
        rewardCards: [{ id: "c1", issuer: "Chase", name: "Freedom" }],
      }),
    });
  });
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={new QueryClient()}>
        <PaymentMethods />
        <Toaster />
      </QueryClientProvider>
    </TransportProvider>,
  );
  return { updatePaymentMethod, deletePaymentMethod };
}

it("lists payment methods with the linked card and saves edits", async () => {
  const { updatePaymentMethod } = renderPage();

  expect(await screen.findByText("Chase Freedom")).toBeInTheDocument();
  expect(screen.getByText("My Freedom")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("Display name"), {
    target: { value: "Renamed" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() =>
    expect(updatePaymentMethod).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "p1",
        cardTypeId: "c1",
        displayName: "Renamed",
      }),
      expect.anything(),
    ),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

it("deletes the clicked payment method", async () => {
  const { deletePaymentMethod } = renderPage();

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

  await waitFor(() =>
    expect(deletePaymentMethod).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p1" }),
      expect.anything(),
    ),
  );
});

it("shows a toast when delete fails", async () => {
  renderPage().deletePaymentMethod.mockImplementation(() => {
    throw new ConnectError("boom", Code.Internal);
  });

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

  expect(await screen.findByText(/boom/)).toBeInTheDocument();
});
