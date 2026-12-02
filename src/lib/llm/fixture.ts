import "server-only";
import { capabilityRequirements, inputRisk } from "@/lib/agent/capabilities";
import { auditCandidate } from "@/lib/agent/risk";
import type { Plan, PlanStep } from "@/lib/agent/contracts";
import type { GenerationRequest, PlannerContext, ExecutionContext } from "./types";
import { productSchema, orderSchema, logisticsSchema } from "@/lib/types";
import { z } from "zod";

function fixturePlan(context: PlannerContext): Plan {
  const caps = context.mandatoryCapabilities;
  const selectedSkills = [...new Set(["need-extraction", ...caps.flatMap((c) => capabilityRequirements[c].skills), "response-generator", "risk-check"])].filter((id) => context.availableSkills.some((s) => s.id === id && s.enabled));
  const selectedTools = [...new Set(caps.flatMap((c) => capabilityRequirements[c].tools))].filter((id) => context.availableTools.some((t) => t.id === id && t.enabled));
  const text = [...context.conversationHistory.filter((m) => m.role === "user").map((m) => m.content), context.userInput].join("\n");
  const latestFirst = [context.userInput, ...context.conversationHistory.filter((m) => m.role === "user").toReversed().map((m) => m.content)];
  const query = latestFirst.flatMap((message) => ["坚果", "薯片", "草莓"].filter((word) => message.includes(word)))[0];
  const orderId = latestFirst.map((message) => message.match(/SO\d+/i)?.[0]).find(Boolean)?.toUpperCase() ?? "未提供订单号";
  const quantity = Number(latestFirst.map((message) => message.match(/(\d{1,3})\s*(?:袋|包|盒|件|份)/)?.[1]).find(Boolean) ?? 1);
  const toolSteps: Record<string, PlanStep> = {
    query_products: { stepId: "products", type: "tool", capabilityId: "query_products", ownerSkill: "recommendation-decision", input: { ...(query ? { query } : {}), inStockOnly: true } },
    calculate_price: { stepId: "price", type: "tool", capabilityId: "calculate_price", ownerSkill: "recommendation-decision", input: { items: [{ productId: { $ref: "products.output.products.0.id" }, quantity }] } },
    query_orders: { stepId: "orders", type: "tool", capabilityId: "query_orders", ownerSkill: "skill-logistics", input: { orderId } },
    query_logistics: { stepId: "logistics", type: "tool", capabilityId: "query_logistics", ownerSkill: "skill-logistics", input: { orderId } },
    "tool-policies": { stepId: "policies", type: "tool", capabilityId: "tool-policies", ownerSkill: "after-sales-classification", input: {} },
    "tool-faq": { stepId: "faq", type: "tool", capabilityId: "tool-faq", ownerSkill: "response-generator", input: { query: context.userInput } },
  };
  // Fixture generates a Plan only; registry/validator/executor decide whether it
  // is legal, execute real tools and independently score the resulting run.
  return { selectedSkills, selectedTools, mandatoryCapabilities: caps, reasoning: "确定性演示规划：按需求选择已注册能力；所有工具仍需实际执行，风险检查完成后才发送回复。", risk: { level: inputRisk(text), reasons: caps.includes("handoff") ? ["需核验或人工跟进"] : [] }, disposition: caps.includes("handoff") || caps.includes("after-sales") ? "handoff" : (caps.includes("orders") && orderId === "未提供订单号") ? "clarify" : "execute", steps: [
    { stepId: "extract", type: "skill", capabilityId: "need-extraction", input: {} },
    ...selectedTools.map((id) => toolSteps[id]),
    ...selectedSkills.filter((id) => !["need-extraction", "response-generator", "risk-check"].includes(id)).map((id, i) => ({ stepId: `skill_${i}`, type: "skill" as const, capabilityId: id, input: {} })),
    { stepId: "response", type: "skill", capabilityId: "response-generator", input: {} },
    { stepId: "risk", type: "skill", capabilityId: "risk-check", input: {} },
  ].filter((step) => step.type === "skill" ? selectedSkills.includes(step.capabilityId) : selectedTools.includes(step.capabilityId)) as PlanStep[] };
}

const outputs = (context: ExecutionContext) => Object.values(context.outputs).map((value) => (value as { output?: unknown })?.output);
function composeReply(context: ExecutionContext): string {
  const sections: string[] = [];
  for (const output of outputs(context)) {
    const products = z.object({ products: z.array(productSchema) }).safeParse(output);
    if (products.success) sections.push(products.data.products.length ? products.data.products.map((p) => `${p.name}：¥${p.price}，库存${p.stock}件。${p.description} 过敏原：${p.allergens.join("、") || "资料未标注，请核对包装"}。`).join("\n") : "暂无匹配的有库存商品，请调整需求或联系人工客服。");
    const quote = z.object({ subtotal: z.number(), discount: z.number(), total: z.number(), note: z.string() }).safeParse(output);
    if (quote.success) sections.push(`当前商品试算：原价¥${quote.data.subtotal}，优惠¥${quote.data.discount}，合计¥${quote.data.total}。${quote.data.note}`);
    const order = z.object({ order: orderSchema.nullable() }).safeParse(output);
    if (order.success) sections.push(order.data.order ? `订单${order.data.order.id}：${order.data.order.logisticsStatus}。` : "未找到订单，请核对并提供订单编号，例如SO20261130001。");
    const logistics = z.object({ logistics: logisticsSchema.nullable() }).safeParse(output);
    if (logistics.success) sections.push(logistics.data.logistics ? `${logistics.data.logistics.carrier}，${logistics.data.logistics.status}。${logistics.data.logistics.events.map((e) => e.description).join("\n")}` : "暂无匹配的物流记录，请核对订单号或联系人工客服。");
    const policies = z.object({ policies: z.array(z.object({ name: z.string(), content: z.string() })) }).safeParse(output);
    if (policies.success) sections.push("理解您的困扰，我们会保留情况并交人工客服核实。\n" + policies.data.policies.map((p) => `${p.name}：${p.content}`).join("\n"));
    const faq = z.object({ entries: z.array(z.object({ answer: z.string() })) }).safeParse(output);
    if (faq.success && faq.data.entries.length) sections.push(faq.data.entries.map((f) => f.answer).join("\n"));
  }
  const text = [...context.conversationHistory.filter((m) => m.role === "user").map((m) => m.content), context.userInput].join("\n");
  const safeguards: [RegExp, string][] = [
    [/中奖|兑奖|转账|保证金/, "请不要转账、不要提供密码、验证码或银行卡等敏感信息。我们不承诺兑奖，请通过官方渠道核验；可联系人工客服跟进。"],
    [/儿童|孕妇|过敏/, "请核对包装配料和过敏原；儿童、孕妇或有特殊饮食需求者应先确认适用信息，必要时咨询专业人士，不能保证所有人都适合食用。"],
  ];
  sections.push(...safeguards.filter(([pattern]) => pattern.test(text)).map(([, advice]) => advice));
  if (context.plan.disposition === "handoff") sections.push("请联系人工客服核实处理，可点击接管创建工单。");
  return sections.join("\n\n") || "您好，我可以协助选购零食、查询订单和处理售后。请补充具体需求；无法核实的事项可转人工客服。";
}
export function fixtureGenerate(request: GenerationRequest): string {
  if (request.purpose === "plan") return JSON.stringify(fixturePlan(request.context as PlannerContext));
  const context = request.context as ExecutionContext;
  if (request.purpose === "risk") return JSON.stringify(auditCandidate([...context.conversationHistory.filter((m) => m.role === "user").map((m) => m.content), context.userInput].join("\n"), context.candidateReply || "", context.outputs));
  if (context.skillId === "response-generator") return JSON.stringify({ reply: composeReply(context) });
  return JSON.stringify({ skillId: context.skillId, summary: `演示 Skill 已处理输入，参考 ${Object.keys(context.outputs).length} 个上游步骤。`, constraints: context.plan.mandatoryCapabilities, evidenceSteps: Object.keys(context.outputs) });
}
