import { createRouterTransport } from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it } from "vitest";
import { routes } from "./routes";

it("renders the shell and navigates via the mobile menu", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <TransportProvider transport={createRouterTransport(() => {})}>
      <QueryClientProvider client={client}>
        <RouterProvider router={createMemoryRouter(routes)} />
      </QueryClientProvider>
    </TransportProvider>,
  );

  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Payment methods" })).toHaveAttribute(
    "href",
    "/payment-methods",
  );

  fireEvent.click(screen.getByRole("button", { name: "Menu" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("link", { name: "Profile" }),
  );
  expect(
    await screen.findByRole("link", { name: "Profile", current: "page" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
