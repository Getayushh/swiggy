"""
Swiggy MCP Adapter — the ONLY module in Piggyback that communicates with Swiggy MCP servers.

Targets Swiggy's official Streamable HTTP MCP endpoints:
  - Swiggy Food MCP:      https://mcp.swiggy.com/food
  - Swiggy Instamart MCP: https://mcp.swiggy.com/im
  - Swiggy Dineout MCP:   https://mcp.swiggy.com/dineout (Phase 2: Piggyback Dine)
  - Swiggy Scenes MCP:    https://mcp.swiggy.com/scenes  (Phase 2: Fest/Event Perks)

When SWIGGY_MCP_TOKEN is configured, calls are dispatched via JSON-RPC 2.0 (`tools/call`).
When unauthenticated or unreachable during local demoing, it seamlessly falls back to
deterministic campus mock data behind the exact same signatures and flags `source="mock_fallback"`.
"""

import os
import uuid
from typing import Any, Dict, List, Optional
import httpx

FOOD_MCP_URL = os.getenv("SWIGGY_MCP_FOOD_URL", "https://mcp.swiggy.com/food")
IM_MCP_URL = os.getenv("SWIGGY_MCP_IM_URL", "https://mcp.swiggy.com/im")
DINEOUT_MCP_URL = os.getenv("SWIGGY_MCP_DINEOUT_URL", "https://mcp.swiggy.com/dineout")
SCENES_MCP_URL = os.getenv("SWIGGY_MCP_SCENES_URL", "https://mcp.swiggy.com/scenes")

MOCK_MENUS: Dict[str, List[Dict[str, Any]]] = {
    "outlet-haldiram": [
        {"item_ref": "hr-chole-bhature", "name": "Chole Bhature", "price": 160.0, "is_veg": True, "category": "Mains", "popular": True},
        {"item_ref": "hr-raj-kachori", "name": "Raj Kachori", "price": 145.0, "is_veg": True, "category": "Chaat", "popular": True},
        {"item_ref": "hr-paneer-tikka", "name": "Paneer Tikka Roll", "price": 175.0, "is_veg": True, "category": "Rolls", "popular": False},
        {"item_ref": "hr-pav-bhaji", "name": "Butter Pav Bhaji", "price": 150.0, "is_veg": True, "category": "Snacks", "popular": True},
        {"item_ref": "hr-gulab-jamun", "name": "Hot Gulab Jamun (2 pcs)", "price": 65.0, "is_veg": True, "category": "Desserts", "popular": False},
        {"item_ref": "hr-masala-chaas", "name": "Masala Chaas", "price": 45.0, "is_veg": True, "category": "Beverages", "popular": False},
    ],
    "outlet-dominos": [
        {"item_ref": "dom-margherita", "name": "Margherita Pizza (Medium)", "price": 239.0, "is_veg": True, "category": "Pizzas", "popular": True},
        {"item_ref": "dom-peppy-paneer", "name": "Peppy Paneer Pizza (Medium)", "price": 329.0, "is_veg": True, "category": "Pizzas", "popular": True},
        {"item_ref": "dom-garlic-bread", "name": "Garlic Breadsticks", "price": 109.0, "is_veg": True, "category": "Sides", "popular": True},
        {"item_ref": "dom-choco-lava", "name": "Choco Lava Cake", "price": 99.0, "is_veg": True, "category": "Desserts", "popular": False},
    ],
    "outlet-chaipoint": [
        {"item_ref": "cp-ginger-chai", "name": "Ginger Chai Flask (Serves 2)", "price": 135.0, "is_veg": True, "category": "Chai", "popular": True},
        {"item_ref": "cp-bun-maska", "name": "Classic Bun Maska", "price": 75.0, "is_veg": True, "category": "Bakery", "popular": True},
        {"item_ref": "cp-poha-bowl", "name": "Indori Poha Bowl", "price": 115.0, "is_veg": True, "category": "Snacks", "popular": False},
        {"item_ref": "cp-samosa-2", "name": "Punjabi Samosa (2 pcs)", "price": 69.0, "is_veg": True, "category": "Snacks", "popular": True},
    ],
    "outlet-instamart": [
        {"item_ref": "im-maggi-4pk", "name": "Maggi 2-Minute Noodles (4 Pack)", "price": 56.0, "is_veg": True, "category": "Instant Food", "popular": True},
        {"item_ref": "im-cold-coffee", "name": "Nescafe Iced Latte Can", "price": 55.0, "is_veg": True, "category": "Beverages", "popular": True},
        {"item_ref": "im-lays-classic", "name": "Lay's Classic Salted (50g)", "price": 20.0, "is_veg": True, "category": "Munchies", "popular": True},
        {"item_ref": "im-amul-milk", "name": "Amul Taaza Milk (1L)", "price": 54.0, "is_veg": True, "category": "Dairy", "popular": False},
        {"item_ref": "im-oreo-pk", "name": "Cadbury Oreo Vanilla (120g)", "price": 35.0, "is_veg": True, "category": "Biscuits", "popular": True},
    ],
}


class SwiggyMCPAdapter:
    def __init__(self) -> None:
        self.token: Optional[str] = os.getenv("SWIGGY_MCP_TOKEN") or None
        self.last_call_meta: Dict[str, Any] = {
            "mode": "live" if self.token else "mock_fallback",
            "servers": {
                "swiggy-food": FOOD_MCP_URL,
                "swiggy-instamart": IM_MCP_URL,
                "swiggy-dineout": DINEOUT_MCP_URL,
                "swiggy-scenes": SCENES_MCP_URL,
            },
        }

    def get_status(self) -> Dict[str, Any]:
        return {
            "mcp_provider": "Swiggy Official MCP Servers Only",
            "mode": "live" if self.token else "mock_fallback",
            "token_configured": bool(self.token),
            "endpoints": {
                "food": {"url": FOOD_MCP_URL, "tools_count": 20, "active": True},
                "instamart": {"url": IM_MCP_URL, "tools_count": 16, "active": True},
                "dineout": {"url": DINEOUT_MCP_URL, "tools_count": 11, "active": False, "phase": "Phase 2 (Piggyback Dine)"},
                "scenes": {"url": SCENES_MCP_URL, "tools_count": 15, "active": False, "phase": "Phase 2 (Fest Perks)"},
            },
        }

    def _call_mcp(self, endpoint: str, tool_name: str, arguments: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        if not self.token:
            return None
        payload = {
            "jsonrpc": "2.0",
            "id": str(uuid.uuid4()),
            "method": "tools/call",
            "params": {"name": tool_name, "arguments": arguments},
        }
        headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        try:
            with httpx.Client(timeout=6.0) as client:
                resp = client.post(endpoint, json=payload, headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    if "result" in data:
                        return data["result"]
        except Exception:
            return None
        return None

    def get_addresses(self) -> Dict[str, Any]:
        live = self._call_mcp(FOOD_MCP_URL, "get_addresses", {})
        if live is not None:
            return {"source": "swiggy_food_mcp", "tool": "get_addresses", "data": live}
        return {
            "source": "mock_fallback",
            "tool": "get_addresses",
            "data": [
                {"addressId": "campus-gate-1", "label": "Gate 1 (Main)", "campus": "IIT Delhi Campus"},
                {"addressId": "campus-gate-2", "label": "Gate 2 (Hostel Zone)", "campus": "IIT Delhi Campus"},
                {"addressId": "campus-gate-3", "label": "Gate 3 (Academic)", "campus": "IIT Delhi Campus"},
            ],
        }

    def get_restaurant_menu(self, outlet_id: str, swiggy_ref: str, travel_class: str) -> Dict[str, Any]:
        endpoint = IM_MCP_URL if travel_class == "instamart" else FOOD_MCP_URL
        tool = "search_products" if travel_class == "instamart" else "get_restaurant_menu"
        live = self._call_mcp(endpoint, tool, {"restaurantId": swiggy_ref})
        if live is not None:
            return {"source": f"swiggy_{'im' if travel_class == 'instamart' else 'food'}_mcp", "tool": tool, "items": live}
        return {
            "source": "mock_fallback",
            "tool": tool,
            "items": MOCK_MENUS.get(outlet_id, []),
        }

    def update_food_cart(self, swiggy_ref: str, travel_class: str, combined_items: List[Dict[str, Any]]) -> Dict[str, Any]:
        endpoint = IM_MCP_URL if travel_class == "instamart" else FOOD_MCP_URL
        tool = "update_im_cart" if travel_class == "instamart" else "update_food_cart"
        live = self._call_mcp(endpoint, tool, {"restaurantId": swiggy_ref, "items": combined_items})
        if live is not None:
            return {"source": f"swiggy_{'im' if travel_class == 'instamart' else 'food'}_mcp", "tool": tool, "cart": live}
        return {
            "source": "mock_fallback",
            "tool": tool,
            "cart": {"restaurantId": swiggy_ref, "itemCount": sum(i["qty"] for i in combined_items), "status": "READY"},
        }

    def place_order(self, swiggy_ref: str, travel_class: str, drop_point: str, combined_items: List[Dict[str, Any]]) -> Dict[str, Any]:
        endpoint = IM_MCP_URL if travel_class == "instamart" else FOOD_MCP_URL
        tool = "place_im_order" if travel_class == "instamart" else "place_food_order"
        live = self._call_mcp(endpoint, tool, {"restaurantId": swiggy_ref, "dropPoint": drop_point, "items": combined_items})
        if live is not None:
            return {"source": f"swiggy_{'im' if travel_class == 'instamart' else 'food'}_mcp", "tool": tool, "order": live}
        order_ref = f"SWG-{uuid.uuid4().hex[:6].upper()}"
        return {
            "source": "mock_fallback",
            "tool": tool,
            "order": {
                "orderId": order_ref,
                "status": "PLACED",
                "dropPoint": drop_point,
                "note": "Combined cart placed on host Swiggy account; per-member payment & OTP simulated by Piggyback.",
            },
        }


swiggy_mcp = SwiggyMCPAdapter()
