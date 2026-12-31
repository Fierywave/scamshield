"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: "◫" },
  { href: "/", label: "Analyzer", icon: "⌕" },
  { href: "/cases", label: "Cases", icon: "▤" },
  { href: "/transactions", label: "Transactions", icon: "⇄" },
  { href: "/metrics", label: "Metrics", icon: "▥" },
  { href: "/audit", label: "Audit log", icon: "◷" },
];

function localStorageRoleLabel() {
  if (typeof window === "undefined") return "Analyst";
  return localStorage.getItem("role") === "admin" ? "Admin" : "Analyst";
}

function localStorageRoleInitial() {
  return localStorageRoleLabel().charAt(0);
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/login";
  const [ready, setReady] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function validateSession() {
      const token = localStorage.getItem("token");
      if (!token) {
        localStorage.removeItem("role");
        if (!isLogin) router.replace("/login");
        else if (active) setReady(true);
        return;
      }

      try {
        const response = await fetch(API + "/auth/me", {
          method: "GET",
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
        });

        if (!response.ok) throw new Error("Session is no longer valid");
        const user = await response.json();
        if (!active) return;

        if (user.role === "analyst" || user.role === "admin") {
          localStorage.setItem("role", user.role);
        } else {
          throw new Error("Invalid account role");
        }

        if (isLogin) router.replace("/dashboard");
        else setReady(true);
      } catch {
        if (!active) return;
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        if (!isLogin) router.replace("/login");
        else setReady(true);
      }
    }

    setReady(false);
    void validateSession();

    return () => { active = false; };
  }, [isLogin, pathname, router]);

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    setReady(false);
    router.replace("/login");
  }

  useEffect(() => { setMobileNavOpen(false); setProfileOpen(false); }, [pathname]);

  if (isLogin) {
    if (!ready) return <div className="login-wrap"><div className="login-card">Checking your secure session…</div></div>;
    return <>{children}</>;
  }
  if (!ready) {
    return <div className="login-wrap"><div className="login-card">Checking your secure session…</div></div>;
  }

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileNavOpen(false)} />}
      <aside className={mobileNavOpen ? "sidebar mobile-open" : "sidebar"}>
        <Link href="/dashboard" className="brand">
          <span className="brand-mark">◇</span>
          <span><strong>ScamShield</strong><small>Digital Fraud Protection</small></span>
        </Link>
        <div className="nav-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className={pathname === item.href ? "nav-link active" : "nav-link"}
            >
              <span className="nav-icon">{item.icon}</span>{item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-promo">
            <span className="promo-shield">◈</span>
            <strong>Stay ahead of digital fraud</strong>
            <small>Detect · Analyze · Prevent</small>
          </div>
        </div>
      </aside>
      <section className="main-area">
        <header className="topbar">
          <button className="mobile-menu-button" aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)}>{mobileNavOpen ? "✕" : "☰"}</button>
          <div className="topbar-context"><span className="live-dot" /> Threat intelligence workspace</div>
          <div className="topbar-user">
            <div className="profile-menu-wrap">
              <button className="profile-trigger" type="button" aria-expanded={profileOpen} aria-haspopup="menu" aria-controls="profile-menu" onClick={() => setProfileOpen((open) => !open)}>
                <span className="avatar">{localStorageRoleInitial()}</span>
                <span className="profile-trigger-label">{localStorageRoleLabel()}</span>
                <span className={profileOpen ? "profile-chevron profile-chevron-open" : "profile-chevron"} aria-hidden="true">⌄</span>
              </button>
              {profileOpen && <div className="profile-dropdown" id="profile-menu" role="menu">
                <div className="profile-dropdown-heading"><span className="profile-dropdown-avatar">{localStorageRoleInitial()}</span><span><strong>{localStorageRoleLabel()}</strong><small>ScamShield workspace</small></span></div>
                <div className="profile-dropdown-divider" />
                <button className="profile-signout" type="button" role="menuitem" onClick={logout}><span aria-hidden="true">↪</span> Sign out</button>
              </div>}
            </div>
          </div>
        </header>
        <main className="page-content">{children}</main>
      </section>
    </div>
  );
}
