import type { Metadata } from "next";
import { Toaster } from "sonner";
import { Shell } from "@/components/shell";
import "./globals.css";
export const metadata: Metadata = { title: { default: "SnackOps · Agent 工作台", template: "%s · SnackOps" }, description: "零食电商客服 Agent 运营工作台" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><Shell>{children}</Shell><Toaster position="top-right" richColors closeButton /></body></html>;
}
