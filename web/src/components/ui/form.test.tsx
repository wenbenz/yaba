import { zodResolver } from "@hookform/resolvers/zod";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import { Button } from "./button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./form";
import { Input } from "./input";
import { MoneyInput } from "./money-input";

const schema = z.object({
  name: z.string().min(1, "Required"),
  amount: z.bigint({ error: "Enter an amount" }),
});

type Values = z.infer<typeof schema>;

function TestForm({ onSubmit }: { onSubmit: (values: Values) => void }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "" },
  });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Amount</FormLabel>
              <FormControl>
                <MoneyInput {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Save</Button>
      </form>
    </Form>
  );
}

it("shows Zod errors on invalid fields and does not submit", async () => {
  const onSubmit = vi.fn();
  render(<TestForm onSubmit={onSubmit} />);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Required")).toBeInTheDocument();
  expect(screen.getByText("Enter an amount")).toBeInTheDocument();
  const name = screen.getByLabelText("Name");
  expect(name).toHaveAttribute("aria-invalid", "true");
  expect(name).toHaveAccessibleDescription("Required");
  expect(screen.getByText("Name")).toHaveAttribute("data-error", "true");
  expect(onSubmit).not.toHaveBeenCalled();
});

it("formats the typed amount on blur and submits parsed cents", async () => {
  const onSubmit = vi.fn();
  render(<TestForm onSubmit={onSubmit} />);

  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Rent" },
  });
  const amount = screen.getByLabelText("Amount");
  fireEvent.change(amount, { target: { value: "$1,234.5" } });
  expect(amount).toHaveValue("$1,234.5");
  fireEvent.blur(amount);
  expect(amount).toHaveValue("$1,234.50");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      { name: "Rent", amount: 123450n },
      expect.anything(),
    ),
  );
});
