import hashlib
import json
from datetime import datetime, timedelta, timezone
from .database import get_connection, init_db


def hash_otp(otp: str) -> str:
    return hashlib.sha256(otp.encode("utf-8")).hexdigest()


def now_iso(offset_minutes: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(minutes=offset_minutes)).isoformat()


def seed_database(force: bool = False) -> None:
    init_db()
    conn = get_connection()
    try:
        cur = conn.cursor()
        existing = cur.execute("SELECT COUNT(*) FROM campuses").fetchone()[0]
        if existing > 0 and not force:
            # Non-destructive campus branding update for existing prototype DBs
            cur.execute(
                "UPDATE campuses SET name = ? WHERE id = ? AND name = ?",
                ("JIIT Noida Campus", "campus-1", "IIT Delhi Campus"),
            )
            conn.commit()
            return

        if force:
            for tbl in [
                "events",
                "points_ledger",
                "cravings",
                "cart_items",
                "members",
                "piggybacks",
                "outlets",
                "users",
                "campuses",
            ]:
                cur.execute(f"DELETE FROM {tbl}")

        # 1. Campus (JIIT Noida prototype)
        cur.execute(
            "INSERT INTO campuses (id, name, gate_points) VALUES (?, ?, ?)",
            ("campus-1", "JIIT Noida Campus", json.dumps(["Gate 1 (Main)", "Gate 2 (Hostel Zone)", "Gate 3 (Academic)"])),
        )

        # 2. Clearly fictional demo users (Student A = Host, B = Piggybacker, C = 3rd requester, D = No-show demo)
        users = [
            ("user-a", "Aarav Sharma", "aarav.demo@example.com", "campus-1", "Hostel B (Block B)", "Hostel Legend", 98.0, 340, 3, json.dumps(["outlet-haldiram", "outlet-instamart"])),
            ("user-b", "Diya Patel", "diya.demo@example.com", "campus-1", "Hostel B (Block B)", "Regular", 96.0, 145, 2, json.dumps(["outlet-dominos"])),
            ("user-c", "Rohan Verma", "rohan.demo@example.com", "campus-1", "Hostel A (Block A)", "Rookie", 88.0, 60, 1, json.dumps([])),
            ("user-d", "Kabir Nair", "kabir.demo@example.com", "campus-1", "Hostel C (Block C)", "Regular", 92.0, 180, 2, json.dumps(["outlet-haldiram"])),
            ("user-e", "Meera Iyer", "meera.demo@example.com", "campus-1", "Hostel D (Block D)", "Hostel Legend", 99.0, 410, 4, json.dumps(["outlet-haldiram", "outlet-chaipoint", "outlet-instamart"])),
        ]
        cur.executemany(
            "INSERT INTO users (id, name, college_email, campus_id, hostel, tier, reliability, points, streak_weeks, passport_stamps) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            users,
        )

        # 3. Outlets (Swiggy Food + Swiggy Instamart)
        outlets = [
            ("outlet-haldiram", "swiggy-food-haldirams-sda", "Haldiram's", "North Indian, Snacks, Sweets", "campus-1", 10, 6, "hot_and_fresh", 199, 299, 45, 10, 4.5),
            ("outlet-dominos", "swiggy-food-dominos-hauzkhas", "Domino's Pizza", "Pizzas, Fast Food", "campus-1", 12, 8, "hot_and_fresh", 249, 349, 45, 10, 4.3),
            ("outlet-chaipoint", "swiggy-food-chaipoint-sda", "Chai Point", "Beverages, Bakery, Snacks", "campus-1", 7, 5, "holds_well", 149, 249, 35, 10, 4.6),
            ("outlet-instamart", "swiggy-im-darkstore-hk", "Swiggy Instamart", "Groceries, Maggi, Midnight Snacks", "campus-1", 4, 5, "instamart", 149, 199, 30, 5, 4.8),
        ]
        cur.executemany(
            "INSERT INTO outlets (id, swiggy_ref, name, cuisine, campus_id, prep_time_min, gate_distance_min, travel_class, min_order_value, free_delivery_threshold, delivery_fee, platform_fee, rating) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            outlets,
        )

        # 4. Seeded Open Piggybacks (one at Haldiram's ready to join, one at Instamart)
        cur.execute(
            "INSERT INTO piggybacks (id, outlet_id, host_id, status, window_end, max_members, drop_point, min_order_value, created_at, eta_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("pb-seed-1", "outlet-haldiram", "user-a", "OPEN", now_iso(12), 4, "Gate 2 (Hostel Zone)", 199, now_iso(-3), 18),
        )
        cur.execute(
            "INSERT INTO members (id, piggyback_id, user_id, role, status, share_items, share_fees, otp_code, otp_hash, bag_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("mem-seed-1a", "pb-seed-1", "user-a", "host", "accepted", 160.0, 27.5, "4821", hash_otp("4821"), "PB-4821-A", now_iso(-3)),
        )
        cur.execute(
            "INSERT INTO cart_items (id, member_id, item_ref, name, price, qty, is_veg) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("ci-seed-1", "mem-seed-1a", "hr-chole-bhature", "Chole Bhature", 160.0, 1, 1),
        )

        cur.execute(
            "INSERT INTO piggybacks (id, outlet_id, host_id, status, window_end, max_members, drop_point, min_order_value, created_at, eta_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("pb-seed-2", "outlet-instamart", "user-e", "OPEN", now_iso(18), 5, "Gate 2 (Hostel Zone)", 149, now_iso(-2), 11),
        )
        cur.execute(
            "INSERT INTO members (id, piggyback_id, user_id, role, status, share_items, share_fees, otp_code, otp_hash, bag_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("mem-seed-2e", "pb-seed-2", "user-e", "host", "accepted", 112.0, 17.5, "7392", hash_otp("7392"), "PB-7392-A", now_iso(-2)),
        )
        cur.execute(
            "INSERT INTO cart_items (id, member_id, item_ref, name, price, qty, is_veg) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("ci-seed-2", "mem-seed-2e", "im-maggi-4pk", "Maggi 2-Minute Noodles (4 Pack)", 56.0, 2, 1),
        )

        # 5. Seeded Cravings for Feed
        cravings = [
            ("crav-1", "user-a", "hr-raj-kachori", "Raj Kachori", 145.0, "outlet-haldiram", "Tonight 9:30 - 10:30 PM", "Gate 2 (Hostel Zone)", 4, "veg", 250.0, 1, "Piggyback Mode", now_iso(-15)),
            ("crav-2", "user-d", "hr-paneer-tikka", "Paneer Tikka Roll", 175.0, "outlet-haldiram", "Tonight 9:30 - 10:30 PM", "Gate 2 (Hostel Zone)", 4, "veg", 250.0, 1, "Piggyback Mode", now_iso(-10)),
            ("crav-3", "user-e", "im-cold-coffee", "Nescafe Iced Latte + Lays", 110.0, "outlet-instamart", "Tonight 10:00 - 11:00 PM", "Gate 2 (Hostel Zone)", 5, "any", 200.0, 1, "Piggyback Mode", now_iso(-8)),
        ]
        cur.executemany(
            "INSERT INTO cravings (id, user_id, item_ref, item_name, item_price, outlet_id, time_window, drop_point, max_group_size, diet_pref, budget_cap, piggyback_mode, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            cravings,
        )

        # 6. Historical Points & Completed Events (for Dashboard & Leaderboard)
        ledger = [
            ("pl-1", "user-a", None, "host_mov_reached", 20, now_iso(-1440)),
            ("pl-2", "user-a", None, "otp_delivered", 10, now_iso(-1430)),
            ("pl-3", "user-b", None, "otp_delivered", 10, now_iso(-720)),
            ("pl-4", "user-e", None, "taste_passport_stamp", 15, now_iso(-360)),
            ("pl-5", "user-d", None, "otp_delivered", 10, now_iso(-180)),
        ]
        cur.executemany(
            "INSERT INTO points_ledger (id, user_id, piggyback_id, event, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ledger,
        )

        historical_events = [
            ("ev-1", None, "PIGGYBACK_DELIVERED", json.dumps({"members": 4, "trips_saved": 3, "rupees_saved": 105, "hot_ok": True, "fill_time_sec": 210}), now_iso(-1440)),
            ("ev-2", None, "PIGGYBACK_DELIVERED", json.dumps({"members": 3, "trips_saved": 2, "rupees_saved": 70, "hot_ok": True, "fill_time_sec": 180}), now_iso(-720)),
            ("ev-3", None, "PIGGYBACK_DELIVERED", json.dumps({"members": 4, "trips_saved": 3, "rupees_saved": 90, "hot_ok": True, "fill_time_sec": 240}), now_iso(-360)),
        ]
        cur.executemany(
            "INSERT INTO events (id, piggyback_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)",
            historical_events,
        )

        conn.commit()
    finally:
        conn.close()
