// lib/auth.ts
// Semua fetch sekarang ke /api/auth/... (Next.js proxy) bukan langsung ke Railway
// Ini menghindari CORS error di browser


export interface LoginPayload {
  username: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  password: string;
  role: "CUSTOMER" | "MANAGER" | "CASHIER";
}

export interface AuthResponse {
  data: {
    accessToken: string;
    id: number;
    role: string;
    username: string;
  };
  message: string;
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const res = await fetch(`/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Login gagal");
  return data;
}

export async function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  const res = await fetch(`/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Registrasi gagal");
  return data;
}

export function saveSession(data: AuthResponse["data"]) {
  localStorage.setItem("accessToken", data.accessToken);
  localStorage.setItem("userId", String(data.id));
  localStorage.setItem("userRole", data.role);
  localStorage.setItem("username", data.username);
}

export function clearSession() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("userId");
  localStorage.removeItem("userRole");
  localStorage.removeItem("username");
  
}


export function getSession() {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("accessToken");
  if (!token) return null;
  return {
    token,
    userId: localStorage.getItem("userId"),
    role: localStorage.getItem("userRole"),
    username: localStorage.getItem("username"),
  };
}
