const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatMoney(cents: bigint): string {
  return usd.format(Number(cents) / 100);
}

export function parseMoney(text: string): bigint | undefined {
  const [, sign, int, frac = ""] =
    /^(-?)(\d*)(?:\.(\d{0,2}))?$/.exec(text.replace(/[$,\s]/g, "")) ?? [];
  if (!int && !frac) return undefined;
  const cents = BigInt(int || "0") * 100n + BigInt(frac.padEnd(2, "0"));
  return sign ? -cents : cents;
}
