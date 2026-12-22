import { createRouterTransport } from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it } from "vitest";
import { routes } from "./routes";

it("renders the Dashboard page inside the shell with section links", async () => {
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
});
