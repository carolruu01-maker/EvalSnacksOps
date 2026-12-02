// Shared by execution risk checks and Eval: never truncate grouped amounts or
// treat quantities (e.g. 合计3袋) as money.
const number = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const end = String.raw`(?!\d|\.\d|,\d)`;
const currency = String.raw`(?:[¥￥]|人民币|\bCNY\b|\bRMB\b)`;
const numeric = (value: string) => Number(value.replaceAll(",", ""));
export function identifyPrices(text: string): number[] {
  const pattern = new RegExp(String.raw`${currency}\s*(${number})${end}|(?<![\d.,])(${number})\s*元`, "gi");
  return [...new Set([...text.matchAll(pattern)].map((m) => numeric(m[1] ?? m[2])))];
}
export function identifyTotals(text: string): number[] {
  // Bare totals are accepted only when the amount ends the clause; a measure
  // word or other trailing text must not silently become a monetary total.
  const pattern = new RegExp(String.raw`(?:合计|总价|应付|实付|总计)(?:金额)?\s*(?:为|是)?[：:\s]*(?:${currency}\s*(${number})${end}|(${number})\s*元|(${number})${end}(?=\s*(?:[，,。；;！!？?\n]|$)))`, "gi");
  return [...text.matchAll(pattern)].map((m) => numeric(m[1] ?? m[2] ?? m[3]));
}
