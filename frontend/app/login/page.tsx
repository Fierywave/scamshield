"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailReady, setEmailReady] = useState(false);
  const [passwordReady, setPasswordReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (localStorage.getItem("token")) router.replace("/dashboard");
  }, [router]);

  async function login() {
    if (loading || !email.trim() || !password) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch(API + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!response.ok) {
        if (response.status === 401) throw new Error("Invalid email or password");
        throw new Error("Unable to sign in. Please try again.");
      }
      const data = await response.json();
      if (!data.token) throw new Error("The server did not return a login token.");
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
        {error && <p className="error-text" role="alert">{error}</p>}
        <button onClick={login} disabled={loading || !email.trim() || !password}>{loading ? "Signing in…" : "Sign in securely →"}</button>
        <p style={{ fontSize: 12, marginTop: 22 }}>Protected workspace · Authorized analysts only</p>
      </div>
    </main>
  );
}
