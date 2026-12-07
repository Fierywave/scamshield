"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Audit() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  useEffect(() => {
    fetch(API + "/audit", {
      headers: { Authorization: "Bearer " + localStorage.getItem("token") },
    })
      .then((response) => {
        if (response.status === 401) {
          localStorage.removeItem("token");
          window.location.assign("/login");
          throw new Error("Your session expired. Please sign in again.");
        }
        if (!response.ok) throw new Error("Audit log unavailable (" + response.status + ")");
        return response.json();
      })
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load audit log"))
      .finally(() => setLoading(false));
  }, []);

  const actionLabel = (action: string) => {
    const known: Record<string, string> = {
      login: "Signed in",
      login_failed: "Failed sign-in",
      logout: "Signed out",
      case_status_updated: "Updated case status",
    };
    return known[action] || action.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  };

  const actions = Array.from(new Set(rows.map((row) => String(row.action || "")))).filter(Boolean).sort();
  const filteredRows = rows.filter((row) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [
      row.user_email, row.action, actionLabel(String(row.action || "")),
      row.case_id == null ? "" : String(row.case_id), row.detail,
    ].some((value) => String(value ?? "").toLowerCase().includes(query));
    const matchesAction = actionFilter === "all" || row.action === actionFilter;
    return matchesSearch && matchesAction;
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">GOVERNANCE / ACTIVITY</div>
          <h1>Audit log</h1>
          <p className="page-subtitle">Review recent analyst actions and case activity.</p>
        </div>
        <Link href="/dashboard">← Dashboard</Link>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <section className="panel">
        <div className="page-heading">
          <h2>Recent activity</h2>
          <span className="status-pill">{filteredRows.length} of {rows.length} events</span>
        </div>
        {loading ? <div className="empty-state">Loading audit events…</div> :
          rows.length === 0 ? <div className="empty-state">No audit events found yet.</div> : <>
          <div className="audit-filters">
            <label htmlFor="audit-search">Search activity</label>
            <input id="audit-search" type="search" placeholder="Search analyst, action, case ID, or details" value={search} onChange={(event) => setSearch(event.target.value)} />
            <label htmlFor="audit-action">Action type</label>
            <select id="audit-action" value={actionFilter} onChange={(event) => setActionFilter(event.target.value)}>
              <option value="all">All actions</option>
              {actions.map((action) => <option key={action} value={action}>{actionLabel(action)}</option>)}
            </select>
          </div>
          {filteredRows.length === 0 ? <div className="empty-state">No events match these filters. <button onClick={() => { setSearch(""); setActionFilter("all"); }}>Clear filters</button></div> :
          <table>
            <thead><tr><th>Time</th><th>Analyst</th><th>Action</th><th>Case</th><th>Details</th></tr></thead>
            <tbody>{filteredRows.map((row) => (
              <tr key={row.id}>
                <td>{row.created_at ? new Date(row.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"}</td>
                <td>{row.user_email || "—"}</td>
                <td><span className="status-pill">{actionLabel(String(row.action || "unknown"))}</span></td>
                <td>{row.case_id ? <Link href={"/cases?id=" + row.case_id}>#{row.case_id}</Link> : "—"}</td>
                <td>{row.detail || "—"}</td>
              </tr>
            ))}</tbody>
          </table>}
          </>}
      </section>
    </>
  );
}