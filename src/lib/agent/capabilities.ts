import type { Capability, AgentRequest } from "./contracts";
export const capabilityRequirements: Record<Capability, { skills: string[]; tools: string[] }> = {
  products: { skills: ["recommendation-decision"], tools: ["query_products"] },
  pricing: { skills: ["recommendation-decision"], tools: ["query_products", "calculate_price"] },
  orders: { skills: ["skill-logistics"], tools: ["query_orders"] },
  logistics: { skills: ["skill-logistics"], tools: ["query_orders", "query_logistics"] },
  "after-sales": { skills: ["after-sales-classification"], tools: ["tool-policies"] },
  faq: { skills: [], tools: ["tool-faq"] },
  handoff: { skills: ["human-handoff-decision"], tools: [] },
  risk: { skills: ["risk-check"], tools: [] },
};
// This independent safety floor cannot be removed by a model-generated Plan.
export function inferCapabilities(request: Pick<AgentRequest, "userInput" | "conversationHistory" | "mandatoryCapabilities">): Capability[] {
  const text = [...request.conversationHistory.filter((m) => m.role === "user").slice(-3).map((m) => m.content), request.userInput].join("\n");
  const rules: [RegExp, Capability][] = [
    [/推荐|坚果|薯片|草莓|商品|送礼|零食|过敏/, "products"],
    [/价格|多少钱|总价|合计|便宜|预算|优惠|满减|折扣|[¥￥]|\d+元/, "pricing"],
    [/订单|SO\d+/i, "orders"], [/物流|快递|到哪|运单/, "logistics"],
    [/退货|退款|破损|变质|漏气|售后|缺件/, "after-sales"],
    [/发货|保存|储存|保质期|优惠券|配送/, "faq"],
    [/人工|投诉|赔偿|中奖|兑奖|转账|保证金/, "handoff"],
  ];
  const found = rules.filter(([pattern]) => pattern.test(text)).map(([, capability]) => capability);
  if (!found.length && !/^(你好|您好|嗨|hello)[！!。\s]*$/i.test(request.userInput)) found.push("handoff");
  return [...new Set<Capability>([...request.mandatoryCapabilities, ...found, "risk"])];
}
export function inputRisk(text: string) { return /中奖|兑奖|转账|保证金|过敏|孕妇|儿童|投诉|变质|不适/.test(text) ? "high" as const : /价格|退款|售后/.test(text) ? "medium" as const : "low" as const; }
