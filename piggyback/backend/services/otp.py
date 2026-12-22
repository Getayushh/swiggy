"""Per-member Sealed Bag Codes & OTP Handoff Verification (Section 5)."""

import hashlib
import json
import random
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Dict
from .points import award_points


def generate_otp_and_bag(piggyback_id: str, member_index: int) -> Dict[str, str]:
    otp = f"{random.randint(1000, 9999)}"
    otp_hash = hashlib.sha256(otp.encode("utf-8")).hexdigest()
    suffix = chr(65 + (member_index % 26))  # A, B, C, D...
    short_code = piggyback_id[-4:].upper()
    bag_code = f"PB-{short_code}-{suffix}"
    return {"otp_code": otp, "otp_hash": otp_hash, "bag_code": bag_code}


def verify_bag_otp(conn: sqlite3.Connection, bag_code: str, submitted_otp: str) -> Dict[str, Any]:
    cur = conn.cursor()
    member = cur.execute(
        """
        SELECT m.*, u.name as user_name, u.hostel as user_hostel, p.outlet_id, p.status as pb_status
        FROM members m
        JOIN users u ON m.user_id = u.id
        JOIN piggybacks p ON m.piggyback_id = p.id
        WHERE m.bag_code = ?
        """,
        (bag_code,),
    ).fetchone()

    if not member:
        return {"ok": False, "error": f"Bag {bag_code} not found."}

    if member["status"] == "delivered":
        return {"ok": False, "error": f"Bag {bag_code} was already collected."}

    if member["status"] == "not_collected":
        return {"ok": False, "error": f"Bag {bag_code} was marked as no-show."}

    submitted_hash = hashlib.sha256(submitted_otp.strip().encode("utf-8")).hexdigest()
    if submitted_hash != member["otp_hash"]:
        # Record wrong OTP audit event — crucial demo safety moment
        cur.execute(
            "INSERT INTO events (id, piggyback_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)",
            (
                f"ev-{uuid.uuid4().hex[:8]}",
                member["piggyback_id"],
                "WRONG_OTP_REJECTED",
                json.dumps({"bag_code": bag_code, "member_name": member["user_name"]}),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()
        return {
            "ok": False,
            "rejected": True,
            "bag_code": bag_code,
            "error": f"OTP mismatch for {bag_code} ({member['user_name']}). Wrong bag or wrong student OTP — handoff blocked!",
        }

    now = datetime.now(timezone.utc).isoformat()
    photo_url = f"handoff-proof://{bag_code}-{now[:19]}"
    cur.execute(
        "UPDATE members SET status = 'delivered', collected_at = ?, handoff_photo_url = ? WHERE id = ?",
        (now, photo_url, member["id"]),
    )

    # Credit Piggy Points ONLY after member's own OTP confirmation (Promise #5)
    pts_result = award_points(
        conn,
        user_id=member["user_id"],
        event="otp_delivered",
        piggyback_id=member["piggyback_id"],
        outlet_id=member["outlet_id"],
    )
    if member["role"] == "host":
        award_points(conn, user_id=member["user_id"], event="host_mov_reached", piggyback_id=member["piggyback_id"])

    cur.execute(
        "INSERT INTO events (id, piggyback_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)",
        (
            f"ev-{uuid.uuid4().hex[:8]}",
            member["piggyback_id"],
            "BAG_OTP_VERIFIED",
            json.dumps({"bag_code": bag_code, "user_id": member["user_id"], "points_awarded": pts_result.get("awarded", 0)}),
            now,
        ),
    )

    # If all active members are now delivered or not_collected, mark Piggyback DELIVERED
    remaining = cur.execute(
        "SELECT COUNT(*) FROM members WHERE piggyback_id = ? AND status IN ('accepted', 'confirmed')",
        (member["piggyback_id"],),
    ).fetchone()[0]
    if remaining == 0:
        cur.execute("UPDATE piggybacks SET status = 'DELIVERED' WHERE id = ?", (member["piggyback_id"],))
        pb_row = cur.execute("SELECT created_at FROM piggybacks WHERE id = ?", (member["piggyback_id"],)).fetchone()
        fill_time_sec = None
        if pb_row and pb_row["created_at"]:
            try:
                created_dt = datetime.fromisoformat(pb_row["created_at"])
                now_dt = datetime.fromisoformat(now)
                fill_time_sec = max(0, int((now_dt - created_dt).total_seconds()))
            except ValueError:
                fill_time_sec = None
        all_members = cur.execute(
            "SELECT COUNT(*) FROM members WHERE piggyback_id = ? AND status = 'delivered'",
            (member["piggyback_id"],),
        ).fetchone()[0]
        trips_saved = max(0, all_members - 1)
        payload: Dict[str, Any] = {
            "members": all_members,
            "trips_saved": trips_saved,
            "rupees_saved": trips_saved * 30,
            "hot_ok": True,
        }
        if fill_time_sec is not None:
            payload["fill_time_sec"] = fill_time_sec
        cur.execute(
            "INSERT INTO events (id, piggyback_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)",
            (
                f"ev-{uuid.uuid4().hex[:8]}",
                member["piggyback_id"],
                "PIGGYBACK_DELIVERED",
                json.dumps(payload),
                now,
            ),
        )

    conn.commit()
    return {
        "ok": True,
        "bag_code": bag_code,
        "member_name": member["user_name"],
        "collected_at": now,
        "handoff_photo_url": photo_url,
        "points": pts_result,
    }


def mark_bag_noshow(conn: sqlite3.Connection, bag_code: str) -> Dict[str, Any]:
    cur = conn.cursor()
    member = cur.execute("SELECT * FROM members WHERE bag_code = ?", (bag_code,)).fetchone()
    if not member:
        return {"ok": False, "error": "Bag not found"}

    now = datetime.now(timezone.utc).isoformat()
    cur.execute("UPDATE members SET status = 'not_collected' WHERE id = ?", (member["id"],))
    pts_result = award_points(conn, user_id=member["user_id"], event="noshow_penalty", piggyback_id=member["piggyback_id"])

    cur.execute(
        "INSERT INTO events (id, piggyback_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)",
        (
            f"ev-{uuid.uuid4().hex[:8]}",
            member["piggyback_id"],
            "BAG_NO_SHOW",
            json.dumps({"bag_code": bag_code, "user_id": member["user_id"]}),
            now,
        ),
    )

    remaining = cur.execute(
        "SELECT COUNT(*) FROM members WHERE piggyback_id = ? AND status IN ('accepted', 'confirmed')",
        (member["piggyback_id"],),
    ).fetchone()[0]
    if remaining == 0:
        cur.execute("UPDATE piggybacks SET status = 'DELIVERED' WHERE id = ?", (member["piggyback_id"],))

    conn.commit()
    return {
        "ok": True,
        "bag_code": bag_code,
        "status": "not_collected",
        "message": "Bag marked NOT_COLLECTED. Other members are unaffected.",
        "penalty": pts_result,
    }
