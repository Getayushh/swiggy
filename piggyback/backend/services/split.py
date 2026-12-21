"""Split Calculator & Cart Optimizer (Section 4 & 8.2)."""

from typing import Any, Dict, List


def calculate_split(
    members: List[Dict[str, Any]],
    delivery_fee: float,
    platform_fee: float,
    min_order_value: float,
    free_delivery_threshold: float,
    available_menu: List[Dict[str, Any]] | None = None,
) -> Dict[str, Any]:
    active_members = [m for m in members if m["status"] in ("accepted", "confirmed", "delivered")]
    count = max(1, len(active_members))

    total_items = sum(m["items_total"] for m in active_members)
    free_delivery_unlocked = total_items >= free_delivery_threshold
    effective_delivery_fee = 0.0 if free_delivery_unlocked else float(delivery_fee)
    total_fees = effective_delivery_fee + float(platform_fee)

    solo_fee_baseline = float(delivery_fee) + float(platform_fee)
    per_member_fee = round(total_fees / count, 2)

    member_splits = []
    for m in active_members:
        discount = min(per_member_fee, float(m.get("discount_rupees", 0.0)))
        net_fee = round(max(0.0, per_member_fee - discount), 2)
        net_total = round(m["items_total"] + net_fee, 2)
        saved_vs_solo = round(max(0.0, solo_fee_baseline - net_fee), 2)
        member_splits.append({
            "member_id": m["id"],
            "user_id": m["user_id"],
            "name": m["name"],
            "hostel": m["hostel"],
            "tier": m["tier"],
            "role": m["role"],
            "status": m["status"],
            "items_total": round(m["items_total"], 2),
            "solo_fee": round(solo_fee_baseline, 2),
            "shared_fee_before_points": per_member_fee,
            "points_applied": m.get("points_applied", 0),
            "points_discount": round(discount, 2),
            "net_fee": net_fee,
            "net_total": net_total,
            "saved_vs_solo": saved_vs_solo,
            "bag_code": m.get("bag_code"),
        })

    away_from_mov = max(0.0, round(min_order_value - total_items, 2))
    away_from_free_delivery = max(0.0, round(free_delivery_threshold - total_items, 2))

    # Cart Optimizer AI/Rule suggestion: cheapest add-on that bridges the gap
    optimizer_suggestion = None
    gap = away_from_mov if away_from_mov > 0 else away_from_free_delivery
    if gap > 0 and available_menu:
        candidates = sorted(available_menu, key=lambda x: abs(x["price"] - gap))
        if candidates:
            pick = candidates[0]
            per_person_cost = round(pick["price"] / count, 2)
            optimizer_suggestion = {
                "item_ref": pick["item_ref"],
                "name": pick["name"],
                "price": pick["price"],
                "per_person_cost": per_person_cost,
                "reason": (
                    f"Add {pick['name']} (₹{int(pick['price'])}, just ₹{per_person_cost}/person) "
                    f"to unlock {'minimum order' if away_from_mov > 0 else 'free delivery'}!"
                ),
            }

    return {
        "member_count": count,
        "total_items": round(total_items, 2),
        "min_order_value": min_order_value,
        "free_delivery_threshold": free_delivery_threshold,
        "mov_met": total_items >= min_order_value,
        "free_delivery_unlocked": free_delivery_unlocked,
        "away_from_mov": away_from_mov,
        "away_from_free_delivery": away_from_free_delivery,
        "progress_pct": min(100, int((total_items / max(1, free_delivery_threshold)) * 100)),
        "solo_fee_baseline": round(solo_fee_baseline, 2),
        "per_member_fee": per_member_fee,
        "members": member_splits,
        "optimizer_suggestion": optimizer_suggestion,
    }
