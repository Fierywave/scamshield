"use client";
import Link from "next/link";
import { useState } from "react";

type Result = {
  verdict: string;
  score: number;
  urls: { url: string; probability: number }[];
  reasons: string[];
  report_id: number;
  case_id: number | null;
  case_size: number;
};

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const sampleMessages = [
  {
    label: "Fake KYC alert",
    text: "URGENT: Your bank account will be blocked today. Complete KYC immediately at http://example.com/verify to avoid suspension.",
  },
  {
    label: "Prize scam",
    text: "Congratulations! You have won a cash reward. Pay a small processing fee now to claim your prize.",
  },
  {
    label: "Suspicious UPI request",
    text: "Your refund is pending. Approve the collect request in your UPI app and enter your PIN to receive the money.",
  },
];

export default function Analyzer() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(API + "/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify({ text: text.trim() }),
      });
      if (response.status === 401) {
        localStorage.removeItem("token");
        window.location.assign("/login");
        return;
      }
      if (!response.ok) throw new Error("Analysis failed (" + response.status + ")");
      setResult(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach API");
    } finally {
      setBusy(false);
    }
  }

  const tone = result?.verdict === "scam" ? "var(--red)" : result?.verdict === "suspicious" ? "var(--amber)" : "var(--green)";

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">THREAT INTELLIGENCE / SCANNER</div>
          <h1>Message & URL analyzer</h1>
          <p className="page-subtitle">Inspect suspicious SMS, WhatsApp messages, and links for fraud indicators.</p>
        </div>
        <span className="status-pill">ML + rules engine</span>
      </div>
      <section className="panel">
        <h2>Analyze suspicious content</h2>
        <p>Paste a message or URL. Submitted reports are saved for analyst investigation.</p>
        <div className="sample-messages" aria-label="Sample messages">
          <span className="muted">Try a sample:</span>
          {sampleMessages.map((sample) => (
            <button key={sample.label} type="button" className="sample-message-button" onClick={() => { setText(sample.text); setResult(null); setError(""); }}>
              {sample.label}
            </button>
          ))}
        </div>
        <textarea rows={8} value={text} onChange={(event) => setText(event.target.value)} placeholder="Paste suspicious message or link here…" style={{ width: "100%", resize: "vertical" }} />
        <p className="muted">Phone numbers and long account numbers are masked before saving. Never paste passwords or OTPs.</p>
        <div className="analyzer-actions">
          <button disabled={busy || !text.trim()} onClick={analyze}>{busy ? "Analyzing…" : "Analyze content →"}</button>
          <button type="button" className="secondary-button" disabled={busy || !text} onClick={() => { setText(""); setResult(null); setError(""); }}>Clear input</button>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>
      {result && (
        <section className="panel" style={{ marginTop: 18, borderColor: tone }}>
          <div className="page-heading">
            <div><div className="nav-label">ANALYSIS RESULT · REPORT #{result.report_id}</div><h2 style={{ color: tone, textTransform: "capitalize" }}>{result.verdict}</h2></div>
            <div className="stat-value">{Math.round(result.score * 100)}<span className="muted" style={{ fontSize: 13 }}>/100 risk</span></div>
          </div>
          {result.case_id ? (
            <p><span className="status-pill">Case #{result.case_id} · {result.case_size} report(s)</span></p>
          ) : (
            <p className="muted">This report was saved but was not grouped into a case.</p>
          )}
          <h3>Why this was flagged</h3>
          <ul>{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          {result.urls.length > 0 && <><h3>Links detected</h3>{result.urls.map((url) => <p key={url.url}>{url.url} · {Math.round(url.probability * 100)}% link risk</p>)}</>}
          <p className="muted">Decision-support only. Verify requests through the institution&apos;s official app or helpline.</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 18 }}>
            {result.case_id && <Link href={"/cases?id=" + result.case_id}>Open case #{result.case_id} →</Link>}
            <button onClick={() => { setText(""); setResult(null); setError(""); }}>Analyze another message</button>
            <Link href="/dashboard">Return to dashboard →</Link>
          </div>
        </section>
      )}
    </>
  );
}
