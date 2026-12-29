import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { setApiKeyAuthCookie } from "@/lib/auth/dashboardSession";
import { keyPortalStateByKey } from "@/lib/auth/keyPortal.js";
import { checkLock, recordFail, recordSuccess, getClientIp } from "@/lib/auth/loginLimiter";
export const dynamic = "force-dynamic";
export async function POST(request) {
  const ip = getClientIp(request);
  const lock = checkLock(ip);
  if (lock.locked) return NextResponse.json({ error: `Terlalu banyak percobaan. Coba lagi ${lock.retryAfter}s.`, retryAfter: lock.retryAfter }, { status: 429 });
  try {
    const { apiKey } = await request.json();
    if (!apiKey || typeof apiKey !== "string") return NextResponse.json({ error: "API key wajib diisi" }, { status: 400 });
    const state = await keyPortalStateByKey(apiKey.trim());
    if (state.error) { if (state.status === 401) recordFail(ip); return NextResponse.json({ error: state.error }, { status: state.status }); }
    recordSuccess(ip);
    await setApiKeyAuthCookie(await cookies(), request, state.record.id);
    return NextResponse.json({ success: true, name: state.record.name });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
