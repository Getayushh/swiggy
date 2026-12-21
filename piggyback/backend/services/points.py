"""Piggy Points Ledger, Tiers, Taste Passport & Anti-Abuse (Section 7)."""

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Dict

POINTS_RULES = {
    "otp_delivered": 10,
    "host_mov_reached": 20,
    "quick_confirm": 5,
    "referral_completed": 30,
    "taste_passport_stamp": 15,
    "late_dropout_penalty": -15,
    "noshow_penalty": -20,
}

DAILY_EARN_CAP = 120


def compute_tier(points: int) -> str:
    if points >= 300:
        return "Hostel Legend"
    if points >= 100:
        return "Regular"
    return "Rookie"


def award_points(
    conn: sqlite3.Connection,
    user_id: str,
    event: str,
    piggyback_id: str | None = None,
    custom_amount: int | None = None,
    outlet_id: str | None = None,
) -> Dict[str, Any]:
    cur = conn.cursor()
    user = cur.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        return {"awarded": 0, "reason": "User not found"}

    amount = custom_amount if custom_amount is not None else POINTS_RULES.get(event, 0)

    # Streak multiplier (1.5x for 3+ week streak on positive rewards)
    if amount > 0 and user["streak_weeks"] >= 3:
        amount = int(round(amount * 1.5))

    # Daily cap anti-abuse check for positive awards
    if amount > 0:
        today_prefix = datetime.now(timezone.utc).date().isoformat()
        earned_today = cur.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM points_ledger WHERE user_id = ? AND amount > 0 AND created_at LIKE ?",
            (user_id, f"{today_prefix}%"),
        ).fetchone()[0]
        if earned_today >= DAILY_EARN_CAP:
            return {"awarded": 0, "reason": "Daily cap reached"}
        amount = min(amount, DAILY_EARN_CAP - earned_today)

    # Taste Passport stamp check
    stamps = json.loads(user["passport_stamps"] or "[]")
    stamp_earned = False
    if event == "otp_delivered" and outlet_id and outlet_id not in stamps:
        stamps.append(outlet_id)
        stamp_earned = True
        amount += POINTS_RULES["taste_passport_stamp"]

    new_points = max(0, user["points"] + amount)
    new_tier = compute_tier(new_points)
    new_reliability = user["reliability"]
    if event in ("noshow_penalty", "late_dropout_penalty"):
        new_reliability = max(50.0, round(new_reliability - 5.0, 1))
    elif event == "otp_delivered":
        new_reliability = min(100.0, round(new_reliability + 0.5, 1))

    cur.execute(
        "INSERT INTO points_ledger (id, user_id, piggyback_id, event, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (f"pl-{uuid.uuid4().hex[:8]}", user_id, piggyback_id, event, amount, datetime.now(timezone.utc).isoformat()),
    )
    cur.execute(
        "UPDATE users SET points = ?, tier = ?, reliability = ?, passport_stamps = ? WHERE id = ?",
        (new_points, new_tier, new_reliability, json.dumps(stamps), user_id),
    )
    return {
        "user_id": user_id,
        "event": event,
        "awarded": amount,
        "new_points": new_points,
        "new_tier": new_tier,
        "stamp_earned": stamp_earned,
        "stamps_count": len(stamps),
    }
