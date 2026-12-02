import { opsOverview } from "@/lib/ops/overview";
export const dynamic = "force-dynamic";
export async function GET() { return Response.json(await opsOverview()); }
