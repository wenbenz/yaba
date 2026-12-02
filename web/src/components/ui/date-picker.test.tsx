import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DatePicker, DateRangePicker } from "./date-picker";

it("DatePicker reports the clicked day", () => {
  const onChange = vi.fn();
  render(<DatePicker onChange={onChange} />);

  fireEvent.click(screen.getByRole("button", { name: "Pick a date" }));
  fireEvent.click(screen.getByText("15"));

  expect(onChange.mock.lastCall?.[0].getDate()).toBe(15);
});

it("DateRangePicker labels a partial range and completes it on the second day", () => {
  const from = new Date(2026, 0, 10);
  const onChange = vi.fn();
  render(<DateRangePicker value={{ from }} onChange={onChange} />);
  const trigger = screen.getByRole("button");
  expect(trigger).toHaveTextContent(from.toLocaleDateString());

  fireEvent.click(trigger);
  fireEvent.click(screen.getByText("20"));

  expect(onChange.mock.lastCall?.[0]).toEqual({
    from,
    to: new Date(2026, 0, 20),
  });
});
