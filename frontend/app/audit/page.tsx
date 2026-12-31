"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type AuditRow = {
  id: number;
  user_email?: string | null;
  action: string;
  case_id?: number | null;
  detail?: string | null;
  created_at?: string | null;
};

function eventDate(value?: string | null) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function eventTime(value?: string | null) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export default function Audit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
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
      .then((data) => setRows(Array.isArray(data) ? data : []))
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

  const groupedRows = useMemo(() => {
    const groups = new Map<string, AuditRow[]>();
    filteredRows.forEach((row) => {
      const key = eventDate(row.created_at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    });
    return Array.from(groups.entries());
  }, [filteredRows]);

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">GOVERNANCE / ACTIVITY</div>
          <h1>Audit log</h1>
          <p className="page-subtitle">Review recent analyst actions and case activity.</p>
        </div>
        <div className="page-nav-actions">
          <Link className="page-nav-link" href="/dashboard"><span aria-hidden="true">←</span> Dashboard</Link>
        </div>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <section className="panel audit-panel">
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
            <div className="audit-timeline">
              {groupedRows.map(([date, events]) => (
                <section className="audit-day-group" key={date}>
                  <div className="audit-day-heading"><h3>{date}</h3><span>{events.length} {events.length === 1 ? "event" : "events"}</span></div>
                  <div className="audit-event-list">
                    {events.map((row) => (
                      <article className="audit-event" key={row.id}>
                        <div className="audit-event-time">{eventTime(row.created_at)}</div>
                        <span className={"audit-event-marker " + (row.action === "login_failed" ? "audit-event-marker-warning" : "")} />
                        <div className="audit-event-content">
                          <div className="audit-event-title-row"><strong>{actionLabel(String(row.action || "unknown"))}</strong>{row.case_id != null && <Link href={"/cases?id=" + row.case_id}>Case #{row.case_id} →</Link>}</div>
                          <p>{row.detail || "No additional details recorded."}</p>
                          <small>{row.user_email || "Analyst unavailable"}</small>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          }
          </>}
      </section>
    </>
  );
}
