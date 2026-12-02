import { getStore } from "@/lib/store";
import { createAB, reviewAB } from "@/lib/ops/versions";
import { abInput, abReviewInput } from "@/lib/ops/contracts";
import { apiError, parseBody } from "@/lib/api";
export async function GET() { try { return Response.json(await getStore().read("ab-tests")); } catch(e) { return apiError(e); } }
export async function POST(request: Request) { try { return Response.json(await createAB(await parseBody(request, abInput)), { status: 201 }); } catch(e) { return apiError(e); } }
export async function PATCH(request: Request) { try { return Response.json(await reviewAB(await parseBody(request, abReviewInput))); } catch(e) { return apiError(e); } }
