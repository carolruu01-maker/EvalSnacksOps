import { cn } from "@/lib/utils";
export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "warning" }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap", { "bg-stone-100 text-stone-600": tone === "neutral", "bg-emerald-50 text-emerald-800": tone === "success", "bg-orange-50 text-orange-800": tone === "warning" })}>{children}</span>;
}
