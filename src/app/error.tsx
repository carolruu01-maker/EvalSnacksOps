"use client";
import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div role="alert" className="panel mx-auto max-w-xl p-10 text-center"><AlertTriangle className="mx-auto mb-4 size-8 text-primary" /><h1 className="text-xl font-semibold">页面暂时无法加载</h1><p className="my-4 text-sm text-muted-foreground">请检查服务端数据是否完整后重试。错误编号：{error.digest || "local-error"}</p><Button onClick={reset}><RotateCcw />重试</Button></div>;
}
