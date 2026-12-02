import { modelState } from "@/lib/admin/models";
import { ModelManager } from "@/components/model-manager";
import { PageHeading } from "@/components/page-heading";
export const dynamic = "force-dynamic";
export const metadata = { title: "模型管理" };
export default async function Page() { return <><PageHeading eyebrow="Model management" title="模型管理" description="持久化默认 Provider 与模型配置；密钥仅在服务端环境中配置。" /><ModelManager initial={await modelState()} /></>; }
