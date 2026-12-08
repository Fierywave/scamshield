import copy
import json
import os
import socket
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import redis
import xgboost as xgb
from sqlalchemy import create_engine, text

FEATURES = ["amount", "amount_ratio", "is_new_payee", "txn_count_10m",
            "new_payees_1h", "hour", "is_night", "secs_since_last"]
STREAM, GROUP = "transactions", "scorers"
CONSUMER = f"{socket.gethostname()}-{os.getpid()}"
CLAIM_IDLE_MS = int(os.getenv("REDIS_CLAIM_IDLE_MS", "60000"))

model = joblib.load(Path(__file__).parent / "models" / "txn_model.joblib")
booster = model.get_booster()
engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
r = redis.Redis.from_url(os.environ["REDIS_URL"], decode_responses=True)
STATE = {}

CREATE_SQL = """
CREATE TABLE IF NOT EXISTS txn_scores (
    id SERIAL PRIMARY KEY,
    stream_id TEXT,
    user_id INT, ts DOUBLE PRECISION, payee TEXT, amount DOUBLE PRECISION,
    is_fraud INT, pattern TEXT, ml_prob DOUBLE PRECISION, rule_hit INT,
    flagged INT, reasons TEXT, latency_ms DOUBLE PRECISION,
    scored_at TIMESTAMPTZ DEFAULT now()
)
"""
STATE_SQL = """
CREATE TABLE IF NOT EXISTS txn_user_state (
    user_id INT PRIMARY KEY,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now()
)
"""
INSERT = text("""
INSERT INTO txn_scores (stream_id, user_id, ts, payee, amount, is_fraud, pattern,
                        ml_prob, rule_hit, flagged, reasons, latency_ms)
VALUES (:stream_id, :user_id, :ts, :payee, :amount, :is_fraud, :pattern,
        :ml_prob, :rule_hit, :flagged, :reasons, :latency_ms)
""")


def empty_state():
    return {"seen": set(), "amts": [], "times": [], "new": []}


def decode_state(raw):
    if not raw:
        return empty_state()
    return {
        "seen": set(raw.get("seen", [])),
        "amts": [float(x) for x in raw.get("amts", [])],
        "times": [float(x) for x in raw.get("times", [])],
        "new": [float(x) for x in raw.get("new", [])],
    }


def encode_state(state):
    return {
        "seen": sorted(state["seen"]),
        "amts": state["amts"][-1000:],
        "times": state["times"][-1000:],
        "new": state["new"][-1000:],
    }


def setup():
    for attempt in range(30):
        try:
            with engine.begin() as conn:
                conn.execute(text(CREATE_SQL))
                conn.execute(text("ALTER TABLE txn_scores ADD COLUMN IF NOT EXISTS stream_id TEXT"))
                conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_txn_scores_stream_id "
                                  "ON txn_scores (stream_id) WHERE stream_id IS NOT NULL"))
                conn.execute(text(STATE_SQL))
                saved = conn.execute(text("SELECT user_id, state FROM txn_user_state")).mappings().all()
                for row in saved:
                    STATE[int(row["user_id"])] = decode_state(row["state"])
            r.ping()
            break
        except Exception as exc:
            if attempt == 29:
                raise
            print("Waiting for services:", exc, flush=True)
            time.sleep(2)
    try:
        r.xgroup_create(STREAM, GROUP, id="0", mkstream=True)
    except redis.exceptions.ResponseError as exc:
        if "BUSYGROUP" not in str(exc):
            raise


def make_features(f, state):
    user = int(f["user"])
    s = state.setdefault(user, empty_state())
    ts, payee, amount = float(f["ts"]), f["payee"], float(f["amount"])
    # Only earlier events contribute to rolling features; this also tolerates late arrivals.
    prior_times = [t for t in s["times"] if 0 <= ts - t <= 600]
    prior_new = [t for t in s["new"] if 0 <= ts - t <= 3600]
    previous = [t for t in s["times"] if t <= ts]
    is_new = payee not in s["seen"]
    base = float(np.median(s["amts"])) if len(s["amts"]) >= 3 else 700.0
    hour = (ts / 3600) % 24
    feats = {
        "amount": amount,
        "amount_ratio": amount / base,
        "is_new_payee": int(is_new),
        "txn_count_10m": len(prior_times),
        "new_payees_1h": len(prior_new),
        "hour": hour,
        "is_night": int(hour < 5 or hour >= 23),
        "secs_since_last": ts - max(previous) if previous else 1e6,
    }
    s["seen"].add(payee)
    s["amts"] = (s["amts"] + [amount])[-1000:]
    s["times"] = (s["times"] + [ts])[-1000:]
    if is_new:
        s["new"] = (s["new"] + [ts])[-1000:]
    return feats


def label(name, f):
    if name == "amount_ratio" and f["amount_ratio"] > 2:
        return f"Amount is {f['amount_ratio']:.1f}x this user's typical payment"
    if name == "is_new_payee" and f["is_new_payee"]:
        return "Payee has not been paid before"
    if name == "txn_count_10m" and f["txn_count_10m"] > 0:
        return f"{f['txn_count_10m']} earlier transactions in the last 10 minutes"
    if name == "new_payees_1h" and f["new_payees_1h"] > 0:
        return f"{f['new_payees_1h']} new payees in the last hour"
    if name == "is_night" and f["is_night"]:
        return "Made late at night"
    if name == "secs_since_last" and f["secs_since_last"] < 300:
        return "Very soon after the previous transaction"
    if name == "amount" and f["amount"] > 10000:
        return f"Large amount (Rs {f['amount']:.0f})"
    return None


def model_reasons(ft, contrib):
    out = []
    for j in np.argsort(-contrib[:-1])[:4]:
        if contrib[j] <= 0.3:
            break
        reason = label(FEATURES[j], ft)
        if reason:
            out.append(reason)
    return out


def score_messages(msgs):
    working = copy.deepcopy(STATE)
    feats = [make_features(f, working) for _, f in msgs]
    df = pd.DataFrame(feats, columns=FEATURES)
    probs = model.predict_proba(df)[:, 1]
    ml_flags = probs >= 0.5
    flagged_indices = np.where(ml_flags)[0]
    contributions = {}
    if len(flagged_indices):
        values = booster.predict(xgb.DMatrix(df.iloc[flagged_indices]), pred_contribs=True)
        contributions = dict(zip(flagged_indices.tolist(), values))

    now = time.time()
    rows = []
    for i, (stream_id, f) in enumerate(msgs):
        ft = feats[i]
        rule_hit = int((ft["is_new_payee"] == 1 and ft["amount_ratio"] > 5)
                       or ft["txn_count_10m"] >= 4)
        reasons = model_reasons(ft, contributions[i]) if i in contributions else []
        if rule_hit:
            if ft["is_new_payee"] and ft["amount_ratio"] > 5:
                reasons.append(f"Rule: new payee and amount is {ft['amount_ratio']:.1f}x the user's usual")
            if ft["txn_count_10m"] >= 4:
                reasons.append(f"Rule: {ft['txn_count_10m']} earlier transactions in the last 10 minutes")
        flagged = int(bool(ml_flags[i]) or bool(rule_hit))
        if flagged and not reasons:
            reasons = ["Pattern is unusual for this user"]
        label_value = f.get("is_fraud")
        rows.append({
            "stream_id": stream_id,
            "user_id": int(f["user"]),
            "ts": float(f["ts"]),
            "payee": f["payee"],
            "amount": float(f["amount"]),
            "is_fraud": int(label_value) if label_value not in (None, "") else None,
            "pattern": f.get("pattern"),
            "ml_prob": round(float(probs[i]), 4),
            "rule_hit": rule_hit,
            "flagged": flagged,
            "reasons": " | ".join(dict.fromkeys(reasons)),
            "latency_ms": max(0.0, (now - float(f["sent_at"])) * 1000) if f.get("sent_at") else None,
        })
    return rows, working


def fetch_messages():
    # Recover messages left pending by a crashed worker before reading new ones.
    claimed = r.xautoclaim(STREAM, GROUP, CONSUMER, min_idle_time=CLAIM_IDLE_MS,
                           start_id="0-0", count=100)
    messages = claimed[1] if len(claimed) > 1 else []
    if messages:
        return messages
    response = r.xreadgroup(GROUP, CONSUMER, {STREAM: ">"}, count=100, block=1000)
    return response[0][1] if response else []


def handle_batch(messages):
    if not messages:
        return 0

    ids = [message_id for message_id, _ in messages]
    with engine.connect() as conn:
        existing = set(conn.execute(
            text("SELECT stream_id FROM txn_scores WHERE stream_id = ANY(:ids)"),
            {"ids": ids},
        ).scalars().all())
    fresh = [(mid, fields) for mid, fields in messages if mid not in existing]

    if fresh:
        rows, working_state = score_messages(fresh)
        with engine.begin() as conn:
            conn.execute(INSERT, rows)
            for user_id, state in working_state.items():
                if user_id in {row["user_id"] for row in rows}:
                    conn.execute(text("""
                        INSERT INTO txn_user_state (user_id, state, updated_at)
                        VALUES (:user_id, CAST(:state AS jsonb), now())
                        ON CONFLICT (user_id) DO UPDATE
                        SET state = EXCLUDED.state, updated_at = now()
                    """), {"user_id": user_id, "state": json.dumps(encode_state(state))})
        STATE.update(working_state)

    # Acknowledge only after durable database commit. Duplicate retries are safe.
    r.xack(STREAM, GROUP, *ids)
    return len(fresh)


if __name__ == "__main__":
    setup()
    print(f"Transaction worker ready as {CONSUMER}", flush=True)
    total = 0
    while True:
        batch = fetch_messages()
        if not batch:
            continue
        try:
            total += handle_batch(batch)
            print(f"Scored {total} new transactions", flush=True)
        except Exception as exc:
            # Leave messages pending; XAUTOCLAIM will retry them after the idle timeout.
            print("Transaction batch failed; leaving messages pending:", exc, flush=True)
            time.sleep(2)
