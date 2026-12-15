import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";
import { ResponsiveContainer } from "recharts";

export function ChartContainer({
  className,
  children,
  ...props
}: ComponentProps<"div"> & { children: ReactElement }) {
  return (
    <div
      className={cn(
        "aspect-video text-xs [&_.recharts-cartesian-grid_line]:stroke-border [&_.recharts-default-tooltip]:!bg-popover [&_.recharts-text]:fill-muted-foreground",
        className,
      )}
      {...props}
    >
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  );
}
