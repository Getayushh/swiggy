"""Piggyback Service — Consent Gate State Machine & Order Lifecycle (Section 4.4)."""

import json
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
from fastapi import HTTPException

from adapters.swiggy_mcp import swiggy_mcp
from db.seed import hash_otp
from services.freshness import estimate_freshness
from services.otp import generate_otp_and_bag
from services.points import award_points
from services.split import calculate_split


def _now_iso(offset_minutes: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(minutes=offset_minutes)).isoformat()


def _log_event(conn: sqlite3.Connection, piggyback_id: str, event_type: str, payload: Dict[str, Any]) -> None:
    conn.execute(
        "INSERT INTO events (id, piggyback_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)",
        (f"ev-{uuid.uuid4().hex[:8]}", piggyback_id, event_type, json.dumps(payload), _now_iso()),
    )


def get_piggyback_detail(conn: sqlite3.Connection, piggyback_id: str, viewer_user_id: str | None = None) -> Dict[str, Any]:
    cur = conn.cursor()
    pb = cur.execute(
        """
        SELECT p.*, o.name as outlet_name, o.swiggy_ref, o.prep_time_min, o.gate_distance_min,
               o.travel_class, o.free_delivery_threshold, o.delivery_fee, o.platform_fee, o.campus_id,
               u.name as host_name, u.hostel as host_hostel, u.tier as host_tier, u.reliability as host_reliability
        FROM piggybacks p
        JOIN outlets o ON p.outlet_id = o.id
        JOIN users u ON p.host_id = u.id
        WHERE p.id = ?
        """,
        (piggyback_id,),
    ).fetchone()
    if not pb:
        raise HTTPException(status_code=404, detail="Piggyback not found")

    rows = cur.execute(
        """
        SELECT m.*, u.name, u.hostel, u.tier, u.reliability
        FROM members m
        JOIN users u ON m.user_id = u.id
        WHERE m.piggyback_id = ?
        ORDER BY m.created_at ASC
        """,
        (piggyback_id,),
    ).fetchall()

    members_enriched: List[Dict[str, Any]] = []
    for r in rows:
        items = [
            dict(ci)
            for ci in cur.execute("SELECT * FROM cart_items WHERE member_id = ?", (r["id"],)).fetchall()
        ]
        items_total = sum(i["price"] * i["qty"] for i in items)
        m_dict = dict(r)
        m_dict["items"] = items
        m_dict["items_total"] = round(items_total, 2)
        # Only expose OTP to the owning student (never to other students!)
        if viewer_user_id and r["user_id"] != viewer_user_id:
            m_dict.pop("otp_code", None)
        m_dict.pop("otp_hash", None)
        members_enriched.append(m_dict)

    menu_res = swiggy_mcp.get_restaurant_menu(pb["outlet_id"], pb["swiggy_ref"], pb["travel_class"])
    split = calculate_split(
        members=members_enriched,
        delivery_fee=pb["delivery_fee"],
        platform_fee=pb["platform_fee"],
        min_order_value=pb["min_order_value"],
        free_delivery_threshold=pb["free_delivery_threshold"],
        available_menu=menu_res["items"],
    )

    active_count = len([m for m in members_enriched if m["status"] in ("accepted", "confirmed", "delivered")])
    freshness = estimate_freshness(
        prep_time_min=pb["prep_time_min"],
        gate_distance_min=pb["gate_distance_min"],
        travel_class=pb["travel_class"],
        member_count=max(1, active_count),
    )

    pb_dict = dict(pb)
    pb_dict["members"] = members_enriched
    pb_dict["active_count"] = active_count
    pb_dict["split"] = split
    pb_dict["freshness"] = freshness
    return pb_dict


def create_piggyback(
    conn: sqlite3.Connection,
    host_id: str,
    outlet_id: str,
    window_minutes: int,
    max_members: int,
    drop_point: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    cur = conn.cursor()
    outlet = cur.execute("SELECT * FROM outlets WHERE id = ?", (outlet_id,)).fetchone()
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")

    if max_members < 2 or max_members > 5:
        raise HTTPException(status_code=400, detail="max_members must be between 2 and 5")

    pb_id = f"pb-{uuid.uuid4().hex[:6]}"
    mem_id = f"mem-{uuid.uuid4().hex[:6]}"
    creds = generate_otp_and_bag(pb_id, 0)
    now = _now_iso()

    cur.execute(
        """
        INSERT INTO piggybacks (id, outlet_id, host_id, status, window_end, max_members, drop_point, min_order_value, created_at, eta_minutes)
        VALUES (?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?)
        """,
        (pb_id, outlet_id, host_id, _now_iso(window_minutes), max_members, drop_point, outlet["min_order_value"], now, outlet["prep_time_min"] + outlet["gate_distance_min"]),
    )

    items_total = sum(i["price"] * i["qty"] for i in items)
    cur.execute(
        """
        INSERT INTO members (id, piggyback_id, user_id, role, status, share_items, otp_code, otp_hash, bag_code, created_at)
        VALUES (?, ?, ?, 'host', 'accepted', ?, ?, ?, ?, ?)
        """,
        (mem_id, pb_id, host_id, items_total, creds["otp_code"], creds["otp_hash"], creds["bag_code"], now),
    )

    for item in items:
        cur.execute(
            "INSERT INTO cart_items (id, member_id, item_ref, name, price, qty, is_veg) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (f"ci-{uuid.uuid4().hex[:6]}", mem_id, item["item_ref"], item["name"], item["price"], item["qty"], 1 if item.get("is_veg", True) else 0),
        )

    _log_event(conn, pb_id, "PIGGYBACK_OPENED", {"host_id": host_id, "outlet_id": outlet_id, "drop_point": drop_point})
    conn.commit()
    return get_piggyback_detail(conn, pb_id, viewer_user_id=host_id)


def request_to_join(
    conn: sqlite3.Connection,
    piggyback_id: str,
    user_id: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    cur = conn.cursor()
    pb = cur.execute("SELECT * FROM piggybacks WHERE id = ?", (piggyback_id,)).fetchone()
    if not pb:
        raise HTTPException(status_code=404, detail="Piggyback not found")
    if pb["status"] != "OPEN":
        raise HTTPException(status_code=400, detail="Cutoff passed — group is no longer OPEN for joins")

    # Cutoff timer check
    if datetime.fromisoformat(pb["window_end"]) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Window expired — late joins are blocked")

    existing = cur.execute(
        "SELECT * FROM members WHERE piggyback_id = ? AND user_id = ? AND status NOT IN ('left', 'rejected')",
        (piggyback_id, user_id),
    ).fetchone()
    if existing:
        raise HTTPException(status_code=400, detail="You already have an active request or membership in this group")

    active_count = cur.execute(
        "SELECT COUNT(*) FROM members WHERE piggyback_id = ? AND status IN ('accepted', 'confirmed')",
        (piggyback_id,),
    ).fetchone()[0]
    if active_count >= pb["max_members"]:
        raise HTTPException(status_code=400, detail="Group is already full")

    total_members = cur.execute("SELECT COUNT(*) FROM members WHERE piggyback_id = ?", (piggyback_id,)).fetchone()[0]
    creds = generate_otp_and_bag(piggyback_id, total_members)
    mem_id = f"mem-{uuid.uuid4().hex[:6]}"
    items_total = sum(i["price"] * i["qty"] for i in items)
    now = _now_iso()

    cur.execute(
        """
        INSERT INTO members (id, piggyback_id, user_id, role, status, share_items, otp_code, otp_hash, bag_code, created_at)
        VALUES (?, ?, ?, 'piggybacker', 'requested', ?, ?, ?, ?, ?)
        """,
        (mem_id, piggyback_id, user_id, items_total, creds["otp_code"], creds["otp_hash"], creds["bag_code"], now),
    )
    for item in items:
        cur.execute(
            "INSERT INTO cart_items (id, member_id, item_ref, name, price, qty, is_veg) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (f"ci-{uuid.uuid4().hex[:6]}", mem_id, item["item_ref"], item["name"], item["price"], item["qty"], 1 if item.get("is_veg", True) else 0),
        )

    _log_event(conn, piggyback_id, "JOIN_REQUESTED", {"user_id": user_id})
    conn.commit()
    return get_piggyback_detail(conn, piggyback_id, viewer_user_id=user_id)


def decide_request(conn: sqlite3.Connection, piggyback_id: str, target_user_id: str, host_id: str, decision: str) -> Dict[str, Any]:
    cur = conn.cursor()
    pb = cur.execute("SELECT * FROM piggybacks WHERE id = ?", (piggyback_id,)).fetchone()
    if not pb:
        raise HTTPException(status_code=404, detail="Piggyback not found")
    if pb["host_id"] != host_id:
        raise HTTPException(status_code=403, detail="Only the host can accept or reject requests")
    if pb["status"] != "OPEN":
        raise HTTPException(status_code=400, detail="Group is already locked")

    member = cur.execute(
        "SELECT * FROM members WHERE piggyback_id = ? AND user_id = ? AND status = 'requested'",
        (piggyback_id, target_user_id),
    ).fetchone()
    if not member:
        raise HTTPException(status_code=404, detail="Pending request not found")

    if decision == "accept":
        active_count = cur.execute(
            "SELECT COUNT(*) FROM members WHERE piggyback_id = ? AND status IN ('accepted', 'confirmed')",
            (piggyback_id,),
        ).fetchone()[0]
        if active_count >= pb["max_members"]:
            raise HTTPException(status_code=400, detail="Group is already at max capacity")
        cur.execute("UPDATE members SET status = 'accepted' WHERE id = ?", (member["id"],))
        _log_event(conn, piggyback_id, "REQUEST_ACCEPTED", {"user_id": target_user_id})
    elif decision == "reject":
        # Rule: rejection reasons are never shown to the other person
        cur.execute("UPDATE members SET status = 'rejected' WHERE id = ?", (member["id"],))
        _log_event(conn, piggyback_id, "REQUEST_REJECTED", {"user_id": target_user_id})
    else:
        raise HTTPException(status_code=400, detail="Decision must be 'accept' or 'reject'")

    conn.commit()
    return get_piggyback_detail(conn, piggyback_id, viewer_user_id=host_id)


def lock_group(conn: sqlite3.Connection, piggyback_id: str, host_id: str) -> Dict[str, Any]:
    cur = conn.cursor()
    pb = cur.execute("SELECT * FROM piggybacks WHERE id = ?", (piggyback_id,)).fetchone()
    if not pb:
        raise HTTPException(status_code=404, detail="Piggyback not found")
    if pb["host_id"] != host_id:
        raise HTTPException(status_code=403, detail="Only host can lock the group")
    if pb["status"] != "OPEN":
        raise HTTPException(status_code=400, detail="Group must be OPEN to lock")

    cur.execute("UPDATE piggybacks SET status = 'LOCKED' WHERE id = ?", (piggyback_id,))
    _log_event(conn, piggyback_id, "GROUP_LOCKED", {"host_id": host_id})
    conn.commit()
    return get_piggyback_detail(conn, piggyback_id, viewer_user_id=host_id)


def confirm_member_share(conn: sqlite3.Connection, piggyback_id: str, user_id: str) -> Dict[str, Any]:
    cur = conn.cursor()
    pb = cur.execute("SELECT * FROM piggybacks WHERE id = ?", (piggyback_id,)).fetchone()
    if not pb:
        raise HTTPException(status_code=404, detail="Piggyback not found")
    if pb["status"] not in ("OPEN", "LOCKED"):
        raise HTTPException(status_code=400, detail="Cannot confirm in current state")

    member = cur.execute(
        "SELECT * FROM members WHERE piggyback_id = ? AND user_id = ? AND status IN ('accepted', 'confirmed')",
        (piggyback_id, user_id),
    ).fetchone()
    if not member:
        raise HTTPException(status_code=404, detail="Accepted member not found")

    cur.execute("UPDATE members SET status = 'confirmed' WHERE id = ?", (member["id"],))
    _log_event(conn, piggyback_id, "MEMBER_CONFIRMED", {"user_id": user_id})
    conn.commit()
    return get_piggyback_detail(conn, piggyback_id, viewer_user_id=user_id)


def apply_points_to_member(conn: sqlite3.Connection, piggyback_id: str, user_id: str, points_to_redeem: int = 100) -> Dict[str, Any]:
    cur = conn.cursor()
    user = cur.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user["points"] < points_to_redeem:
        raise HTTPException(status_code=400, detail="Insufficient Piggy Points")

    member = cur.execute(
        "SELECT * FROM members WHERE piggyback_id = ? AND user_id = ? AND status IN ('accepted', 'confirmed')",
        (piggyback_id, user_id),
    ).fetchone()
    if not member:
        raise HTTPException(status_code=404, detail="Active member not found")

    # 100 points = full delivery/fee waiver (up to ₹30)
    discount = 30.0 if points_to_redeem >= 100 else round(points_to_redeem * 0.3, 2)
    cur.execute(
        "UPDATE members SET points_applied = points_applied + ?, discount_rupees = discount_rupees + ? WHERE id = ?",
        (points_to_redeem, discount, member["id"]),
    )
    award_points(conn, user_id=user_id, event="redeem_fee_waiver", piggyback_id=piggyback_id, custom_amount=-points_to_redeem)
    conn.commit()
    return get_piggyback_detail(conn, piggyback_id, viewer_user_id=user_id)


def place_piggyback_order(conn: sqlite3.Connection, piggyback_id: str, host_id: str) -> Dict[str, Any]:
    cur = conn.cursor()
    pb = cur.execute(
        """
        SELECT p.*, o.swiggy_ref, o.travel_class, o.prep_time_min, o.gate_distance_min
        FROM piggybacks p JOIN outlets o ON p.outlet_id = o.id
        WHERE p.id = ?
        """,
        (piggyback_id,),
    ).fetchone()
    if not pb:
        raise HTTPException(status_code=404, detail="Piggyback not found")
    if pb["host_id"] != host_id:
        raise HTTPException(status_code=403, detail="Only the host can place the combined order")

    # CONSENT GATE ENFORCED IN CODE (Section 4.4):
    # A group can move to PLACED only if EVERY active member is 'confirmed'.
    active_members = cur.execute(
        "SELECT * FROM members WHERE piggyback_id = ? AND status IN ('accepted', 'confirmed')",
        (piggyback_id,),
    ).fetchall()
    if not active_members:
        raise HTTPException(status_code=400, detail="No active members in group")

    unconfirmed = [m["user_id"] for m in active_members if m["status"] != "confirmed"]
    if unconfirmed:
        raise HTTPException(
            status_code=400,
            detail=f"Consent gate blocked: {len(unconfirmed)} member(s) have not confirmed their share yet.",
        )

    combined_items = []
    for m in active_members:
        rows = cur.execute("SELECT item_ref, name, price, qty FROM cart_items WHERE member_id = ?", (m["id"],)).fetchall()
        combined_items.extend([dict(r) for r in rows])

    swiggy_mcp.update_food_cart(pb["swiggy_ref"], pb["travel_class"], combined_items)
    order_res = swiggy_mcp.place_order(pb["swiggy_ref"], pb["travel_class"], pb["drop_point"], combined_items)
    order_ref = order_res["order"]["orderId"]

    eta = pb["prep_time_min"] + pb["gate_distance_min"] + max(0, len(active_members) - 1)
    cur.execute(
        "UPDATE piggybacks SET status = 'OUT_FOR_DELIVERY', placed_order_ref = ?, eta_minutes = ? WHERE id = ?",
        (order_ref, eta, piggyback_id),
    )
    _log_event(
        conn,
        piggyback_id,
        "ORDER_PLACED_VIA_SWIGGY_MCP",
        {"order_ref": order_ref, "mcp_source": order_res["source"], "tool": order_res["tool"]},
    )
    conn.commit()
    detail = get_piggyback_detail(conn, piggyback_id, viewer_user_id=host_id)
    detail["mcp_order_response"] = order_res
    return detail
