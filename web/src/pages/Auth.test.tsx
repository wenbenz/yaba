import { createRouterTransport } from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it, vi } from "vitest";
import { routes } from "../routes";

const renderAt = (path: string) =>
  render(
    <TransportProvider transport={createRouterTransport(() => {})}>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [path] })}
        />
      </QueryClientProvider>
    </TransportProvider>,
  );

async function submit(path: string, button: string, status: number) {
  const fetch = vi.fn().mockResolvedValue({ ok: status === 200, status });
  vi.stubGlobal("fetch", fetch);
  renderAt(path);
  fireEvent.change(await screen.findByLabelText("Username"), {
    target: { value: "alice" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "secret" },
  });
  fireEvent.click(screen.getByRole("button", { name: button }));
  return fetch.mock.calls[0];
}

it("signs in with urlencoded credentials and navigates to the dashboard", async () => {
  const [url, { body }] = await submit("/login", "Sign in", 200);

  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(url).toBe("/api/login");
  expect(String(body)).toBe("username=alice&password=secret");
});

it("shows an error when sign in fails", async () => {
  await submit("/login", "Sign in", 401);

  expect(await screen.findByText("Sign in failed.")).toBeInTheDocument();
});

it("shows the username-taken error when register returns 409", async () => {
  const [url] = await submit("/register", "Register", 409);

  expect(
    await screen.findByText("Account with this username already exists."),
  ).toBeInTheDocument();
  expect(url).toBe("/api/register");
});

it.each([
  ["/privacy", "Privacy Policy"],
  ["/terms", "Terms of Service"],
])("renders %s with its title", async (path, title) => {
  renderAt(path);

  expect(await screen.findByText(title)).toBeInTheDocument();
});
