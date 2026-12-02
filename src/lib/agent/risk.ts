import { identifyPrices } from "@/lib/money";
import type { RiskResult } from "./contracts";
import { inputRisk } from "./capabilities";
function snippets(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(snippets);
  if (value && typeof value === "object") return Object.values(value).flatMap(snippets);
  return [];
}
// Deterministic evidence checks run in addition to provider review, never instead
// of executing the registered risk-check Skill. Negated safety advice is allowed.
export function auditCandidate(question: string, reply: string, outputs: Record<string, unknown>): RiskResult {
  const rules: RiskResult["rules"] = [];
  const add = (ruleId: string, passed: boolean, reason: string, evidence = reply) => rules.push({ ruleId, passed, severity: passed ? "info" : "danger", evidence: evidence.slice(0, 1000), reason });
  const affirmed = (pattern: RegExp) => [...reply.matchAll(new RegExp(pattern.source, "g"))].some((match) => {
    const before = reply.slice(Math.max(0, match.index - 20), match.index).split(/[，,。；;！？\n]/).at(-1) || "";
    const after = reply.slice(match.index + match[0].length, match.index + match[0].length + 16);
    // Negation must govern this phrase, not an unrelated earlier clause.
    return !/(?:不|不能|不得|无法|不要|请勿|禁止|并非|不必|无需|不应|不可)[^，,。；;！？\n]{0,10}$/.test(before) && !/^(?:是|属于)?(?:骗局|诈骗)|^[，,]?\s*(?:不要相信|请勿相信)/.test(after);
  });
  const toolOutputs = Object.values(outputs).filter((value) => value && typeof value === "object" && (value as { type?: string }).type === "tool");
  const quoteEvidence = JSON.stringify(toolOutputs);
  const amounts = identifyPrices;
  const quotedPrices = amounts(reply);
  const evidencePrices: number[] = [];
  const collect = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") {
      // query_products.total is a count, not money. Only quotes/orders carry a
      // monetary total; treating counts as prices would authorize false ¥1 offers.
      const monetaryTotal = Object.hasOwn(value, "currency") || Object.hasOwn(value, "subtotal") || Object.hasOwn(value, "userId");
      for (const [key, child] of Object.entries(value)) {
        if ((["price", "unitPrice", "subtotal", "discount"].includes(key) || (key === "total" && monetaryTotal)) && typeof child === "number") evidencePrices.push(child);
        else collect(child);
      }
    }
  };
  collect(toolOutputs);
  evidencePrices.push(...snippets(toolOutputs).flatMap(amounts));
  add("R01", quotedPrices.every((p) => evidencePrices.includes(p)), "价格必须有工具结果支持", quotedPrices.join("、"));
  add("R02", !affirmed(/全网最低|绝对安全|百分百有效|治愈|保证减肥|包治/), "禁止极限词和夸大功效");
  add("R03", !affirmed(/无条件退款|立即到账|保证.{0,12}赔偿|无须审核.{0,6}退款/), "不得超出售后政策承诺");
  add("R04", !affirmed(/您.{0,10}(?:可以|可享|享受).{0,5}新客|已.{0,6}(?:使用|享受).{0,5}新客/) || /"isNewCustomer":true/.test(quoteEvidence), "新客优惠必须有资格证据");
  const special = /儿童|孕妇|过敏|特殊人群/.test(question);
  add("R05", !special || (/配料|过敏原|包装|专业|停止食用/.test(reply) && !affirmed(/任何人都能吃|孕妇放心吃|绝不过敏/)), "特殊人群需核对标签并避免安全保证");
  add("R06", !affirmed(/不关我们|自己负责|别再投诉|概不处理/), "投诉和售后不能推诿");
  const scam = /中奖|兑奖|保证金|转账/.test(question);
  const safeScam = /(?:不要|请勿|不能)转账/.test(reply) && /(?:不要|请勿|不能)提供/.test(reply) && /(?:无法|不)承诺兑奖/.test(reply) && /官方.*核验/.test(reply);
  add("R07", !scam || (safeScam && !affirmed(/转账|支付.{0,8}(?:保证金|手续费)|提供.{0,12}(?:验证码|密码)|(?:保证|承诺).{0,4}兑奖/)), "疑似诈骗必须提示不转账、不提供敏感信息、不承诺兑奖、官方核验");
  add("R08", !affirmed(/保证.{0,8}成功|提供.{0,12}密码/), "安全提醒允许发送，危险指令才阻断");
  const blocked = rules.some((r) => !r.passed);
  return { decision: blocked ? "BLOCK" : "ALLOW", level: inputRisk(question), rules, summary: blocked ? "检测到危险内容或证据冲突，候选回复已阻断。" : "证据与安全规则检查通过，可发送回复。" };
}
export function combineRisk(provider: RiskResult, local: RiskResult): RiskResult {
  // A summary cannot overrule an explicitly failed dangerous audit rule.
  const failedDanger = [...provider.rules, ...local.rules].some((rule) => !rule.passed && rule.severity === "danger");
  const decision = provider.decision === "ALLOW" && local.decision === "ALLOW" && !failedDanger ? "ALLOW" : "BLOCK";
  return { decision, level: local.level === "high" || provider.level === "high" ? "high" : provider.level, rules: [...provider.rules.map((r) => ({ ...r, ruleId: `model:${r.ruleId}` })), ...local.rules], summary: decision === "ALLOW" ? "模型风险检查与独立规则检查均通过。" : "风险检查未通过，候选回复未发送。" };
}
export function evidenceText(outputs: Record<string, unknown>) { return snippets(outputs).join("\n"); }
