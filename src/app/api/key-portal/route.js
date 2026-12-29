import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getApiKeyAuthSession } from "@/lib/auth/dashboardSession";
import { keyPortalStateById } from "@/lib/auth/keyPortal.js";
import { getApiKeyRecentUsage } from "@/lib/db/index.js";
export const dynamic = "force-dynamic";
export async function GET() {
  const session = await getApiKeyAuthSession((await cookies()).get("key_token")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const state = await keyPortalStateById(session.keyId);
  if (state.error) return NextResponse.json({ error: state.error, exhausted: !!state.exhausted }, { status: state.status });
  const r = state.record;
  const recent = await getApiKeyRecentUsage(r.key, 20);
  return NextResponse.json({
    name: r.name, quota: state.quota, totalRequests: state.total.requests,
    models: r.access?.restricted ? r.access.allow : null,
    recent: recent.map((x) => ({ timestamp: x.timestamp, model: x.model, provider: x.provider, promptTokens: x.promptTokens || 0, completionTokens: x.completionTokens || 0, status: x.status })),
  }, { headers: { "Cache-Control": "no-store" } });
}
