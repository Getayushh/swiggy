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
from datetime import datetime, timezone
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
        self.token: Optional[str] = (os.getenv("SWIGGY_MCP_TOKEN") or "").strip() or None
        self.last_live_success: bool = False
        self.last_live_attempt_at: Optional[str] = None
        self.last_error: Optional[str] = None
        self.last_source: str = "mock_fallback"
        self.last_call_meta: Dict[str, Any] = {
            "servers": {
                "swiggy-food": FOOD_MCP_URL,
                "swiggy-instamart": IM_MCP_URL,
                "swiggy-dineout": DINEOUT_MCP_URL,
                "swiggy-scenes": SCENES_MCP_URL,
            },
        }

    def _refresh_token(self) -> Optional[str]:
        self.token = (os.getenv("SWIGGY_MCP_TOKEN") or "").strip() or None
        return self.token

    def get_status(self) -> Dict[str, Any]:
        token_configured = bool(self._refresh_token())
        if not token_configured:
            mode = "mock_fallback"
            status_label = "Demo / Mock Fallback (no MCP token configured)"
            connected = False
        elif self.last_live_success and self.last_error is None:
            mode = "live_verified"
            status_label = "Connected (last live Swiggy MCP request succeeded)"
            connected = True
        elif self.last_live_attempt_at and self.last_error:
            mode = "mock_fallback"
            status_label = "Token configured, live MCP request failed — using mock fallback"
            connected = False
        else:
            mode = "token_configured_unverified"
            status_label = "Token configured — live connection not yet verified"
            connected = False

        return {
            "mcp_provider": "Swiggy Official MCP Servers Only",
            "mode": mode,
            "status_label": status_label,
            "connected": connected,
            "token_configured": token_configured,
            "last_live_success": self.last_live_success,
            "last_live_attempt_at": self.last_live_attempt_at,
            "last_source": self.last_source,
            "last_error": self.last_error,
            "is_simulated": not connected,
            "simulation_note": (
                "Live Swiggy MCP calls are not verified; catalog, cart sync, order placement, "
                "individual payment shares, pickup OTPs, and Piggy Points run in prototype demo/simulation mode."
                if not connected
                else "Individual payment shares, pickup OTPs, and Piggy Points are simulated by Piggyback."
            ),
            "endpoints": {
                "food": {"url": FOOD_MCP_URL, "tools_count": 20, "active": True, "verified": connected and self.last_source == "swiggy_food_mcp"},
                "instamart": {"url": IM_MCP_URL, "tools_count": 16, "active": True, "verified": connected and self.last_source == "swiggy_im_mcp"},
                "dineout": {"url": DINEOUT_MCP_URL, "tools_count": 11, "active": False, "phase": "Phase 2 (Piggyback Dine)"},
                "scenes": {"url": SCENES_MCP_URL, "tools_count": 15, "active": False, "phase": "Phase 2 (Fest Perks)"},
            },
        }

    def _call_mcp(self, endpoint: str, tool_name: str, arguments: Dict[str, Any], source_name: str) -> Optional[Dict[str, Any]]:
        token = self._refresh_token()
        if not token:
            self.last_source = "mock_fallback"
            return None
        self.last_live_attempt_at = datetime.now(timezone.utc).isoformat()
        payload = {
            "jsonrpc": "2.0",
            "id": str(uuid.uuid4()),
            "method": "tools/call",
            "params": {"name": tool_name, "arguments": arguments},
        }
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        try:
            with httpx.Client(timeout=6.0) as client:
                resp = client.post(endpoint, json=payload, headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    if "result" in data:
                        self.last_live_success = True
                        self.last_error = None
                        self.last_source = source_name
                        return data["result"]
                    self.last_error = "MCP response missing result payload"
                else:
                    self.last_error = f"MCP endpoint returned HTTP {resp.status_code}"
        except Exception as exc:
            self.last_error = f"MCP request failed: {type(exc).__name__}"
        self.last_live_success = False
        self.last_source = "mock_fallback"
        return None

    def get_addresses(self) -> Dict[str, Any]:
        live = self._call_mcp(FOOD_MCP_URL, "get_addresses", {}, "swiggy_food_mcp")
        if live is not None:
            return {"source": "swiggy_food_mcp", "tool": "get_addresses", "simulated": False, "data": live}
        return {
            "source": "mock_fallback",
            "tool": "get_addresses",
            "simulated": True,
            "data": [
                {"addressId": "campus-gate-1", "label": "Gate 1 (Main)", "campus": "JIIT Noida Campus"},
                {"addressId": "campus-gate-2", "label": "Gate 2 (Hostel Zone)", "campus": "JIIT Noida Campus"},
                {"addressId": "campus-gate-3", "label": "Gate 3 (Academic)", "campus": "JIIT Noida Campus"},
            ],
        }

    def get_restaurant_menu(self, outlet_id: str, swiggy_ref: str, travel_class: str) -> Dict[str, Any]:
        endpoint = IM_MCP_URL if travel_class == "instamart" else FOOD_MCP_URL
        tool = "search_products" if travel_class == "instamart" else "get_restaurant_menu"
        source_name = f"swiggy_{'im' if travel_class == 'instamart' else 'food'}_mcp"
        live = self._call_mcp(endpoint, tool, {"restaurantId": swiggy_ref}, source_name)
        if live is not None:
            return {"source": source_name, "tool": tool, "simulated": False, "items": live}
        return {
            "source": "mock_fallback",
            "tool": tool,
            "simulated": True,
            "items": MOCK_MENUS.get(outlet_id, []),
        }

    def update_food_cart(self, swiggy_ref: str, travel_class: str, combined_items: List[Dict[str, Any]]) -> Dict[str, Any]:
        endpoint = IM_MCP_URL if travel_class == "instamart" else FOOD_MCP_URL
        tool = "update_im_cart" if travel_class == "instamart" else "update_food_cart"
        source_name = f"swiggy_{'im' if travel_class == 'instamart' else 'food'}_mcp"
        live = self._call_mcp(endpoint, tool, {"restaurantId": swiggy_ref, "items": combined_items}, source_name)
        if live is not None:
            return {"source": source_name, "tool": tool, "simulated": False, "cart": live}
        return {
            "source": "mock_fallback",
            "tool": tool,
            "simulated": True,
            "cart": {"restaurantId": swiggy_ref, "itemCount": sum(i["qty"] for i in combined_items), "status": "READY"},
        }

    def place_order(self, swiggy_ref: str, travel_class: str, drop_point: str, combined_items: List[Dict[str, Any]]) -> Dict[str, Any]:
        endpoint = IM_MCP_URL if travel_class == "instamart" else FOOD_MCP_URL
        tool = "place_im_order" if travel_class == "instamart" else "place_food_order"
        source_name = f"swiggy_{'im' if travel_class == 'instamart' else 'food'}_mcp"
        live = self._call_mcp(endpoint, tool, {"restaurantId": swiggy_ref, "dropPoint": drop_point, "items": combined_items}, source_name)
        if live is not None:
            return {"source": source_name, "tool": tool, "simulated": False, "order": live}
        order_ref = f"DEMO-SWG-{uuid.uuid4().hex[:6].upper()}"
        return {
            "source": "mock_fallback",
            "tool": tool,
            "simulated": True,
            "order": {
                "orderId": order_ref,
                "status": "SIMULATED_PLACED",
                "dropPoint": drop_point,
                "note": "Prototype simulation only — no real Swiggy order or payment transaction occurred.",
            },
        }


swiggy_mcp = SwiggyMCPAdapter()
