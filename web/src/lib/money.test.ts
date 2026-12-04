import { expect, it } from "vitest";
import { formatMoney, parseMoney } from "./money";

it("formats bigint cents as en-US dollars", () => {
  expect(formatMoney(123456n)).toBe("$1,234.56");
  expect(formatMoney(-5n)).toBe("-$0.05");
  expect(formatMoney(0n)).toBe("$0.00");
});

it("parses dollar text to cents and rejects invalid text", () => {
  expect(parseMoney("$1,234.5")).toBe(123450n);
  expect(parseMoney("-3")).toBe(-300n);
  expect(parseMoney("12.")).toBe(1200n);
  expect(parseMoney("")).toBeUndefined();
  expect(parseMoney("abc")).toBeUndefined();
  expect(parseMoney("1.234")).toBeUndefined();
});
