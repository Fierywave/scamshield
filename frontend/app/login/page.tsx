"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [remainingAttempts, setRemainingAttempts] = useState(5);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [emailReady, setEmailReady] = useState(false);
  const [passwordReady, setPasswordReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds > 0]);

  async function login() {
    if (loading || lockSeconds > 0 || !email.trim() || !password) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch(API + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const detail = data.detail;
        if (response.status === 429) {
          const seconds = Number(detail?.retry_after_seconds) || 180;
          setLockSeconds(seconds);
          setRemainingAttempts(0);
          setError(detail?.message || "Too many failed attempts. Please wait.");
        } else if (response.status === 401) {
          const remaining = Number(detail?.remaining_attempts);
          if (Number.isFinite(remaining)) setRemainingAttempts(remaining);
          setError(detail?.message || "Invalid email or password");
        } else {
          setError("Unable to sign in. Please try again.");
        }
        return;
      }

      if (!data.token) throw new Error("The server did not return a login token.");
      setRemainingAttempts(5);
      localStorage.setItem("token", data.token);
      if (data.role === "analyst" || data.role === "admin") {
        localStorage.setItem("role", data.role);
      } else {
        localStorage.removeItem("role");
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof TypeError ? "Cannot reach the ScamShield server. Check your connection and try again." : err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  }

  const minutes = Math.floor(lockSeconds / 60);
  const seconds = lockSeconds % 60;
  const countdown = minutes + ":" + String(seconds).padStart(2, "0");

  return (
    <main className="login-wrap">
      <div className="login-card">
        <div className="brand-mark" style={{ marginBottom: 22 }}>◇</div>
        <div className="nav-label" style={{ margin: "0 0 10px" }}>SECURE ANALYST ACCESS</div>
        <h1>Welcome back.</h1>
        <p>Sign in to your ScamShield threat intelligence workspace.</p>
        <label htmlFor="analyst-email">Email address</label>
        <input id="analyst-email" type="email" autoComplete="username" readOnly={!emailReady} onFocus={(event) => { event.currentTarget.removeAttribute("readonly"); setEmailReady(true); }} placeholder="analyst@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
        <label htmlFor="analyst-password">Password</label>
        <input id="analyst-password" type="password" autoComplete="current-password" readOnly={!passwordReady} onFocus={(event) => { event.currentTarget.removeAttribute("readonly"); setPasswordReady(true); }} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => event.key === "Enter" && login()} />
        {lockSeconds > 0 ? (
          <p className="error-text" role="alert">
            Too many failed attempts. Try again in {countdown}.
          </p>
        ) : error ? (
          <p className="error-text" role="alert">{error}</p>
        ) : (
          <p style={{ fontSize: 12, margin: "12px 0", color: "var(--muted, #888)" }}>
            {remainingAttempts} of 5 login attempts remaining
          </p>
        )}
        <button onClick={login} disabled={loading || lockSeconds > 0 || !email.trim() || !password}>{loading ? "Signing in…" : lockSeconds > 0 ? "Try again in " + countdown : "Sign in securely →"}</button>
        <p style={{ fontSize: 12, marginTop: 22 }}>Protected workspace · Authorized analysts only</p>
      </div>
    </main>
  );
}
