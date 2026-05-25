// File ini taruh di: app/api/proxy/route.ts
// Universal proxy ke Railway backend — menghindari CORS

import { NextRequest, NextResponse } from "next/server";

const BASE = process.env.NEXT_PUBLIC_BASE_URL || "https://cafe-pos-backend-production.up.railway.app";

async function handler(req: NextRequest) {
  const path = req.nextUrl.searchParams.get("path") || "";
  const url = `${BASE}${path}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const auth = req.headers.get("authorization");
  if (auth) headers["Authorization"] = auth;

  let body: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    try { body = JSON.stringify(await req.json()); } catch { body = undefined; }
  }

  try {
    const res = await fetch(url, { method: req.method, headers, body });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    console.error("[proxy] error:", err);
    return NextResponse.json({ message: "Proxy error" }, { status: 502 });
  }
}

export const GET    = handler;
export const POST   = handler;
export const PUT    = handler;
export const DELETE = handler;