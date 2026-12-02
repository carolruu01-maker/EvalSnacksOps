import "server-only";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { productSchema, activitySchema, couponSchema, orderSchema, logisticsSchema, schemas } from "@/lib/types";
import { RegistryError } from "@/lib/registry/errors";
import { percentageDiscount } from "@/lib/tools/money";

function defineTool<I extends z.ZodType, O extends z.ZodType>(input: I, output: O, run: (input: z.infer<I>) => Promise<z.infer<O>>) {
  return { input, output, async execute(value: unknown) { return output.parse(await run(input.parse(value))); } };
}
const activeAt = (item: { status: string; startsAt: string; endsAt: string }, now: number) => item.status === "active" && Date.parse(item.startsAt) <= now && Date.parse(item.endsAt) >= now;
const cents = (amount: number) => Math.round(amount * 100);
const money = (amount: number) => amount / 100;
const products = defineTool(z.strictObject({ query: z.string().max(100).optional(), category: z.string().max(50).optional(), maxPrice: z.number().nonnegative().optional(), excludeAllergens: z.array(z.string()).max(20).optional(), inStockOnly: z.boolean().optional() }), z.object({ products: z.array(productSchema), total: z.number().int() }), async (input) => {
  const rows = (await getStore().read("products")).filter((p) => (!input.query || [p.name, p.description, p.flavor, ...p.tags].join(" ").includes(input.query)) && (!input.category || p.category === input.category) && (input.maxPrice === undefined || p.price <= input.maxPrice) && (!input.inStockOnly || p.stock > 0) && !input.excludeAllergens?.some((a) => p.allergens.includes(a)));
  return { products: rows, total: rows.length };
});
const activities = defineTool(z.strictObject({ activeOnly: z.boolean().default(true) }), z.object({ activities: z.array(activitySchema) }), async ({ activeOnly }) => ({ activities: (await getStore().read("activities")).filter((a) => !activeOnly || activeAt(a, Date.now())) }));
const coupons = defineTool(z.strictObject({ userId: z.string().optional(), amount: z.number().nonnegative().optional(), productIds: z.array(z.string()).optional(), activeOnly: z.boolean().default(true) }), z.object({ coupons: z.array(couponSchema), isNewCustomer: z.boolean() }), async (input) => {
  const user = input.userId ? (await getStore().read("users")).find((u) => u.id === input.userId) : undefined;
  if (input.userId && !user) throw new RegistryError(404, "USER_NOT_FOUND", "用户不存在，不能推断新客资格。");
  const isNewCustomer = !!user && user.isNewCustomer && user.historicalOrderIds.length === 0;
  return { isNewCustomer, coupons: (await getStore().read("coupons")).filter((c) => (!input.activeOnly || activeAt(c, Date.now())) && (!c.newCustomerOnly || isNewCustomer) && (input.amount === undefined || input.amount >= c.threshold) && (!input.productIds?.length || !c.applicableProductIds.length || input.productIds.some((id) => c.applicableProductIds.includes(id)))) };
});
const priceInput = z.strictObject({ items: z.array(z.strictObject({ productId: z.string().min(1), quantity: z.number().int().min(1).max(999) })).min(1).max(50), userId: z.string().optional(), couponCode: z.string().optional(), activityId: z.string().optional() });
const priceOutput = z.object({ currency: z.literal("CNY"), items: z.array(z.object({ productId: z.string(), name: z.string(), quantity: z.number().int(), unitPrice: z.number(), subtotal: z.number() })), subtotal: z.number(), discount: z.number(), total: z.number(), appliedPromotion: z.string().nullable(), note: z.string() });
const calculatePrice = defineTool(priceInput, priceOutput, async (input) => {
  if (input.couponCode && input.activityId) throw new RegistryError(422, "PROMOTION_CONFLICT", "当前演示规则不支持活动与优惠券叠加。");
  const allProducts = await getStore().read("products");
  const merged = new Map<string, number>();
  input.items.forEach((item) => merged.set(item.productId, (merged.get(item.productId) || 0) + item.quantity));
  const items = [...merged].map(([productId, quantity]) => {
    const p = allProducts.find((p) => p.id === productId);
    if (!p) throw new RegistryError(404, "PRODUCT_NOT_FOUND", `商品 ${productId} 不存在。`);
    if (p.stock < quantity) throw new RegistryError(422, "INSUFFICIENT_STOCK", `${p.name} 库存不足。`);
    return { productId, name: p.name, quantity, unitPrice: p.price, subtotal: money(cents(p.price) * quantity) };
  });
  const subtotalCents = items.reduce((sum, item) => sum + cents(item.subtotal), 0);
  let discountCents = 0; let appliedPromotion: string | null = null;
  const eligibleSubtotal = (ids: string[]) => items.filter((i) => !ids.length || ids.includes(i.productId)).reduce((sum, i) => sum + cents(i.subtotal), 0);
  if (input.couponCode) {
    const coupon = (await getStore().read("coupons")).find((c) => c.code === input.couponCode);
    if (!coupon || !activeAt(coupon, Date.now())) throw new RegistryError(422, "COUPON_UNAVAILABLE", "优惠券不存在或不在有效期内。");
    const eligible = eligibleSubtotal(coupon.applicableProductIds);
    if (!eligible || eligible < cents(coupon.threshold)) throw new RegistryError(422, "THRESHOLD_NOT_MET", "适用商品金额未达到优惠券门槛。");
    if (coupon.newCustomerOnly) {
      const user = (await getStore().read("users")).find((u) => u.id === input.userId);
      if (!user?.isNewCustomer || user.historicalOrderIds.length) throw new RegistryError(422, "NEW_CUSTOMER_ONLY", "当前用户不具备新客资格。");
    }
    if (coupon.type === "percentage" && coupon.rate === null) throw new RegistryError(422, "INVALID_COUPON", "折扣券缺少折扣率。");
    discountCents = Math.min(eligible, coupon.type === "fixed" ? cents(coupon.discount) : percentageDiscount(eligible, coupon.rate!));
    appliedPromotion = coupon.name;
  }
  if (input.activityId) {
    const activity = (await getStore().read("activities")).find((a) => a.id === input.activityId);
    if (!activity || !activeAt(activity, Date.now())) throw new RegistryError(422, "ACTIVITY_UNAVAILABLE", "活动不存在或不在有效期内。");
    const eligible = eligibleSubtotal(activity.applicableProductIds);
    if (!eligible || eligible < cents(activity.threshold)) throw new RegistryError(422, "THRESHOLD_NOT_MET", "适用商品金额未达到活动门槛。");
    discountCents = Math.min(eligible, cents(activity.discount)); appliedPromotion = activity.name;
  }
  return { currency: "CNY" as const, items, subtotal: money(subtotalCents), discount: money(discountCents), total: money(subtotalCents - discountCents), appliedPromotion, note: "按当前演示商品价格计算，不含运费；未下单、未扣减库存。" };
});
const orders = defineTool(z.strictObject({ orderId: z.string().min(1).max(100), userId: z.string().optional() }), z.object({ order: orderSchema.nullable() }), async ({ orderId, userId }) => ({ order: (await getStore().read("orders")).find((o) => o.id === orderId && (!userId || o.userId === userId)) ?? null }));
const logistics = defineTool(z.strictObject({ orderId: z.string().min(1).max(100) }), z.object({ logistics: logisticsSchema.nullable() }), async ({ orderId }) => ({ logistics: (await getStore().read("logistics")).find((l) => l.orderId === orderId) ?? null }));
const policies = defineTool(z.strictObject({}), z.object({ policies: schemas["return-policies"] }), async () => ({ policies: await getStore().read("return-policies") }));
const faq = defineTool(z.strictObject({ query: z.string().max(2000) }), z.object({ entries: schemas.faq }), async ({ query }) => ({ entries: (await getStore().read("faq")).filter((f) => f.keywords.some((k) => query.includes(k))) }));
export const definitions = { query_products: products, query_activities: activities, query_coupons: coupons, calculate_price: calculatePrice, query_orders: orders, query_logistics: logistics, "tool-products": products, "tool-orders": orders, "tool-logistics": logistics, "tool-policies": policies, "tool-faq": faq };
export type ToolId = keyof typeof definitions;
