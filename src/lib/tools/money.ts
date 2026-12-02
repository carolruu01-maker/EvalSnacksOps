// Treat the configured decimal rate as an exact fraction. Binary floating point
// turns 45 * (1 - 0.9) into 4.499999..., incorrectly rounding a 5-cent discount to 4.
export function percentageDiscount(subtotalCents: number, rate: number): number {
  const [coefficient, exponent = "0"] = rate.toString().split("e");
  const decimalPlaces = (coefficient.split(".")[1]?.length ?? 0) - Number(exponent);
  const numerator = BigInt(coefficient.replace(".", "")) * 10n ** BigInt(Math.max(0, -decimalPlaces));
  const denominator = 10n ** BigInt(Math.max(0, decimalPlaces));
  const discount = BigInt(subtotalCents) * (denominator - numerator);
  return Number((2n * discount + denominator) / (2n * denominator));
}
