CREATE TABLE IF NOT EXISTS campuses (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gate_points TEXT NOT NULL -- JSON array
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    college_email TEXT NOT NULL UNIQUE,
    campus_id TEXT NOT NULL,
    hostel TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT 'Rookie',
    reliability REAL NOT NULL DEFAULT 95.0,
    points INTEGER NOT NULL DEFAULT 0,
    streak_weeks INTEGER NOT NULL DEFAULT 1,
    passport_stamps TEXT NOT NULL DEFAULT '[]', -- JSON array of outlet_ids
    FOREIGN KEY (campus_id) REFERENCES campuses(id)
);

CREATE TABLE IF NOT EXISTS outlets (
    id TEXT PRIMARY KEY,
    swiggy_ref TEXT NOT NULL,
    name TEXT NOT NULL,
    cuisine TEXT NOT NULL,
    campus_id TEXT NOT NULL,
    prep_time_min INTEGER NOT NULL,
    gate_distance_min INTEGER NOT NULL,
    travel_class TEXT NOT NULL, -- hot_and_fresh | holds_well | instamart
    min_order_value INTEGER NOT NULL DEFAULT 199,
    free_delivery_threshold INTEGER NOT NULL DEFAULT 299,
    delivery_fee INTEGER NOT NULL DEFAULT 45,
    platform_fee INTEGER NOT NULL DEFAULT 10,
    rating REAL NOT NULL DEFAULT 4.4,
    FOREIGN KEY (campus_id) REFERENCES campuses(id)
);

CREATE TABLE IF NOT EXISTS piggybacks (
    id TEXT PRIMARY KEY,
    outlet_id TEXT NOT NULL,
    host_id TEXT NOT NULL,
    status TEXT NOT NULL, -- DRAFT | OPEN | LOCKED | PLACED | OUT_FOR_DELIVERY | DELIVERED
    window_end TEXT NOT NULL,
    max_members INTEGER NOT NULL DEFAULT 4,
    drop_point TEXT NOT NULL,
    min_order_value INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    placed_order_ref TEXT,
    eta_minutes INTEGER,
    FOREIGN KEY (outlet_id) REFERENCES outlets(id),
    FOREIGN KEY (host_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    piggyback_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'piggybacker', -- host | piggybacker
    status TEXT NOT NULL, -- requested | accepted | rejected | confirmed | left | delivered | not_collected
    share_items REAL NOT NULL DEFAULT 0.0,
    share_fees REAL NOT NULL DEFAULT 0.0,
    points_applied INTEGER NOT NULL DEFAULT 0,
    discount_rupees REAL NOT NULL DEFAULT 0.0,
    otp_code TEXT,
    otp_hash TEXT,
    bag_code TEXT,
    collected_at TEXT,
    handoff_photo_url TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (piggyback_id) REFERENCES piggybacks(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS cart_items (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL,
    item_ref TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1,
    is_veg INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (member_id) REFERENCES members(id)
);

CREATE TABLE IF NOT EXISTS cravings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    item_ref TEXT NOT NULL,
    item_name TEXT NOT NULL,
    item_price REAL NOT NULL,
    outlet_id TEXT NOT NULL,
    time_window TEXT NOT NULL,
    drop_point TEXT NOT NULL,
    max_group_size INTEGER NOT NULL DEFAULT 4,
    diet_pref TEXT NOT NULL DEFAULT 'any',
    budget_cap REAL NOT NULL DEFAULT 300.0,
    piggyback_mode INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'Piggyback Mode',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (outlet_id) REFERENCES outlets(id)
);

CREATE TABLE IF NOT EXISTS points_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    piggyback_id TEXT,
    event TEXT NOT NULL,
    amount INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    piggyback_id TEXT,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL
);
