import { render } from "@testing-library/react";
import { Pie, PieChart } from "recharts";
import { expect, it } from "vitest";
import { ChartContainer } from "./chart";

it("wraps a chart in a palette-themed responsive container", () => {
  const { container } = render(
    <ChartContainer>
      <PieChart>
        <Pie data={[{ value: 1 }]} dataKey="value" fill="var(--chart-1)" />
      </PieChart>
    </ChartContainer>,
  );
  expect(container.firstChild).toHaveClass("aspect-video");
  expect(
    container.querySelector(".recharts-responsive-container"),
  ).toBeInTheDocument();
});
