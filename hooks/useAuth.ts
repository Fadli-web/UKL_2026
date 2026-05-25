"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSession, clearSession } from "@/lib/auth";

interface Session {
  token: string;
  userId: string | null;
  role: string | null;
  username: string | null;
}

/**
 * useAuth — protect a page by role.
 * Pass allowedRoles e.g. ["MANAGER"] or ["CUSTOMER", "MANAGER"]
 * Redirects to /auth if not logged in, or to /user if wrong role.
 */
export function useAuth(allowedRoles?: string[]) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/auth/login");
      return;
    }
    if (allowedRoles && !allowedRoles.includes(s.role ?? "")) {
      // Wrong role: redirect to their correct area
      router.replace(s.role === "MANAGER" ? "/manager" : "/user");
      return;
    }
    setSession(s);
    setChecking(false);
  }, []);

  const logout = () => {
    clearSession();
    router.replace("/auth/login");
  };

  return { session, checking, logout };
}