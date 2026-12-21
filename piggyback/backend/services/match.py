"""Rule-based Match Engine + Human-readable Explanations & Craving Nudges (Section 8)."""

from typing import Any, Dict, List


TIER_WEIGHT = {"Hostel Legend": 30, "Regular": 20, "Rookie": 10}


def score_and_explain_feed(
    user: Dict[str, Any],
    open_piggybacks: List[Dict[str, Any]],
    cravings: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Hard rules: same campus, same outlet (for hot food), open status, capacity left.
    Soft signals: hostel proximity, reliability & tier, savings, Taste Passport bonus.
    """
    stamps = user.get("passport_stamps_list", [])
    ranked_groups = []

    for pb in open_piggybacks:
        if pb["campus_id"] != user["campus_id"]:
            continue
        if pb["active_count"] >= pb["max_members"]:
            continue

        score = 50
        reasons = []

        # Hostel proximity
        if pb["host_hostel"] == user["hostel"]:
            score += 25
            reasons.append(f"same hostel ({user['hostel'].split(' ')[0]} {user['hostel'].split(' ')[1]})")
        else:
            reasons.append(pb["host_hostel"].split(" (")[0])

        # Tier & reliability
        score += TIER_WEIGHT.get(pb["host_tier"], 10)
        if pb["host_reliability"] >= 95:
            score += 10

        # Savings calculation
        solo_fee = pb["delivery_fee"] + pb["platform_fee"]
        projected_members = pb["active_count"] + 1
        projected_fee = round((0 if pb["total_items"] >= pb["free_delivery_threshold"] else pb["delivery_fee"] + pb["platform_fee"]) / projected_members)
        savings = max(0, int(solo_fee - projected_fee))
        score += min(30, savings)

        # Taste Passport bonus
        is_new_outlet = pb["outlet_id"] not in stamps
        if is_new_outlet:
            score += 12

        explanation = (
            f"Best match: {pb['active_count']} student{'s' if pb['active_count'] > 1 else ''} "
            f"({', '.join(reasons)}), saves you ₹{savings}"
            + (" + Taste Passport stamp!" if is_new_outlet else ".")
        )

        ranked_groups.append({
            "piggyback_id": pb["id"],
            "outlet_id": pb["outlet_id"],
            "outlet_name": pb["outlet_name"],
            "travel_class": pb["travel_class"],
            "drop_point": pb["drop_point"],
            "active_count": pb["active_count"],
            "max_members": pb["max_members"],
            "projected_fee": projected_fee,
            "solo_fee": int(solo_fee),
            "savings": savings,
            "is_new_outlet": is_new_outlet,
            "score": score,
            "explanation": explanation,
            "scoring_note": "Rule-based scoring + deterministic template explanation",
        })

    ranked_groups.sort(key=lambda x: x["score"], reverse=True)

    # Craving-timing nudges from active cravings on same campus
    nudges = []
    by_outlet: Dict[str, List[Dict[str, Any]]] = {}
    for c in cravings:
        if c["user_id"] != user["id"] and c["piggyback_mode"]:
            by_outlet.setdefault(c["outlet_id"], []).append(c)

    for outlet_id, items in by_outlet.items():
        first = items[0]
        nudges.append({
            "outlet_id": outlet_id,
            "outlet_name": first["outlet_name"],
            "time_window": first["time_window"],
            "count": len(items),
            "message": f"{len(items)} student{'s' if len(items) > 1 else ''} want {first['outlet_name']} ({first['time_window']}). Piggyback?",
        })

    return {"ranked_groups": ranked_groups, "craving_nudges": nudges}
