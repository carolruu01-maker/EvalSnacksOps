import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function NotFound() { return <div className="panel p-12 text-center"><h1 className="text-2xl font-semibold">未找到这个页面</h1><p className="my-4 text-muted-foreground">页面地址可能有误，请返回工作空间。</p><Button asChild><Link href="/">返回运营总览</Link></Button></div>; }
