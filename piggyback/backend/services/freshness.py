"""Freshness Estimator & Hot Guarantee rules (Section 6)."""

from typing import Any, Dict

HOT_FRESHNESS_BUDGET_MIN = 25


def estimate_freshness(
    prep_time_min: int,
    gate_distance_min: int,
    travel_class: str,
    member_count: int,
    extra_stops: int = 0,
) -> Dict[str, Any]:
    handoff_overhead = max(0, (member_count - 1)) * 1 + extra_stops * 9
    total_eta = prep_time_min + gate_distance_min + handoff_overhead
    post_ready_time = gate_distance_min + handoff_overhead

    if travel_class == "hot_and_fresh":
        if extra_stops > 0 or post_ready_time > HOT_FRESHNESS_BUDGET_MIN or total_eta >= 32:
            return {
                "stays_hot": False,
                "status": "SPLIT_RECOMMENDED",
                "eta_minutes": total_eta,
                "post_ready_minutes": post_ready_time,
                "budget_minutes": HOT_FRESHNESS_BUDGET_MIN,
                "travel_class": travel_class,
                "badge": f"{total_eta} min — split recommended",
                "message": (
                    f"This group would take {total_eta} min (exceeds {HOT_FRESHNESS_BUDGET_MIN}-min hot-food freshness budget). "
                    "Split into 2 smaller same-outlet groups or order solo."
                ),
            }
        return {
            "stays_hot": True,
            "status": "STAYS_HOT",
            "eta_minutes": total_eta,
            "post_ready_minutes": post_ready_time,
            "budget_minutes": HOT_FRESHNESS_BUDGET_MIN,
            "travel_class": travel_class,
            "badge": f"{total_eta} min, stays hot",
            "message": f"Same-outlet hot guarantee met ({post_ready_time} min from kitchen to Gate handoff).",
        }

    if travel_class == "holds_well":
        return {
            "stays_hot": True,
            "status": "HOLDS_WELL",
            "eta_minutes": total_eta,
            "post_ready_minutes": post_ready_time,
            "budget_minutes": 40,
            "travel_class": travel_class,
            "badge": f"{total_eta} min, holds well",
            "message": "Packaged/bakery items hold quality well for up to 2 nearby outlets.",
        }

    return {
        "stays_hot": True,
        "status": "INSTAMART_FRESH",
        "eta_minutes": total_eta,
        "post_ready_minutes": post_ready_time,
        "budget_minutes": 45,
        "travel_class": travel_class,
        "badge": f"{total_eta} min, Instamart pool",
        "message": "Instamart dark-store items are sealed and fully shareable across any mix.",
    }
