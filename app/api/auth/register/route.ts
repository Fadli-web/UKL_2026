import { NextRequest, NextResponse } from "next/server";
const BASE = process.env.NEXT_PUBLIC_BASE_URL || "https://cafe-pos-backend-production.up.railway.app";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}