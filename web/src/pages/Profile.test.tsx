import {
  Code,
  ConnectError,
  createRouterTransport,
  type ServiceImpl,
} from "@connectrpc/connect";
import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Toaster } from "../components/ui/sonner";
import { EmailReminder, UserService } from "../gen/yaba/v1/user_pb";
import Profile from "./Profile";

function renderProfile(impl: Partial<ServiceImpl<typeof UserService>>) {
  const transport = createRouterTransport((router) =>
    router.service(UserService, {
      getProfile: () => ({ profile: { email: "old@example.com" } }),
      ...impl,
    }),
  );
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={new QueryClient()}>
        <Profile />
        <Toaster />
      </QueryClientProvider>
    </TransportProvider>,
  );
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it.each([
  { change: "opts in", saved: [], sent: [EmailReminder.CANCEL_BY] },
  { change: "opts out", saved: [EmailReminder.CANCEL_BY], sent: [] },
])("updates the email and $change", async ({ saved, sent }) => {
  const updateProfile = vi.fn(() => ({}));
  renderProfile({
    getProfile: () => ({
      profile: { email: "old@example.com", emailReminders: saved },
    }),
    updateProfile,
  });
  const checkboxLabel = "Email me before a card's cancel-by date";

  expect(screen.getByLabelText("Email")).toBeDisabled();
  expect(screen.getByLabelText(checkboxLabel)).toBeDisabled();
  await screen.findByDisplayValue("old@example.com");
  type("Email", "new@example.com");
  fireEvent.click(screen.getByLabelText(checkboxLabel));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await screen.findByText("Profile updated");
  expect(updateProfile).toHaveBeenCalledWith(
    expect.objectContaining({ email: "new@example.com", emailReminders: sent }),
    expect.anything(),
  );
});

it("rejects mismatched passwords, then changes the password and clears the form", async () => {
  const changePassword = vi.fn(() => ({}));
  renderProfile({ changePassword });

  type("Current password", "old-pass");
  type("New password", "new-pass");
  type("Confirm password", "typo");
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  await screen.findByText("Passwords do not match");
  expect(changePassword).not.toHaveBeenCalled();

  type("Confirm password", "new-pass");
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  await screen.findByText("Password changed");
  expect(changePassword).toHaveBeenCalledWith(
    expect.objectContaining({
      currentPassword: "old-pass",
      newPassword: "new-pass",
    }),
    expect.anything(),
  );
  expect(screen.getByLabelText("Current password")).toHaveValue("");
});

it("shows the server error when changing the password fails", async () => {
  renderProfile({
    changePassword: () => {
      throw new ConnectError("wrong password", Code.InvalidArgument);
    },
  });

  type("Current password", "bad-pass");
  type("New password", "new-pass");
  type("Confirm password", "new-pass");
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));

  await screen.findByText("wrong password");
});
