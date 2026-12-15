import { createColumnHelper } from "@tanstack/react-table";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { DataTable, type DataTableFeatures } from "./data-table";

type Row = { name: string; amount: number };

const helper = createColumnHelper<DataTableFeatures, Row>();
const columns = helper.columns([
  helper.accessor("name", { header: "Name" }),
  helper.accessor("amount", { header: "Amount", enableSorting: false }),
]);
const data = [
  "Kim",
  "Bob",
  "Lee",
  "Ann",
  "Dan",
  "Eve",
  "Fay",
  "Gus",
  "Hal",
  "Ivy",
  "Jon",
  "Cal",
].map((name, amount) => ({ name, amount }));

const bodyRows = () => screen.getAllByRole("row").slice(1);

it("sorts by a header and pages through 10 rows at a time", () => {
  render(<DataTable columns={columns} data={data} />);
  const previous = screen.getByRole("button", { name: "Previous" });
  const next = screen.getByRole("button", { name: "Next" });
  expect(bodyRows()).toHaveLength(10);
  expect(previous).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Amount" }),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Name" }));
  expect(bodyRows()[0]).toHaveTextContent("Ann");
  fireEvent.click(screen.getByRole("button", { name: "Name" }));
  expect(bodyRows()[0]).toHaveTextContent("Lee");

  fireEvent.click(next);
  expect(bodyRows()).toHaveLength(2);
  expect(next).toBeDisabled();
  expect(previous).toBeEnabled();
});

it("shows loading over error over empty as one full-width row", () => {
  const { rerender } = render(
    <DataTable columns={columns} data={[]} loading error={new Error("boom")} />,
  );
  expect(screen.getByText("Loading…")).toHaveAttribute("colspan", "2");

  rerender(<DataTable columns={columns} data={[]} error={new Error("boom")} />);
  expect(screen.getByText("boom")).toBeInTheDocument();

  rerender(<DataTable columns={columns} data={[]} />);
  expect(screen.getByText("No results.")).toBeInTheDocument();
});
