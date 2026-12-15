import { CalendarIcon } from "lucide-react";
import type { ComponentProps } from "react";
import type { DateRange } from "react-day-picker";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type TriggerProps = Omit<ComponentProps<typeof Button>, "value" | "onChange">;

function Picker({
  label,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" {...props}>
          <CalendarIcon />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent>{children}</PopoverContent>
    </Popover>
  );
}

export function DatePicker({
  value,
  onChange,
  ...props
}: TriggerProps & { value?: Date; onChange: (date?: Date) => void }) {
  return (
    <Picker label={value?.toLocaleDateString() ?? "Pick a date"} {...props}>
      <Calendar
        mode="single"
        selected={value}
        onSelect={onChange}
        defaultMonth={value}
      />
    </Picker>
  );
}

export function DateRangePicker({
  value,
  onChange,
  ...props
}: TriggerProps & {
  value?: DateRange;
  onChange: (range?: DateRange) => void;
}) {
  return (
    <Picker
      label={
        value?.from
          ? `${value.from.toLocaleDateString()} – ${value.to?.toLocaleDateString() ?? ""}`
          : "Pick a date range"
      }
      {...props}
    >
      <Calendar
        mode="range"
        selected={value}
        onSelect={onChange}
        defaultMonth={value?.from}
      />
    </Picker>
  );
}
