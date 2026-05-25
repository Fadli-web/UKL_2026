import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  // NOTE: Middleware cannot access localStorage (client-side only).
  // Token checking is done client-side via useAuth hook in protected pages.
  return NextResponse.next();
}

export const config = {
  matcher: ["/manager/:path*", "/user/:path*", "/cashier/:path*"],
};