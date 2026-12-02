import { Inbox } from "lucide-react";
export function EmptyState({ title = "暂无记录", description = "运行一次演练后，结果将显示在这里。" }: { title?: string; description?: string }) {
  return <div className="flex min-h-48 flex-col items-center justify-center gap-3 p-8 text-center"><Inbox className="size-8 text-stone-400" /><p className="font-medium">{title}</p><p className="text-sm text-muted-foreground">{description}</p></div>;
}
