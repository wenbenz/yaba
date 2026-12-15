import { useState, type ComponentProps } from "react";
import { formatMoney, parseMoney } from "../../lib/money";
import { Input } from "./input";

export function MoneyInput({
  value,
  onChange,
  onBlur,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value?: bigint;
  onChange: (cents: bigint | undefined) => void;
}) {
  const [text, setText] = useState<string>();
  return (
    <Input
      inputMode="decimal"
      {...props}
      value={text ?? (value === undefined ? "" : formatMoney(value))}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseMoney(e.target.value));
      }}
      onBlur={(e) => {
        setText(undefined);
        onBlur?.(e);
      }}
    />
  );
}
