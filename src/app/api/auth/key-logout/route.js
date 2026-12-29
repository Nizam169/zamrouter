import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clearApiKeyAuthCookie } from "@/lib/auth/dashboardSession";
export async function POST() { clearApiKeyAuthCookie(await cookies()); return NextResponse.json({ success: true }); }
