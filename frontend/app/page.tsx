"use client";
import Link from "next/link";
import { useState } from "react";

type Result = {
  verdict: string;
  score: number;
  ml_probability?: number;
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

function verdictStyle(verdict: string) {
  if (verdict === "scam") return "analyzer-verdict-scam";
  if (verdict === "suspicious") return "analyzer-verdict-suspicious";
  return "analyzer-verdict-safe";
}

function formatProbability(value: number) {
  return Number.isFinite(value) ? Math.round(Math.max(0, Math.min(1, value)) * 100) + "%" : "n/a";
}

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
      const data = await response.json();
      setResult({
        ...data,
        urls: Array.isArray(data.urls) ? data.urls : [],
        reasons: Array.isArray(data.reasons) ? data.reasons : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach API");
    } finally {
      setBusy(false);
    }
  }

  const score = result ? Math.max(0, Math.min(1, Number(result.score) || 0)) : 0;
  const mlProbability = result?.ml_probability == null ? null : Number(result.ml_probability);

  function clearAnalyzer() {
    setText("");
    setResult(null);
    setError("");
  }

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
      <section className="panel analyzer-input-panel">
        <div className="analyzer-panel-heading">
          <div><h2>Analyze suspicious content</h2><p>Paste a message or URL. Submitted reports are saved for analyst investigation.</p></div>
          <span className="analyzer-input-count">{text.length.toLocaleString("en-IN")} characters</span>
        </div>
        <div className="sample-messages" aria-label="Sample messages">
          <span className="muted">Try a sample:</span>
          {sampleMessages.map((sample) => (
            <button key={sample.label} type="button" className="sample-message-button" disabled={busy} onClick={() => { setText(sample.text); setResult(null); setError(""); }}>
              {sample.label}
            </button>
          ))}
        </div>
        <label className="analyzer-text-label" htmlFor="analyzer-content">Message, link, or suspicious text</label>
        <textarea id="analyzer-content" rows={8} value={text} onChange={(event) => { setText(event.target.value); setResult(null); setError(""); }} placeholder="Paste suspicious SMS, WhatsApp message, or URL here…" style={{ width: "100%", resize: "vertical" }} />
        <div className="analyzer-safety-note"><span>Privacy reminder</span> Phone numbers and long account numbers are masked before saving. Never paste passwords or OTPs.</div>
        <div className="analyzer-actions">
          <button disabled={busy || !text.trim()} onClick={analyze}>{busy ? "Analyzing…" : "Analyze content →"}</button>
          <button type="button" className="secondary-button" disabled={busy || !text} onClick={clearAnalyzer}>Clear input</button>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>
      {result && (
        <section className="panel analyzer-result-panel">
          <div className="analyzer-result-heading">
            <div><div className="nav-label">ANALYSIS RESULT · REPORT #{result.report_id}</div><h2 className={"analyzer-verdict " + verdictStyle(result.verdict)}>{result.verdict}</h2><p className="muted">Automated assessment based on the submitted content.</p></div>
            <div className="analyzer-score-block"><strong>{Math.round(score * 100)}<span>/100</span></strong><small>Overall risk score</small></div>
          </div>
          <div className="analyzer-score-track"><span className={verdictStyle(result.verdict)} style={{ width: score * 100 + "%" }} /></div>
          <div className="analyzer-result-facts">
            {mlProbability !== null && <div><span>ML probability</span><strong>{formatProbability(mlProbability)}</strong></div>}
            <div><span>Detected links</span><strong>{result.urls.length}</strong></div>
            <div><span>Reasons identified</span><strong>{result.reasons.length}</strong></div>
          </div>
          {result.case_id ? (
            <div className="analyzer-case-link"><span className="status-pill">Case #{result.case_id} · {result.case_size} report(s)</span><Link href={"/cases?id=" + result.case_id}>Open investigation →</Link></div>
          ) : (
            <p className="muted analyzer-no-case">This report was saved but was not grouped into a case.</p>
          )}
          <div className="analyzer-explanation-section">
            <h3>Why this result was returned</h3>
            {result.reasons.length ? <ul className="analyzer-reasons-list">{result.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul> : <p className="muted">The analyzer did not return additional explanation for this result.</p>}
          </div>
          {result.urls.length > 0 && <div className="analyzer-explanation-section"><h3>Links detected</h3><div className="analyzer-url-list">{result.urls.map((url) => <div className="analyzer-url-row" key={url.url}><span>{url.url}</span><strong>{formatProbability(url.probability)} link risk</strong></div>)}</div></div>}
          <p className="muted analyzer-disclaimer">Decision-support only. A low-risk result does not guarantee a message is safe. Verify requests through the institution&apos;s official app or helpline.</p>
          <div className="analyzer-result-actions">
            <button onClick={clearAnalyzer}>Analyze another message</button>
            <Link href="/dashboard">Return to dashboard →</Link>
          </div>
        </section>
      )}
    </>
  );
}
