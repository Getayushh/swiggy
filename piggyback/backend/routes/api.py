"""FastAPI REST Routes (Section 10.2)."""

import hmac
import json
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel

from adapters.swiggy_mcp import swiggy_mcp
from db.database import get_connection
from db.seed import seed_database
from services.freshness import estimate_freshness
from services.match import score_and_explain_feed
from services.otp import mark_bag_noshow, verify_bag_otp
from services.piggyback import (
    apply_points_to_member,
    confirm_member_share,
    create_piggyback,
    decide_request,
    get_piggyback_detail,
    lock_group,
    place_piggyback_order,
    request_to_join,
)

router = APIRouter(prefix="/api")


class CartItemIn(BaseModel):
    item_ref: str
    name: str
    price: float
    qty: int = 1
    is_veg: bool = True


class CreatePiggybackIn(BaseModel):
    host_id: str
    outlet_id: str
    window_minutes: int = 10
    max_members: int = 4
    drop_point: str = "Gate 2 (Hostel Zone)"
    items: List[CartItemIn]


class JoinRequestIn(BaseModel):
    user_id: str
    items: List[CartItemIn]


class DecisionIn(BaseModel):
    host_id: str
    decision: str  # accept | reject


class UserActionIn(BaseModel):
    user_id: str


class RedeemIn(BaseModel):
    piggyback_id: str
    user_id: str
    points: int = 100


class CravingIn(BaseModel):
    user_id: str
    item_ref: str
    item_name: str
    item_price: float
    outlet_id: str
    time_window: str = "Tonight 9:30 - 10:30 PM"
    drop_point: str = "Gate 2 (Hostel Zone)"
    max_group_size: int = 4
    diet_pref: str = "veg"
    budget_cap: float = 250.0
    piggyback_mode: bool = True


class VerifyOtpIn(BaseModel):
    otp: str


@router.get("/mcp/status")
def mcp_status():
    return swiggy_mcp.get_status()


def _is_production_env() -> bool:
    return (
        os.getenv("RENDER", "").strip().lower() in ("true", "1", "yes")
        or os.getenv("ENVIRONMENT", "").strip().lower() == "production"
    )


def _demo_reset_policy() -> str:
    configured_token = os.getenv("DEMO_RESET_TOKEN", "").strip()
    if configured_token:
        return "token_required"
    if _is_production_env():
        return "disabled_production"
    return "enabled_local"


@router.get("/demo/status")
def demo_status():
    return {
        "reset_mode": _demo_reset_policy(),
        "is_production": _is_production_env(),
    }


@router.post("/demo/reset")
def reset_demo(x_demo_reset_token: Optional[str] = Header(default=None, alias="X-Demo-Reset-Token")):
    policy = _demo_reset_policy()
    if policy == "disabled_production":
        raise HTTPException(
            status_code=403,
            detail="Demo reset is disabled in production. Configure DEMO_RESET_TOKEN on the server to enable authorized resets.",
        )
    if policy == "token_required":
        expected = os.getenv("DEMO_RESET_TOKEN", "").strip()
        provided = (x_demo_reset_token or "").strip()
        if not provided or not hmac.compare_digest(provided, expected):
            raise HTTPException(
                status_code=403,
                detail="Authorized X-Demo-Reset-Token header required to reset the demo database.",
            )
    seed_database(force=True)
    return {"ok": True, "message": "Demo database reset to initial JIIT Noida seeded state."}


@router.get("/users")
def list_users():
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM users ORDER BY id ASC").fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d["passport_stamps_list"] = json.loads(d.get("passport_stamps") or "[]")
            result.append(d)
        return result
    finally:
        conn.close()


@router.get("/outlets")
def list_outlets():
    conn = get_connection()
    try:
        outlets = [dict(r) for r in conn.execute("SELECT * FROM outlets").fetchall()]
        for o in outlets:
            open_pbs = conn.execute(
                "SELECT id, host_id, window_end, max_members, drop_point FROM piggybacks WHERE outlet_id = ? AND status = 'OPEN'",
                (o["id"],),
            ).fetchall()
            o["open_piggybacks_count"] = len(open_pbs)
            o["open_piggybacks"] = [dict(p) for p in open_pbs]
        return outlets
    finally:
        conn.close()


@router.get("/outlets/{outlet_id}/menu")
def get_outlet_menu(outlet_id: str):
    conn = get_connection()
    try:
        outlet = conn.execute("SELECT * FROM outlets WHERE id = ?", (outlet_id,)).fetchone()
        if not outlet:
            raise HTTPException(status_code=404, detail="Outlet not found")
        return swiggy_mcp.get_restaurant_menu(outlet["id"], outlet["swiggy_ref"], outlet["travel_class"])
    finally:
        conn.close()


@router.get("/outlets/{outlet_id}/piggybacks")
def list_outlet_piggybacks(outlet_id: str, viewer_id: Optional[str] = Query(default=None)):
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT id FROM piggybacks WHERE outlet_id = ? AND status IN ('OPEN', 'LOCKED', 'OUT_FOR_DELIVERY') ORDER BY created_at DESC",
            (outlet_id,),
        ).fetchall()
        return [get_piggyback_detail(conn, r["id"], viewer_user_id=viewer_id) for r in rows]
    finally:
        conn.close()


@router.get("/piggybacks/{piggyback_id}")
def get_piggyback(piggyback_id: str, viewer_id: Optional[str] = Query(default=None)):
    conn = get_connection()
    try:
        return get_piggyback_detail(conn, piggyback_id, viewer_user_id=viewer_id)
    finally:
        conn.close()


@router.post("/piggybacks")
def open_piggyback(body: CreatePiggybackIn):
    conn = get_connection()
    try:
        return create_piggyback(
            conn,
            host_id=body.host_id,
            outlet_id=body.outlet_id,
            window_minutes=body.window_minutes,
            max_members=body.max_members,
            drop_point=body.drop_point,
            items=[i.model_dump() for i in body.items],
        )
    finally:
        conn.close()


@router.post("/piggybacks/{piggyback_id}/requests")
def join_piggyback(piggyback_id: str, body: JoinRequestIn):
    conn = get_connection()
    try:
        return request_to_join(conn, piggyback_id, body.user_id, [i.model_dump() for i in body.items])
    finally:
        conn.close()


@router.post("/piggybacks/{piggyback_id}/requests/{target_uid}")
def decide_join_request(piggyback_id: str, target_uid: str, body: DecisionIn):
    conn = get_connection()
    try:
        return decide_request(conn, piggyback_id, target_uid, body.host_id, body.decision)
    finally:
        conn.close()


@router.post("/piggybacks/{piggyback_id}/lock")
def lock_piggyback(piggyback_id: str, body: UserActionIn):
    conn = get_connection()
    try:
        return lock_group(conn, piggyback_id, body.user_id)
    finally:
        conn.close()


@router.post("/piggybacks/{piggyback_id}/confirm")
def confirm_share(piggyback_id: str, body: UserActionIn):
    conn = get_connection()
    try:
        return confirm_member_share(conn, piggyback_id, body.user_id)
    finally:
        conn.close()


@router.post("/piggybacks/{piggyback_id}/place")
def place_order(piggyback_id: str, body: UserActionIn):
    conn = get_connection()
    try:
        return place_piggyback_order(conn, piggyback_id, body.user_id)
    finally:
        conn.close()


@router.post("/points/redeem")
def redeem_points(body: RedeemIn):
    conn = get_connection()
    try:
        return apply_points_to_member(conn, body.piggyback_id, body.user_id, body.points)
    finally:
        conn.close()


@router.get("/freshness/preview")
def freshness_preview(outlet_id: str, member_count: int = 3, extra_stops: int = 0):
    conn = get_connection()
    try:
        outlet = conn.execute("SELECT * FROM outlets WHERE id = ?", (outlet_id,)).fetchone()
        if not outlet:
            raise HTTPException(status_code=404, detail="Outlet not found")
        return estimate_freshness(
            prep_time_min=outlet["prep_time_min"],
            gate_distance_min=outlet["gate_distance_min"],
            travel_class=outlet["travel_class"],
            member_count=member_count,
            extra_stops=extra_stops,
        )
    finally:
        conn.close()


@router.get("/cravings")
def list_cravings(user_id: Optional[str] = Query(default=None)):
    conn = get_connection()
    try:
        q = """
            SELECT c.*, o.name as outlet_name, o.travel_class, u.name as user_name, u.hostel
            FROM cravings c
            JOIN outlets o ON c.outlet_id = o.id
            JOIN users u ON c.user_id = u.id
        """
        if user_id:
            rows = conn.execute(q + " WHERE c.user_id = ? ORDER BY c.created_at DESC", (user_id,)).fetchall()
        else:
            rows = conn.execute(q + " ORDER BY c.created_at DESC").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/cravings")
def create_craving(body: CravingIn):
    conn = get_connection()
    try:
        cid = f"crav-{uuid.uuid4().hex[:6]}"
        status = "Piggyback Mode" if body.piggyback_mode else "Saved"
        conn.execute(
            """
            INSERT INTO cravings (id, user_id, item_ref, item_name, item_price, outlet_id, time_window, drop_point, max_group_size, diet_pref, budget_cap, piggyback_mode, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cid,
                body.user_id,
                body.item_ref,
                body.item_name,
                body.item_price,
                body.outlet_id,
                body.time_window,
                body.drop_point,
                body.max_group_size,
                body.diet_pref,
                body.budget_cap,
                1 if body.piggyback_mode else 0,
                status,
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()
        return {"ok": True, "id": cid, "status": status}
    finally:
        conn.close()


@router.get("/feed")
def get_piggyback_feed(user_id: str = Query(default="user-b")):
    conn = get_connection()
    try:
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user_row:
            raise HTTPException(status_code=404, detail="User not found")
        user = dict(user_row)
        user["passport_stamps_list"] = json.loads(user.get("passport_stamps") or "[]")

        open_rows = conn.execute("SELECT id FROM piggybacks WHERE status = 'OPEN'").fetchall()
        open_pbs = []
        for r in open_rows:
            d = get_piggyback_detail(conn, r["id"], viewer_user_id=user_id)
            d["total_items"] = d["split"]["total_items"]
            open_pbs.append(d)

        cravings = [
            dict(r)
            for r in conn.execute(
                "SELECT c.*, o.name as outlet_name FROM cravings c JOIN outlets o ON c.outlet_id = o.id"
            ).fetchall()
        ]
        return score_and_explain_feed(user, open_pbs, cravings)
    finally:
        conn.close()


@router.get("/partner/deliveries")
def list_partner_deliveries():
    conn = get_connection()
    try:
        pbs = conn.execute(
            """
            SELECT p.*, o.name as outlet_name, o.travel_class
            FROM piggybacks p JOIN outlets o ON p.outlet_id = o.id
            WHERE p.status IN ('OUT_FOR_DELIVERY', 'DELIVERED')
            ORDER BY p.created_at DESC
            """
        ).fetchall()
        result = []
        for pb in pbs:
            bags = conn.execute(
                """
                SELECT m.id, m.bag_code, m.user_id, m.role, m.status, m.collected_at, m.handoff_photo_url,
                       u.name as user_name, u.hostel
                FROM members m JOIN users u ON m.user_id = u.id
                WHERE m.piggyback_id = ? AND m.status IN ('confirmed', 'delivered', 'not_collected')
                ORDER BY m.bag_code ASC
                """,
                (pb["id"],),
            ).fetchall()
            bags_list = []
            for b in bags:
                bd = dict(b)
                bd["items"] = [
                    dict(ci)
                    for ci in conn.execute("SELECT name, qty, price FROM cart_items WHERE member_id = ?", (b["id"],)).fetchall()
                ]
                bags_list.append(bd)
            pbd = dict(pb)
            pbd["bags"] = bags_list
            result.append(pbd)
        return result
    finally:
        conn.close()


@router.post("/partner/bags/{bag_code}/verify")
def partner_verify_otp(bag_code: str, body: VerifyOtpIn):
    conn = get_connection()
    try:
        return verify_bag_otp(conn, bag_code, body.otp)
    finally:
        conn.close()


@router.post("/partner/bags/{bag_code}/no-show")
def partner_noshow(bag_code: str):
    conn = get_connection()
    try:
        return mark_bag_noshow(conn, bag_code)
    finally:
        conn.close()


@router.get("/dashboard/impact")
def dashboard_impact():
    conn = get_connection()
    try:
        events = [dict(r) for r in conn.execute("SELECT * FROM events ORDER BY created_at DESC").fetchall()]
        delivered_events = []
        for e in events:
            if e["type"] == "PIGGYBACK_DELIVERED":
                try:
                    delivered_events.append(json.loads(e["payload"]))
                except (TypeError, ValueError):
                    continue

        trips_saved = sum(p.get("trips_saved", 0) for p in delivered_events)
        rupees_saved = sum(p.get("rupees_saved", 0) for p in delivered_events)
        hot_ok_count = sum(1 for p in delivered_events if p.get("hot_ok") is True)
        fill_times = [p["fill_time_sec"] for p in delivered_events if isinstance(p.get("fill_time_sec"), (int, float))]
        avg_fill_sec = round(sum(fill_times) / len(fill_times)) if fill_times else 0

        total_pbs = conn.execute("SELECT COUNT(*) FROM piggybacks").fetchone()[0]
        filled_pbs = conn.execute(
            """
            SELECT COUNT(DISTINCT piggyback_id) FROM members
            WHERE role = 'piggybacker' AND status IN ('accepted', 'confirmed', 'delivered')
            """
        ).fetchone()[0]
        fill_rate = round((filled_pbs / total_pbs) * 100) if total_pbs > 0 else 0
        hot_guarantee_pct = round((hot_ok_count / len(delivered_events)) * 100) if delivered_events else 0

        points_issued = conn.execute("SELECT COALESCE(SUM(amount), 0) FROM points_ledger WHERE amount > 0").fetchone()[0]
        wrong_otp_blocks = sum(1 for e in events if e["type"] == "WRONG_OTP_REJECTED")
        wrong_bag_incidents = sum(1 for e in events if e["type"] in ("WRONG_BAG_INCIDENT", "WRONG_BAG_HANDOFF"))

        seeded_event_ids = {"ev-1", "ev-2", "ev-3"}
        seeded_events_count = sum(1 for e in events if e["id"] in seeded_event_ids)
        live_events_count = len(events) - seeded_events_count

        leaderboard = [
            dict(r)
            for r in conn.execute(
                """
                SELECT hostel, SUM(points) as total_points, COUNT(*) as active_students, ROUND(AVG(reliability), 1) as avg_reliability
                FROM users
                GROUP BY hostel
                ORDER BY total_points DESC
                """
            ).fetchall()
        ]

        return {
            "trips_saved": trips_saved,
            "rupees_saved": rupees_saved,
            "fill_rate_pct": fill_rate,
            "avg_time_to_fill_sec": avg_fill_sec,
            "hot_guarantee_pct": hot_guarantee_pct,
            "points_issued": points_issued,
            "wrong_bag_incidents": wrong_bag_incidents,
            "wrong_otp_blocks": wrong_otp_blocks,
            "total_piggybacks": total_pbs,
            "filled_piggybacks": filled_pbs,
            "delivered_count": len(delivered_events),
            "is_demo_data": True,
            "data_source": "prototype_seeded_and_session_events",
            "seeded_events_count": seeded_events_count,
            "live_events_count": live_events_count,
            "disclaimer": (
                "Prototype/demo data: includes seeded historical demonstration events and simulated session "
                "activity. These are not live Swiggy operational metrics."
            ),
            "leaderboard": leaderboard,
            "recent_events": events[:8],
        }
    finally:
        conn.close()
