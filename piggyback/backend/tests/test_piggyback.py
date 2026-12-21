import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))
os.environ["PIGGYBACK_DB_PATH"] = str(BACKEND_DIR / "test_piggyback.db")

from db.seed import seed_database
from main import app
from services.freshness import estimate_freshness

client = TestClient(app)


@pytest.fixture(autouse=True)
def fresh_db():
    seed_database(force=True)
    yield
    db_file = BACKEND_DIR / "test_piggyback.db"
    if db_file.exists():
        db_file.unlink()


def test_swiggy_mcp_only_status():
    res = client.get("/api/mcp/status")
    assert res.status_code == 200
    data = res.json()
    assert data["mcp_provider"] == "Swiggy Official MCP Servers Only"
    assert "food" in data["endpoints"]
    assert "instamart" in data["endpoints"]


def test_freshness_estimator_hot_vs_split():
    ok = estimate_freshness(prep_time_min=10, gate_distance_min=6, travel_class="hot_and_fresh", member_count=3)
    assert ok["stays_hot"] is True
    assert ok["status"] == "STAYS_HOT"

    too_slow = estimate_freshness(prep_time_min=12, gate_distance_min=12, travel_class="hot_and_fresh", member_count=4, extra_stops=1)
    assert too_slow["stays_hot"] is False
    assert too_slow["status"] == "SPLIT_RECOMMENDED"


def test_end_to_end_consent_split_points_and_otp_handoff():
    # 1. Student B requests to join pb-seed-1 (Haldiram's, Host = user-a)
    join_res = client.post(
        "/api/piggybacks/pb-seed-1/requests",
        json={
            "user_id": "user-b",
            "items": [{"item_ref": "hr-raj-kachori", "name": "Raj Kachori", "price": 145.0, "qty": 1, "is_veg": True}],
        },
    )
    assert join_res.status_code == 200

    # 2. Student C requests to join and Host rejects C
    join_c = client.post(
        "/api/piggybacks/pb-seed-1/requests",
        json={
            "user_id": "user-c",
            "items": [{"item_ref": "hr-pav-bhaji", "name": "Butter Pav Bhaji", "price": 150.0, "qty": 1, "is_veg": True}],
        },
    )
    assert join_c.status_code == 200

    acc_b = client.post("/api/piggybacks/pb-seed-1/requests/user-b", json={"host_id": "user-a", "decision": "accept"})
    assert acc_b.status_code == 200
    rej_c = client.post("/api/piggybacks/pb-seed-1/requests/user-c", json={"host_id": "user-a", "decision": "reject"})
    assert rej_c.status_code == 200

    # 3. Lock group
    lock_res = client.post("/api/piggybacks/pb-seed-1/lock", json={"user_id": "user-a"})
    assert lock_res.status_code == 200
    assert lock_res.json()["status"] == "LOCKED"

    # 4. Consent gate blocks placing order before both confirm
    blocked_place = client.post("/api/piggybacks/pb-seed-1/place", json={"user_id": "user-a"})
    assert blocked_place.status_code == 400
    assert "Consent gate blocked" in blocked_place.json()["detail"]

    # 5. Student B redeems 100 Piggy Points (fee drops to ₹0) & both confirm
    redeem_res = client.post("/api/points/redeem", json={"piggyback_id": "pb-seed-1", "user_id": "user-b", "points": 100})
    assert redeem_res.status_code == 200
    b_split = [m for m in redeem_res.json()["split"]["members"] if m["user_id"] == "user-b"][0]
    assert b_split["net_fee"] == 0.0

    assert client.post("/api/piggybacks/pb-seed-1/confirm", json={"user_id": "user-a"}).status_code == 200
    assert client.post("/api/piggybacks/pb-seed-1/confirm", json={"user_id": "user-b"}).status_code == 200

    # 6. Place order now succeeds
    place_res = client.post("/api/piggybacks/pb-seed-1/place", json={"user_id": "user-a"})
    assert place_res.status_code == 200
    assert place_res.json()["status"] == "OUT_FOR_DELIVERY"

    # 7. Fetch each member's private OTP
    pb_a = client.get("/api/piggybacks/pb-seed-1?viewer_id=user-a").json()
    pb_b = client.get("/api/piggybacks/pb-seed-1?viewer_id=user-b").json()
    mem_a = [m for m in pb_a["members"] if m["user_id"] == "user-a"][0]
    mem_b = [m for m in pb_b["members"] if m["user_id"] == "user-b"][0]

    # Demo safety moment: Member B's OTP on Member A's bag is REJECTED!
    wrong_otp = client.post(f"/api/partner/bags/{mem_a['bag_code']}/verify", json={"otp": mem_b["otp_code"]})
    assert wrong_otp.status_code == 200
    assert wrong_otp.json()["ok"] is False
    assert wrong_otp.json()["rejected"] is True

    # Correct OTP on A's bag succeeds and credits points
    ok_a = client.post(f"/api/partner/bags/{mem_a['bag_code']}/verify", json={"otp": mem_a["otp_code"]})
    assert ok_a.status_code == 200
    assert ok_a.json()["ok"] is True

    # Mark B as no-show; A remains delivered and unaffected
    noshow_b = client.post(f"/api/partner/bags/{mem_b['bag_code']}/no-show")
    assert noshow_b.status_code == 200
    assert noshow_b.json()["status"] == "not_collected"
