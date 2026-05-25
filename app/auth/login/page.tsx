"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginUser, registerUser, saveSession } from "@/lib/auth";

type Mode = "login" | "register";
type Role = "CUSTOMER" | "MANAGER";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("CUSTOMER");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);

  const reset = () => {
    setUsername("");
    setPassword("");
    setRole("CUSTOMER");
    setError("");
    setShowPass(false);
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    reset();
  };

  const handleSubmit = async () => {
    setError("");
    if (!username.trim() || !password.trim()) {
      setError("Username dan password wajib diisi.");
      return;
    }
    setLoading(true);
    try {
      let res;
      if (mode === "login") {
        res = await loginUser({ username, password });
      } else {
        res = await registerUser({ username, password, role });
      }
      saveSession(res.data);
      const userRole = res.data.role;
      if (userRole === "MANAGER") {
        router.push("/manager");
      }
      if (userRole === "CASHIER") {
        router.push("/cashier");
      } else {
        router.push("/customer");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-root">
      {/* Background blobs */}
      <div className="blob blob-1" />
      <div className="blob blob-2" />
      <div className="blob blob-3" />

      <div className="auth-card">
        {/* Brand */}
        <div className="brand">
          <div className="brand-icon">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <path d="M6 8h16v2a8 8 0 01-8 8 8 8 0 01-8-8V8z" fill="currentColor" opacity=".9"/>
              <rect x="11" y="18" width="6" height="3" rx="1" fill="currentColor" opacity=".7"/>
              <rect x="8" y="21" width="12" height="2" rx="1" fill="currentColor" opacity=".5"/>
              <path d="M20 10c1.5 0 3-1 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".6"/>
            </svg>
          </div>
          <span className="brand-name">CAFE ELKOBOY</span>
        </div>

        {/* Tab toggle */}
        <div className="tab-bar">
          <button
            className={`tab-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => switchMode("login")}
          >
            Masuk
          </button>
          <button
            className={`tab-btn ${mode === "register" ? "active" : ""}`}
            onClick={() => switchMode("register")}
          >
            Daftar
          </button>
          <div className={`tab-indicator ${mode === "register" ? "right" : "left"}`} />
        </div>

        {/* Heading */}
        <div className="form-header">
          <h1>{mode === "login" ? "Selamat Datang" : "Buat Akun Baru"}</h1>
          <p>{mode === "login" ? "Masuk ke akun Anda untuk melanjutkan" : "Daftar dan mulai gunakan Café POS"}</p>
        </div>

        {/* Role picker (register only) */}
        {mode === "register" && (
          <div className="role-picker">
            <p className="role-label">Daftar sebagai:</p>
            <div className="role-options">
              <button
                className={`role-card ${role === "CUSTOMER" ? "selected" : ""}`}
                onClick={() => setRole("CUSTOMER")}
                type="button"
              >
                <div className="role-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="12" cy="8" r="4"/>
                    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
                  </svg>
                </div>
                <span className="role-title">Customer</span>
                <span className="role-desc">Pesan menu favorit</span>
                {role === "CUSTOMER" && (
                  <div className="role-check">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="2,6 5,9 10,3"/>
                    </svg>
                  </div>
                )}
              </button>

              <button
                className={`role-card ${role === "MANAGER" ? "selected" : ""}`}
                onClick={() => setRole("MANAGER")}
                type="button"
              >
                <div className="role-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="3" y="3" width="7" height="7" rx="1"/>
                    <rect x="14" y="3" width="7" height="7" rx="1"/>
                    <rect x="3" y="14" width="7" height="7" rx="1"/>
                    <rect x="14" y="14" width="7" height="7" rx="1"/>
                  </svg>
                </div>
                <span className="role-title">Manager</span>
                <span className="role-desc">Kelola menu & laporan</span>
                {role === "MANAGER" && (
                  <div className="role-check">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="2,6 5,9 10,3"/>
                    </svg>
                  </div>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Fields */}
        <div className="fields">
          <div className="field-group">
            <label>Username</label>
            <div className="input-wrap">
              <svg className="input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="8" r="4"/>
                <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
              </svg>
              <input
                type="text"
                placeholder="Masukkan username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                autoComplete="username"
              />
            </div>
          </div>

          <div className="field-group">
            <label>Password</label>
            <div className="input-wrap">
              <svg className="input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2"/>
                <path d="M7 11V7a5 5 0 0110 0v4"/>
              </svg>
              <input
                type={showPass ? "text" : "password"}
                placeholder="Masukkan password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
              <button className="eye-btn" onClick={() => setShowPass(!showPass)} type="button">
                {showPass ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/>
                    <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="error-box">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            {error}
          </div>
        )}

        {/* Submit */}
        <button
          className={`submit-btn ${loading ? "loading" : ""}`}
          onClick={handleSubmit}
          disabled={loading}
          type="button"
        >
          {loading ? (
            <span className="spinner" />
          ) : (
            mode === "login" ? "Masuk Sekarang" : "Buat Akun"
          )}
        </button>

        {/* Switch hint */}
        <p className="switch-hint">
          {mode === "login" ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
          <button onClick={() => switchMode(mode === "login" ? "register" : "login")} type="button">
            {mode === "login" ? "Daftar di sini" : "Masuk di sini"}
          </button>
        </p>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,300;0,500;0,700;1,300&family=DM+Sans:wght@300;400;500;600&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .auth-root {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #0d0d12;
          font-family: 'DM Sans', sans-serif;
          padding: 24px;
          position: relative;
          overflow: hidden;
        }

        .blob {
          position: absolute;
          border-radius: 50%;
          filter: blur(80px);
          pointer-events: none;
          animation: drift 12s ease-in-out infinite alternate;
        }
        .blob-1 {
          width: 400px; height: 400px;
          background: radial-gradient(circle, #c8963a33 0%, transparent 70%);
          top: -120px; left: -80px;
          animation-delay: 0s;
        }
        .blob-2 {
          width: 350px; height: 350px;
          background: radial-gradient(circle, #3a6bc833 0%, transparent 70%);
          bottom: -100px; right: -80px;
          animation-delay: -4s;
        }
        .blob-3 {
          width: 250px; height: 250px;
          background: radial-gradient(circle, #c83a6b22 0%, transparent 70%);
          top: 40%; left: 60%;
          animation-delay: -8s;
        }
        @keyframes drift {
          from { transform: translate(0, 0) scale(1); }
          to { transform: translate(30px, 20px) scale(1.05); }
        }

        .auth-card {
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.09);
          border-radius: 24px;
          padding: 40px 36px;
          width: 100%;
          max-width: 420px;
          backdrop-filter: blur(24px);
          position: relative;
          z-index: 1;
          box-shadow: 0 32px 80px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04) inset;
          animation: slideUp 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(30px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 28px;
        }
        .brand-icon {
          width: 44px; height: 44px;
          background: linear-gradient(135deg, #c8963a, #e8b84b);
          border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          color: #1a1008;
          box-shadow: 0 4px 16px rgba(200,150,58,0.4);
        }
        .brand-name {
          font-family: 'Fraunces', serif;
          font-size: 22px;
          font-weight: 500;
          color: #f0e6cc;
          letter-spacing: -0.3px;
        }

        .tab-bar {
          display: flex;
          background: rgba(255,255,255,0.05);
          border-radius: 12px;
          padding: 4px;
          position: relative;
          margin-bottom: 28px;
        }
        .tab-btn {
          flex: 1;
          background: none;
          border: none;
          padding: 9px;
          font-family: 'DM Sans', sans-serif;
          font-size: 14px;
          font-weight: 500;
          color: rgba(255,255,255,0.45);
          cursor: pointer;
          border-radius: 9px;
          position: relative;
          z-index: 1;
          transition: color 0.2s;
        }
        .tab-btn.active { color: #f0e6cc; }
        .tab-indicator {
          position: absolute;
          top: 4px; bottom: 4px;
          width: calc(50% - 4px);
          background: rgba(200,150,58,0.2);
          border: 1px solid rgba(200,150,58,0.35);
          border-radius: 9px;
          transition: left 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .tab-indicator.left { left: 4px; }
        .tab-indicator.right { left: calc(50%); }

        .form-header {
          margin-bottom: 24px;
        }
        .form-header h1 {
          font-family: 'Fraunces', serif;
          font-size: 26px;
          font-weight: 500;
          color: #f0e6cc;
          margin-bottom: 5px;
          letter-spacing: -0.5px;
        }
        .form-header p {
          font-size: 13.5px;
          color: rgba(255,255,255,0.4);
          line-height: 1.5;
        }

        .role-picker {
          margin-bottom: 22px;
          animation: fadeIn 0.3s ease;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .role-label {
          font-size: 13px;
          font-weight: 500;
          color: rgba(255,255,255,0.55);
          margin-bottom: 10px;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .role-options {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .role-card {
          background: rgba(255,255,255,0.04);
          border: 1.5px solid rgba(255,255,255,0.09);
          border-radius: 14px;
          padding: 16px 14px;
          cursor: pointer;
          text-align: left;
          transition: all 0.2s;
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .role-card:hover {
          border-color: rgba(200,150,58,0.4);
          background: rgba(200,150,58,0.06);
        }
        .role-card.selected {
          border-color: #c8963a;
          background: rgba(200,150,58,0.1);
          box-shadow: 0 0 20px rgba(200,150,58,0.15);
        }
        .role-icon {
          color: rgba(255,255,255,0.5);
          margin-bottom: 6px;
        }
        .role-card.selected .role-icon { color: #c8963a; }
        .role-title {
          font-size: 14px;
          font-weight: 600;
          color: rgba(255,255,255,0.85);
          display: block;
        }
        .role-desc {
          font-size: 11.5px;
          color: rgba(255,255,255,0.35);
          display: block;
          line-height: 1.4;
        }
        .role-check {
          position: absolute;
          top: 10px; right: 10px;
          width: 20px; height: 20px;
          background: #c8963a;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          color: #1a1008;
        }

        .fields { display: flex; flex-direction: column; gap: 16px; margin-bottom: 16px; }
        .field-group { display: flex; flex-direction: column; gap: 7px; }
        .field-group label {
          font-size: 13px;
          font-weight: 500;
          color: rgba(255,255,255,0.55);
        }
        .input-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }
        .input-icon {
          position: absolute;
          left: 14px;
          color: rgba(255,255,255,0.3);
          pointer-events: none;
        }
        .input-wrap input {
          width: 100%;
          background: rgba(255,255,255,0.05);
          border: 1.5px solid rgba(255,255,255,0.1);
          border-radius: 12px;
          padding: 12px 42px 12px 40px;
          font-family: 'DM Sans', sans-serif;
          font-size: 14px;
          color: #f0e6cc;
          outline: none;
          transition: all 0.2s;
        }
        .input-wrap input::placeholder { color: rgba(255,255,255,0.22); }
        .input-wrap input:focus {
          border-color: #c8963a;
          background: rgba(200,150,58,0.07);
          box-shadow: 0 0 0 3px rgba(200,150,58,0.12);
        }
        .eye-btn {
          position: absolute;
          right: 13px;
          background: none;
          border: none;
          color: rgba(255,255,255,0.3);
          cursor: pointer;
          padding: 2px;
          display: flex;
          transition: color 0.2s;
        }
        .eye-btn:hover { color: rgba(255,255,255,0.6); }

        .error-box {
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(220,53,69,0.1);
          border: 1px solid rgba(220,53,69,0.3);
          border-radius: 10px;
          padding: 10px 14px;
          font-size: 13px;
          color: #ff8a95;
          margin-bottom: 4px;
          animation: fadeIn 0.2s ease;
        }

        .submit-btn {
          width: 100%;
          background: linear-gradient(135deg, #c8963a, #e8b84b);
          border: none;
          border-radius: 12px;
          padding: 14px;
          font-family: 'DM Sans', sans-serif;
          font-size: 15px;
          font-weight: 600;
          color: #1a1008;
          cursor: pointer;
          transition: all 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 50px;
          box-shadow: 0 4px 20px rgba(200,150,58,0.35);
          margin-bottom: 18px;
          letter-spacing: 0.2px;
        }
        .submit-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 28px rgba(200,150,58,0.45);
        }
        .submit-btn:active:not(:disabled) { transform: translateY(0); }
        .submit-btn.loading, .submit-btn:disabled {
          opacity: 0.7;
          cursor: not-allowed;
          transform: none;
        }

        .spinner {
          width: 20px; height: 20px;
          border: 2.5px solid rgba(26,16,8,0.3);
          border-top-color: #1a1008;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .switch-hint {
          text-align: center;
          font-size: 13.5px;
          color: rgba(255,255,255,0.35);
        }
        .switch-hint button {
          background: none;
          border: none;
          color: #c8963a;
          cursor: pointer;
          font-family: 'DM Sans', sans-serif;
          font-size: 13.5px;
          font-weight: 600;
          text-decoration: underline;
          text-underline-offset: 3px;
          transition: color 0.2s;
        }
        .switch-hint button:hover { color: #e8b84b; }
      `}</style>
    </div>
  );
}