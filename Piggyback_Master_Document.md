# Piggyback: Master Project Document

**Swiggy Campus Challenge: "What should Swiggy build next for India's college students?"**

| Item | Detail |
|---|---|
| Registration closed | 7 Dec 2026 |
| **Submission deadline** | **22 Dec 2026** |
| Result of Round 1 | 31 Dec 2026 |
| National finale | 15 Jan 2027 |
| Scoring | Business case (5-slide deck) **70%** + Prototype video **30%** |
| Submission form | https://tally.so/r/o9RLeO |

> This is the single source of truth for the project: the idea, the reasoning, the product design, the architecture, the prototype plan, the deck plan and the schedule. Numbers marked as assumptions are placeholders to be replaced with your own survey data and estimates, not Swiggy data.

---

## Table of contents

1. [The idea in brief](#1-the-idea-in-brief)
2. [Why we are building it](#2-why-we-are-building-it)
3. [How it maps to the brief](#3-how-it-maps-to-the-brief)
4. [Product design](#4-product-design)
5. [Safety and delivery design](#5-safety-and-delivery-design)
6. [Food quality: the Hot Guarantee](#6-food-quality-the-hot-guarantee)
7. [Piggy Points (rewards)](#7-piggy-points-rewards)
8. [Matching engine and AI](#8-matching-engine-and-ai)
9. [System architecture](#9-system-architecture)
10. [Data model and API](#10-data-model-and-api)
11. [Business impact](#11-business-impact)
12. [Execution plan: pilot and scale](#12-execution-plan-pilot-and-scale)
13. [Primary research plan](#13-primary-research-plan)
14. [Prototype specification](#14-prototype-specification)
15. [Presentation (PPT) plan](#15-presentation-ppt-plan)
16. [Demo video script](#16-demo-video-script)
17. [Three-day build schedule](#17-three-day-build-schedule)
18. [Risks and mitigations](#18-risks-and-mitigations)
19. [Decisions log](#19-decisions-log)
20. [Other ideas considered](#20-other-ideas-considered)
21. [Open items and caveats](#21-open-items-and-caveats)
22. [Glossary](#22-glossary)

---

## 1. The idea in brief

**Piggyback** is a campus-only ordering layer inside Swiggy. Verified students from the same campus **piggyback on each other's orders** from the **same outlet** (or the same Instamart store). They share delivery and platform fees, reach minimum order values together, and one delivery partner makes **one trip** for all of them. Every student still receives **only their own sealed bag**, handed over against **their own OTP**.

**One-line pitch:** *Split the fee, not the food.*

**Alternative pitch:** *Piggyback makes ordering cheaper, safer and more social for students by turning solo orders into trusted, shared trips.*

### The two entry points

| Entry point | Intent | What happens |
|---|---|---|
| **Offer a Piggyback** (on every outlet page) | "I'm ordering now" | A student builds a cart, toggles the option, and other students on the same campus see a live banner on that outlet page and can request to piggyback |
| **Cravings + Piggyback Mode** (wishlist) | "I want this later or tonight" | A student saves items, turns on Piggyback Mode, and the app surfaces matching students (the Piggyback Feed) |

Both lead into **one consent flow** and **one delivery flow**.

### The five promises (the trust model)

1. **Everyone consents.** The order is placed only after every member has been accepted and has confirmed their own share.
2. **Nobody pays for anyone else.** Each member pays their own share.
3. **Your own bag, your own OTP.** One delivery partner, separate sealed bags, one OTP per member. No student ever handles another student's food.
4. **Hot food stays hot.** Hot-food groups are same-outlet only, with a freshness budget (the Hot Guarantee).
5. **Rewards follow good behaviour.** Piggy Points are credited only after a member's own OTP-confirmed delivery.

---

## 2. Why we are building it

### 2.1 The campus insight

Three connected problems, each to be backed by your own survey number:

1. **Affordability.** Delivery fees, platform fees and minimum order values make small orders expensive or impossible, and some students skip ordering altogether.
2. **Fulfilment.** Many campuses restrict delivery partners at the gate, causing waits, cancellations and cold food, and wasting delivery-partner time.
3. **Group coordination.** Students already club orders informally, but coordinating friends, items and the split is painful, and doing it with strangers feels unsafe.

**Insight statement to validate:** a large share of students have skipped or abandoned an order because of fees or minimum order value, and would piggyback with verified students from their own campus if it were safe and easy.

### 2.2 Why Swiggy should solve it

- Students are a high-frequency segment with a long customer lifetime.
- Piggybacking converts orders that **would not have happened alone** into incremental orders.
- One trip serving several students lowers the cost per delivered order and reduces idle time at campus gates.
- A campus is a dense community, so referrals and habits spread quickly.
- It opens campuses with restricted entry through a defined gate-point handoff.

### 2.3 Why it is different

- It is built around **consent and safety**, which is a real product-design problem, not just a split-bill feature.
- It is applied **only where it protects quality** (same outlet for hot food, travel classes).
- It meets the user at the moment of intent (the outlet page) and also supports planned orders (the wishlist).
- Rewards are **funded by the savings** the product creates, which the business case can show.

---

## 3. How it maps to the brief

The brief asks for "one or more" focus areas, so depth on a few matters more than thin coverage of all.

| Brief area | Strength | How Piggyback covers it | Where to show it |
|---|---|---|---|
| Food ordering, discovery and delivery | Strong | Outlet-page Piggyback, Cravings, shared ordering, Taste Passport stamps | Slide 2, ordering flow in the prototype |
| Delivery and fulfilment experience | Strong | One trip for many students, sealed per-member bags, per-member OTP, gate point and collection window | Slide 3, rider view in the demo |
| Student affordability, rewards, loyalty, engagement | Strong | Shared fees and minimum order, Piggy Points, streaks, tiers, leaderboard | Slide 4, points and redeem screens |
| Campus occasions, communities, group experiences | Strong | Hostel-level pools, "most active hostel," exam-night and fest-night orders | Slide 2, survey results |
| AI-led solutions | Needs real work | Match explanations, craving-timing nudges, cart optimizer (Section 8) | Slide 2, one visible AI moment in the demo |
| Dining out and restaurant experiences | Light | Phase 2 "Piggyback Dine" group bookings through Dineout | Slide 5 roadmap only |

The product must read as **one problem, one product**, not a feature list of six.

---

## 4. Product design

### 4.1 Roles

| Role | Meaning |
|---|---|
| **Host** | The student who opens a Piggyback (or creates a group from a wishlist match) |
| **Piggybacker** | A student who requests to join a host's order |
| **Delivery partner** | The Swiggy rider. Always called "delivery partner" in the docs to avoid confusion with "rider" in the sense of a person riding along |
| **Swiggy ops** | Internal team viewing the impact dashboard |

### 4.2 Flow A: Offer a Piggyback (outlet page)

**Host**
1. Builds a cart at an outlet and sees a checkout toggle: **"Offer a Piggyback."**
2. Sets a window (order goes out in 10, 15 or 20 minutes), max members (2 to 5) and the drop point (gate point).
3. The outlet page now shows a live badge to other students on the same campus.

**Piggybacker**
1. Opens the same outlet page and sees a banner: *"2 people from your campus are ordering here, closing in 8 min. Piggyback on their order?"*
2. Taps **Piggyback**, chooses items, and sees a preview of their share: items, their part of delivery and platform fees, and progress toward the minimum order or free-delivery threshold.
3. The host receives a request card with the Piggybacker's first name, hostel, tier badge and reliability score, and chooses **Accept** or **Reject**.
4. If accepted, the Piggybacker confirms their own share. The host's cart shows the combined total and per-person split.
5. When the timer ends or the group is full, **one order is placed**. Each member gets a sealed bag and their own OTP.

**Why each side joins**
- **Host:** lower delivery share, points for hosting, and the ability to order at all if their cart was under the minimum.
- **Piggybacker:** reaches a minimum cart value they could not reach alone, pays less in fees, earns points and does not have to start anything.
- **Swiggy:** bigger basket per trip, fewer trips, and orders that would not otherwise exist.

### 4.3 Flow B: Cravings and Piggyback Mode (wishlist)

- **Cravings:** a student saves items from restaurants or Instamart as "I want this later," with an optional time window (for example "tonight 9 to 10 pm"). Status: **Saved → Piggyback Mode → Matched → Confirmed → Placed.**
- **Piggyback Mode:** a toggle on a craving: "Open to piggyback." The student sets preferences: same restaurant (required), time window, drop point, max group size (2 to 5), veg or non-veg mix, budget cap.
- **Piggyback Feed:** pool cards such as *"3 students in Hostel B want Haldiram's tonight at 9:30. Your delivery share would drop from ₹45 to ₹15."*
- **Actions:** Send request, Accept, Reject, Leave group.
- Similar students on the same campus can select or request to piggyback, and existing members accept or reject. **The order is placed only after everyone accepts.**

### 4.4 The consent gate (state machine)

```
 DRAFT ──open──► OPEN ──request──► REQUESTED ──host accepts──► ACCEPTED
                  ▲                    │                           │
                  │                    └─host rejects─► back to OPEN
                  │
   (cutoff timer or group full)
                  ▼
               LOCKED ──every member confirms own share──► PLACED
                  │                                          │
   (a member drops, or timer expires)               OUT_FOR_DELIVERY
                  ▼                                          │
     re-open with smaller group                  per-bag OTP verified
     or members choose to order solo                         ▼
                                                        DELIVERED
                                       (a no-show becomes NOT_COLLECTED)
```

**Rules enforced in code, not only in the UI**
- A group can move to PLACED only if **every** member is `confirmed`.
- No joins after the cutoff.
- Each member pays only their own share. The host never fronts money.
- Hot-food groups are single-outlet by construction.
- Rejection reasons are never shown to the other person.
- **Privacy:** other students see only "2 people from your campus" until a request is sent, and then only first name, hostel and badge reach the host.
- **Host drops out** before cutoff: Piggybackers are notified and can continue as a smaller group under a new host or order solo.
- **Minimum order not met:** the app shows how much more is needed and suggests inviting others.
- **Late confirmation:** a timer (for example 10 minutes) auto-cancels the group to protect the others.
- **No match found** after a set time: offer to order solo through the normal flow.

### 4.5 Taste Passport

Each new restaurant a student tries through a Piggyback earns a **stamp**. A card of 5 stamps earns a bonus. The Cravings screen can show "3 students want this place you haven't tried, with a stamp bonus." This adds long-tail discovery on top of cost saving.

### 4.6 Impact screen

A personal screen showing "You saved ₹X and prevented Y delivery trips this month," plus a hostel leaderboard. It drives repeat use and gives the pitch a sustainability angle (trips and packaging saved).

---

## 5. Safety and delivery design

**Decision: the student "Relayer" idea (a student carrying another student's order inside the campus) is dropped.** It is unsafe, and no peer ever handles another person's food. Only the delivery partner hands over bags.

**Goal: every person receives only their own order and no one else's.**

1. **Separate sealed bags.** Each member's items are packed in their own sealed bag, labelled with name, hostel and a short order code (for example `PB-4821-B`). One delivery partner carries all bags in one trip, and nothing is mixed.
2. **Per-member OTP.** Each member has their own OTP in the app. The delivery partner hands over a bag only after that member reads out their OTP. One person's OTP never opens another person's bag.
3. **Gate-point handoff.** Bags are handed directly to members at a fixed, visible gate point, and the group is told the arrival time.
4. **Presence window and fallback.** Each member's app shows "Delivery partner arrives in 6 min, be at Gate 2." If a member does not show within the window (for example 5 minutes), the bag is marked "not collected," the other members are unaffected, and the no-show follows the normal refund policy plus a reliability and points penalty.
5. **Optional second layer.** The delivery partner app shows the member's name and college ID photo next to the OTP prompt so the person collecting can be matched. Strong for the pitch, not essential for the prototype.
6. **Handoff photo proof.** The delivery partner records a photo of the bag at the gate (bag only, no faces), tied to the OTP confirmation, which helps resolve "I never got it" disputes.
7. **Wrong-bag protection.** If the wrong bag is picked up, the OTP and bag-code check fails, since the app shows each member's code, name and bag label for every handoff.
8. **Trust and verification.** College email or student ID verification, a reliability score, and no money moving between students.

**Check before building:** read the Swiggy MCP documentation to see whether per-order delivery OTPs are exposed. If not, simulate the OTP in your own backend and say so in the video.

**Survey support:** ask whether students feel comfortable collecting their own sealed bag from the delivery partner at the gate and whether an individual OTP makes them trust it more.

---

## 6. Food quality: the Hot Guarantee

The main weakness of shared orders is **multi-restaurant pickups making food cold**. The answer is to apply sharing only where it does not hurt quality.

### 6.1 Travel classes

| Class | Examples | Rule |
|---|---|---|
| **Hot-and-fresh** | Biryani, pizza, fries, dosa, fast food | **Same restaurant only**, one pickup, short ride |
| **Holds well** | Packaged snacks, desserts, cold drinks, bakery, sealed items | Up to **2 nearby outlets** allowed |
| **Instamart / groceries** | Maggi, milk, toiletries, stationery | Fully shareable, with any mix of items from the same dark store |

### 6.2 Rules that protect quality

1. **Same restaurant by default for hot food.** The outlet-page Piggyback is single-outlet by design.
2. **Freshness budget.** A maximum time from food ready to the last drop (for example 25 minutes for hot items). The matching engine rejects or splits any group that would exceed it, using prep time, gate distance and number of drops.
3. **Pickup-last sequencing.** If two outlets are involved, hot food is picked up last and holds-well items first.
4. **Limited drops.** A gate point keeps drop time short and predictable.
5. **Hot-bag standard.** Insulated bags for shared hot orders, with each member's items sealed separately.
6. **Live indicator in the UI**, such as "Estimated delivery: 18 min, stays hot," or "This group would take 35 min, splitting into 2 groups."
7. **Restaurant clusters (phase 2).** Pooling across outlets in the same food street near campus, where pickups are minutes apart.

### 6.3 When a group cannot stay hot

The student chooses: **split into two smaller groups** (each one restaurant), **wait for more people from the same restaurant**, or **order solo**. No one is pushed into a cold-food outcome. This is a decision step before locking.

### 6.4 Pilot sequencing

Start with Instamart and same-restaurant Piggybacks. Expand to multi-outlet groups only if quality metrics hold.

---

## 7. Piggy Points (rewards)

Points reward the behaviours that make the product work and are **funded by the savings it creates**.

### 7.1 Earning

| Action | Points | Why Swiggy wants it |
|---|---|---|
| Join and complete a Piggyback | +10 | Trip saved |
| Host a Piggyback that reaches the minimum order value | +20 | Supply of groups |
| Confirm your share within the timer | +5 | Fewer failed groups |
| Invite a friend who completes a first Piggyback | +30 | Acquisition |
| Try a new restaurant through a Piggyback (Taste Passport stamp) | +15 | Long-tail discovery |
| Drop out after confirming | -15 and a reliability drop | Protects groups |

**Streak bonus:** Piggyback 3 weeks in a row for a 1.5x multiplier, which builds the weekly habit behind frequency and retention.

### 7.2 Reliability tiers (connected to matching)

Names are optional branding. Default: **Rookie → Regular → Hostel Legend** (pig-themed alternative: Piglet → Piggy → Big Pig).

- **Rookie** (0 to 99 points): can join groups.
- **Regular** (100 to 299): can host and gets priority matching.
- **Hostel Legend** (300+): hostel-level badge, early access to campus deals, can open hostel-wide pools.

Tier feeds the match score, so **good behaviour makes the next Piggyback easier to find.**

### 7.3 Spending

- Delivery-fee waiver (for example 100 points = free delivery share on one Piggyback).
- Restaurant-funded vouchers for stamps collected at the same restaurant (partner-funded, not Swiggy-funded).
- Event perks through society and fest bundles.
- Leaderboard rewards, such as a group treat for the most active hostel of the month.

Keep redemption simple for the demo: the delivery-fee waiver plus one partner voucher.

### 7.4 Funding logic (for slide 4)

- Let **C** = Swiggy's cost per delivery trip (partner payout plus idle time).
- A group of 4 replaces 4 trips with 1, saving **3C**.
- Cap points payout at a fraction of that, for example **≤ 40% of 3C** across the group.
- Net saving per group is then at least about **1.8C**, plus the higher basket value.

These are assumptions. Use a clearly labelled range and show a sensitivity table (C = low, mid, high).

### 7.5 Anti-abuse

- Points are credited only after **delivery with each member's own OTP confirmation**, never at order placement.
- Daily and weekly caps.
- Referral points only after the friend's first completed Piggyback.
- Repeat pairing patterns are flagged and point value is reduced for repeat pairs.
- Cancellations after locking cost points.

---

## 8. Matching engine and AI

### 8.1 Matching

**Hard rules (must all hold):** same campus; same outlet or Instamart store; overlapping time window; compatible drop point; freshness budget not exceeded for hot items.

**Soft ranking signals:** hostel proximity, tier and reliability, similar budgets, diet compatibility, past successful Piggybacks.

**Output:** ranked groups, each with a plain-language reason.

### 8.2 AI components (make them real and visible)

1. **Match explanations.** Turns scores into a human sentence ("Best match: 3 students, Hostel B, saves you ₹30").
2. **Craving timing.** Learns from past orders and cravings when a student usually orders (for example exam nights at 11 pm) and nudges "2 students want Haldiram's at 10:30, Piggyback?"
3. **Cart optimizer.** Shows how far the group is from the minimum order or free-delivery threshold and suggests the add-on with the lowest cost per person.
4. **Group assistant (optional).** Summarises choices, sends confirmation reminders, drafts request messages.

**Build approach for the time available:** matching is a **rule-based scoring function** (fast, explainable). The Claude API is used for explanations and nudges only. State in the video which parts are rules and which are a model.

---

## 9. System architecture

```
┌──────────────────────────── CLIENT (React + Tailwind, mobile-width) ───────────────┐
│  Student App                 Delivery Partner View        Impact Dashboard          │
│  - Outlet page + banner      - Bag list per group         - Trips saved, ₹ saved    │
│  - Host toggle + requests    - OTP entry per bag          - Fill rate, time-to-fill │
│  - Cravings + Feed           - No-show button             - Points issued           │
│  - Split + confirm + points  - Handoff photo (mock)       - Hostel leaderboard      │
└───────────────┬───────────────────────────┬───────────────────────┬────────────────┘
                │ REST                      │ WebSocket (or 2-second polling)
┌───────────────▼───────────────────────────▼───────────────────────▼────────────────┐
│                        BACKEND API (FastAPI or Node/Express)                        │
│                                                                                     │
│  Auth & Campus      Piggyback Service     Match Engine        Freshness Estimator   │
│  (mock college      (consent state        (hard rules +       (prep time + gate     │
│   email/ID check)    machine, timers)      soft scoring)       distance + drops)    │
│                                                                                     │
│  Split Calculator   Points Ledger         OTP & Handoff       AI Service            │
│  (items + fees +    (earn, spend, caps,   (per-member OTP,    (Claude API:          │
│   points applied)    anti-abuse)           bag codes, audit)   explanations, nudges)│
│                                                                                     │
│  Swiggy MCP Adapter  ← the ONLY module that calls MCP (search, menu, cart, order,   │
│                         tracking), with a mock fallback behind the same signatures  │
└───────────────┬─────────────────────────────────────────────────┬───────────────────┘
                │                                                 │
        ┌───────▼────────┐                               ┌────────▼─────────┐
        │ Database       │                               │ Swiggy MCP       │
        │ SQLite (demo)  │                               │ (whatever the    │
        │ Postgres (scale│                               │  docs expose)    │
        │ story)         │                               │                  │
        └────────────────┘                               └──────────────────┘
```

### 9.1 Two key design decisions

1. **One MCP adapter module.** Every Swiggy call goes through it, with a mock fallback using the same function signatures. If a tool is missing or fails during recording, the demo still runs, and the video states honestly which calls are real and which are simulated.
2. **The Piggyback layer is our own backend.** Open Piggybacks, requests, consent, points and OTP are our logic. Swiggy MCP supplies restaurant, menu, cart and order data.

### 9.2 Modules

| Module | Responsibility |
|---|---|
| **Auth & Campus** | Mock college-email verification. Each user has campus, hostel, tier, reliability score and points balance |
| **Piggyback Service** | Owns the consent state machine and the timers. The heart of the product |
| **Match Engine** | Hard rules plus soft scoring, outputting ranked groups with reasons |
| **Freshness Estimator** | Estimates time from food ready to last drop; returns "stays hot" or "split recommended" using the travel class |
| **Split Calculator** | Each member's items plus their share of delivery and platform fees, minus points applied, plus progress toward the minimum order or free-delivery threshold |
| **Points Ledger** | Append-only earn and spend events with caps and repeat-pair reduction; credits only after a member's own OTP |
| **OTP & Handoff** | One OTP and one bag code per member; verifies the OTP against that member's bag only; records collected, wrong OTP and no-show with timestamps |
| **AI Service** | Two calls: match explanations and craving nudges |
| **Swiggy MCP Adapter** | Single gateway to Swiggy capabilities with mock fallback |

### 9.3 Real versus simulated (state this in the video)

| Component | Prototype approach |
|---|---|
| Restaurant search, menus, cart, order, tracking | **Real via Swiggy MCP** wherever the tools exist (verify in the docs) |
| Multi-user accounts | Seeded users with a "switch user" control |
| Per-member payment | Simulated split in our UI (one host account places the combined cart if MCP supports only one account) |
| Per-member delivery OTP | Simulated in our backend unless MCP exposes it |
| Delivery partner app | Our own second tab |
| Points, tiers, leaderboard | Our backend with seeded history |
| Matching | Rule-based, real code |
| AI explanations | Real Claude API call |

### 9.4 Stack

- **Frontend:** React with Tailwind and a WebSocket client (or polling every 2 seconds), mobile-width layout.
- **Backend:** FastAPI (Python) or Node/Express, whichever is faster for you.
- **Database:** SQLite for the demo, Postgres in the scale-up story.
- **AI:** Claude API.
- **Hosting:** Vercel or Render, or a local run for recording.

### 9.5 Folder structure

```
piggyback/
  frontend/
    student/  delivery-partner/  dashboard/  components/
  backend/
    routes/
    services/   (piggyback, match, freshness, split, points, otp, ai)
    adapters/   swiggy_mcp.*        <- the only file that touches MCP
    db/         (schema, seed)
  docs/         (deck, survey results, video script, this file)
```

---

## 10. Data model and API

### 10.1 Data model

```
users           id, name, college_email, campus_id, hostel, tier, reliability, points
campuses        id, name, gate_points[]
outlets         id, swiggy_ref, name, campus_id, prep_time_min, gate_distance_min, travel_class
piggybacks      id, outlet_id, host_id, status, window_end, max_members, drop_point,
                min_order_value, created_at, placed_order_ref
members         id, piggyback_id, user_id,
                status (requested|accepted|rejected|confirmed|left),
                share_items, share_fees, points_applied, otp_hash, bag_code, collected_at
cart_items      id, member_id, item_ref, name, price, qty
cravings        id, user_id, item_ref, outlet_id, window, piggyback_mode, status
points_ledger   id, user_id, piggyback_id, event, amount, created_at   (append-only)
events          id, piggyback_id, type, payload, created_at            (audit + dashboard)
```

### 10.2 API surface

```
POST /piggybacks                       host opens a Piggyback on an outlet
GET  /outlets/:id/piggybacks           live open Piggybacks for the banner
POST /piggybacks/:id/requests          Piggybacker requests to join (with cart)
POST /piggybacks/:id/requests/:uid     host accepts or rejects
POST /piggybacks/:id/confirm           member confirms own share
POST /piggybacks/:id/leave             member leaves
GET  /piggybacks/:id/split             per-member split preview
POST /piggybacks/:id/place             places the order (checks all confirmed)
GET  /cravings   POST /cravings        cravings CRUD
GET  /feed                             ranked Piggyback Feed cards
POST /points/redeem                    apply points to a split
POST /partner/bags/:code/verify        delivery partner submits the member's OTP
POST /partner/bags/:code/no-show       mark not collected
GET  /dashboard/impact                 aggregate numbers
WS   /live                             live updates, timers, status changes
```

---

## 11. Business impact

| Lever | Mechanism | Metric |
|---|---|---|
| Frequency | Craving reminders and Piggyback nudges | Orders per student per month |
| Basket size | Minimum order value met together | Average order value per trip |
| **Incremental orders** | Orders that would not happen solo | Share of Piggyback orders that are net new |
| Delivery cost | One trip serves 3 to 5 students | Cost per delivered order |
| Serviceability | Gate-point handoff at restricted campuses | New campus coverage |
| Retention | Points, streaks, leaderboard | 30-day repeat rate |
| New users | Friends invited to complete a Piggyback | Referral and activation rate |

**Lead with incremental orders**, and with Instamart and same-restaurant groups, since they deliver savings with no quality risk.

**Unit-economics logic to show:** 4 students sharing = 1 delivery trip instead of 4. Build a small assumptions sheet (cost per trip C, average fee per order, points budget) with a **low, mid and high sensitivity table**, and label every value as an assumption or as a survey result.

**Sustainability angle:** delivery trips and packaging saved per shared order, shown on the impact screen.

---

## 12. Execution plan: pilot and scale

### 12.1 Pilot

- **Scope:** one campus, 2 to 3 hostels, 4 weeks.
- **Phase 1 contents:** Instamart and same-outlet Piggybacks, outlet-page entry and Cravings, per-member sealed bags and OTP, Piggy Points.
- **A/B test:** half the pilot hostels get Piggy Points and half do not, to measure the effect of rewards on repeat Piggybacking.

### 12.2 Scale

- **Phase 2:** multi-outlet clusters for holds-well items, society and fest bulk orders, and **Piggyback Dine** (group bookings through Dineout).
- **Phase 3:** more campuses, restaurant-funded vouchers, deeper AI (demand forecasting for delivery-partner planning).

### 12.3 Dependencies

- A defined gate point and campus access arrangement.
- Restaurant willingness to pack sealed per-member bags (one sticker per member).
- Delivery-partner app changes for per-member OTP entry.
- A Piggyback and points backend integrated with Swiggy's order flow.

### 12.4 Success metrics

Fill rate (opened Piggybacks that get at least one Piggybacker), time-to-fill, share of hot shared orders delivered within the freshness budget, food-quality rating versus solo orders, cost per delivered order, orders per student per month, 30-day repeat rate, referral activation, and wrong-bag incidents (target zero).

### 12.5 Estimated cost

Estimate from your own assumptions (engineering time, points budget, delivery-partner app changes, packaging labels) and label them as estimates.

---

## 13. Primary research plan

Required: at least one form of campus-level validation. Do **all three** below if time allows.

### 13.1 Survey (15 to 20 questions, about 50 to 100 responses from hostel and class groups)

- How often do you order per week, and why do you skip ordering?
- Have you ever skipped or abandoned an order because of delivery fee or minimum order value?
- Have you ever asked friends to club an order, and how did you coordinate it?
- Would you join a stranger's order from your campus if it saved you ₹30 or more? (1 to 5)
- Would you open your own order to others for a lower delivery share?
- How long would you wait for a group to fill: 5, 10 or 15 minutes?
- Would you share hot food if it arrived 5 to 10 minutes later?
- Which would you share: hot food, snacks or groceries?
- Would you feel comfortable collecting your own sealed bag from the delivery partner at the gate? (1 to 5)
- What would worry you (wrong bag, hygiene, waiting, strangers)?
- Would an individual OTP per member make you trust it more?
- Would a reward make you more likely to piggyback? (1 to 5)
- Which reward would you want most: free delivery, restaurant vouchers or event perks?
- Would a reliability tier make you trust strangers more?
- Would you refer a friend for a points bonus?
- What is your biggest issue with gate delivery (wait time, partner not allowed inside)?

### 13.2 Observation

Spend 30 minutes at your campus gate at dinner time. Note delivery-partner wait times and how many orders arrive together. Take a photo for slide 1.

### 13.3 Concept test

Show 5 to 6 friends the prototype and record whether they would accept or reject a Piggyback request and why. A quick **name test** (which of the shortlisted names friends repeat back unprompted) can also be reported.

### 13.4 Key numbers to capture

- % who skipped an order because of fees or minimum order value
- % willing to piggyback with a verified campus student
- Average gate wait time
- % more likely to piggyback with rewards
- % comfortable with sealed-bag-plus-OTP collection

**For the deck:** pick the one strongest number and state how it changed the design (for example, "X% worried about wrong bags → per-member sealed bags and OTP").

---

## 14. Prototype specification

**Goal:** a web app and a 2 to 3 minute video showing one end-to-end journey, using Swiggy MCP wherever relevant. It must bring the business case to life, not be a separate idea.

### 14.1 Three views

| View | User | Purpose |
|---|---|---|
| Student app | Host and Piggybacker | Outlet page, Offer a Piggyback, Cravings, consent, split, points |
| Delivery partner view | Delivery partner | Sealed bags, per-member OTP entry, no-show handling |
| Impact dashboard | Judges, Swiggy ops | Trips saved, ₹ saved, fill rate, points issued |

### 14.2 Must-have screens (never cut)

1. **Outlet page** with a live Piggyback banner and countdown (seed 1 or 2 open Piggybacks), using MCP for search and menu if available.
2. **Host toggle** at checkout: window, group size, drop point.
3. **Request, accept and reject** flow across two tabs or a "switch user" button.
4. **Minimum-cart progress bar** ("₹80 away from free delivery") that fills as the Piggybacker adds items.
5. **Locked-group screen** with each member's own bag preview and split. Delivery share goes from ₹45 to ₹15 through sharing, then to ₹0 after applying points.
6. **Confirm and place order** through MCP cart and order tools if available (otherwise simulated, and stated).
7. **Tracking screen** with ETA and "be at Gate 2."
8. **Delivery partner view** with bags labelled by code and an OTP box. Each bag turns green on its own OTP. **Demo moment: entering member B's OTP on member A's bag is rejected.** One member is a no-show while the others complete normally.
9. **Points:** balance in the header, toasts after actions, profile (tier, streak, stamps, reliability), redeem screen.

### 14.3 Should-have

- **Hot Guarantee indicator** on cards ("18 min, stays hot") and one blocked example (a 35-minute group split or blocked).
- **Cutoff timer** with a blocked late join.
- **Leaderboard** (seeded) and the **impact screen**.
- **Claude-powered match explanation** on the Feed card.

### 14.4 Nice-to-have (cut first)

Cravings and Piggyback Feed (wishlist flow), craving-timing nudges, Taste Passport stamps, group assistant.

### 14.5 Cutting order if time runs short

Cravings/Feed first, leaderboard second, craving-timing nudges third. **Never cut** the outlet-page Piggyback, the consent flow, the split, or the per-member OTP, because they carry the prototype score and the safety story.

### 14.6 The end-to-end story to show

1. Student A opens Haldiram's outlet page (MCP search and menu), builds a cart and offers a Piggyback (10-minute window, max 4, Gate 2).
2. Student B sees "2 people from your campus are ordering here, closing in 8 min." B taps Piggyback and watches the progress bar move toward free delivery.
3. A sees B's first name, hostel and badge, and accepts. A third request is rejected.
4. The Freshness Estimator shows "18 min, stays hot." An oversized group is split with the 35-minute warning.
5. The group locks, each member sees their own share, B applies points (₹45 → ₹15 → ₹0), and everyone confirms.
6. The order is placed. Tracking shows "be at Gate 2."
7. In the delivery partner view, bags carry codes like `PB-4821-A` and `PB-4821-B`. B's OTP on A's bag is **rejected**, then entered correctly on the right bag, which turns green. One member is a no-show and the others are unaffected.
8. Points are credited only after each OTP. The impact screen shows ₹ saved and trips saved.

---

## 15. Presentation (PPT) plan

**Limit: up to 5 slides.** The business case carries 70% of the score. Evaluation criteria: strength of insight, quality of solution, business impact, feasibility and scalability.

### Slide 1: Campus insight

- **Headline:** the problem in one line, for example "Students skip orders or overpay because delivery fees and minimum orders are built for one person."
- **Evidence:** the key survey number, one observation photo from the gate, and one student quote.
- **Three-way problem:** affordability, gate and fulfilment, group coordination.
- **Method line:** "N responses, M interviews, K hours of gate observation."
- **Why Swiggy:** one sentence on incremental orders and cost per trip.

### Slide 2: Proposed solution

- **Hero visual:** the outlet-page Piggyback banner screenshot.
- **Flow diagram:** Offer a Piggyback (or Cravings) → Piggyback → Consent → One trip → Own bag and OTP → Piggy Points → matched faster.
- **Module tags** for the brief areas: ordering, delivery, affordability, community, AI.
- **Trust promises:** consent, own payment, own bag and OTP, Hot Guarantee.
- **Travel-class legend:** hot, holds-well, Instamart.
- **AI moment:** match explanation and craving timing, with an honest rules-versus-model note.

### Slide 3: User journey and experience

- Host and Piggybacker personas side by side.
- The consent state diagram.
- The sealed-bag handoff, with the wrong-OTP rejection called out.
- How each stakeholder benefits: students, restaurant partners (larger orders, one sticker per member), delivery partners (one trip, less gate waiting), Swiggy ops (dashboard).

### Slide 4: Business impact

- **Levers table:** frequency, basket size, **incremental orders**, cost per delivery, serviceability, retention, referrals.
- **Unit economics:** 4 students = 1 trip, with the low, mid and high sensitivity table, every assumption labelled.
- **Points funding logic:** payout capped at a fraction of the trips saved.
- **Impact on the ecosystem:** restaurants (bigger baskets), delivery partners (less idle time), Swiggy (retention and new campuses).

### Slide 5: Execution plan

- **Pilot:** one campus, 2 to 3 hostels, 4 weeks, Instamart and same-outlet first.
- **A/B test** on Piggy Points.
- **Phases:** pilot → multi-outlet clusters and fest orders → Piggyback Dine and more campuses.
- **Cost estimate, dependencies, risks and mitigations** (cold food first, then wrong bag, no-shows, low fill rate, points abuse).
- **Success metrics:** fill rate, time-to-fill, Hot Guarantee compliance, cost per order, repeat rate, wrong-bag incidents (target zero).

### Deck style tips

- One idea and one visual per slide; use screenshots from the prototype.
- Show the research number on slide 1 and refer back to it on slides 2 and 3.
- Keep assumptions visible and labelled.

---

## 16. Demo video script (2 to 3 minutes)

| Time | Segment |
|---|---|
| 0:00 to 0:15 | **Problem:** gate wait, high delivery fee, minimum order value, with the survey number on screen |
| 0:15 to 0:40 | Student A opens an outlet page and offers a Piggyback |
| 0:40 to 1:05 | Student B sees the banner, taps Piggyback, watches the minimum-cart bar fill |
| 1:05 to 1:25 | A accepts B and rejects a third request; the group locks and shows each member's split |
| 1:25 to 1:45 | Points applied (₹45 → ₹15 → ₹0); everyone confirms; the order is placed (via Swiggy MCP) |
| 1:45 to 2:20 | Tracking, "be at Gate 2," the delivery partner view, the **wrong-OTP rejection**, the no-show |
| 2:20 to 2:40 | Hot Guarantee example, leaderboard, impact screen |
| 2:40 to 3:00 | Closing line: *"Split the fee, not the food. One trip, your own bag, your own OTP."* |

State on screen or in voice-over which parts use real MCP calls and which are simulated.

---

## 17. Three-day build schedule

(Today is 19 Dec 2026; deadline 22 Dec.)

| Day | Focus |
|---|---|
| **19 Dec** | Lock the idea and the name; send the survey; do the gate observation; read the MCP documentation and list which tools are real; set up the repo, DB schema, seed data, auth stub and the MCP adapter with mocks |
| **20 to 21 Dec** | Piggyback Service with the state machine and timers; outlet-page banner, host toggle, request and accept flow, split calculator; delivery partner view with per-member OTP; points and leaderboard; Match Engine, Freshness Estimator and the Claude explanation call; test-record a video |
| **22 Dec** | Put survey numbers into the deck; finish the 5 slides; record the final 2 to 3 minute video; submit through the form **well before the deadline** |

---

## 18. Risks and mitigations

| Risk | Mitigation |
|---|---|
| **Food arrives cold** | Same-outlet rule for hot food, Hot Guarantee, travel classes, split or solo option |
| **Wrong bag or safety concern** | Sealed per-member bags, per-member OTP, no peer handling, optional ID-photo check, handoff photo |
| **No-shows at the gate** | Collection window, "not collected" status, reliability and points penalty |
| **Low fill rate (cold start)** | Outlet-page entry at moment of intent, craving-timing nudges, hostel-level pools, seeded demand in the pilot |
| **Points abuse** | OTP-confirmed credit, caps, repeat-pair reduction, referral only after first completed order |
| **MCP does not allow multi-account ordering** | One host account places the combined cart; per-member payment simulated and stated openly |
| **Realtime complexity** | Poll every 2 seconds instead of WebSockets |
| **Scope creep** | The outlet-page Piggyback, consent flow and per-member OTP are the product; everything else is a bonus |
| **Name conflict** | Search app stores, Instagram and Google before the title slide; add "by Swiggy" framing or alter the spelling |

---

## 19. Decisions log

| Decision | Detail |
|---|---|
| Core concept | Campus-only shared orders with consent, same outlet, sealed bags and per-member OTP |
| **Dropped** | Student "Relayer" carrying orders inside the campus (unsafe) |
| Entry points | Outlet-page "Offer a Piggyback" plus wishlist "Cravings and Piggyback Mode" |
| Consent | Order placed only after every member has accepted and confirmed their own share |
| Food quality | Same-outlet for hot food, freshness budget, travel classes |
| Rewards | Piggy Points, funded by trip savings, credited only after own OTP |
| Pilot start | Instamart and same-restaurant groups first |
| Name | **Piggyback** (replaces the working title "CampusClub" after Gen Z naming options were reviewed) |
| Taglines | "Split the fee, not the food" (lead); "Same ride. Separate bags."; "Piggyback an order. Pocket the savings." |
| Prototype fallback | MCP adapter with mock fallback; real versus simulated stated in the video |

### Vocabulary

| Concept | Term |
|---|---|
| Product | **Piggyback** |
| Host toggle on outlet page | **Offer a Piggyback** |
| Join button | **Piggyback** |
| Wishlist | **Cravings** |
| Pool of matches | **Piggyback Feed** |
| Rewards | **Piggy Points** |
| Freshness budget | **Hot Guarantee** |
| Safety promise | **Your Bag, Your OTP** |
| Phase 2 dining | **Piggyback Dine** |

---

## 20. Other ideas considered

| Idea | Core | Outcome |
|---|---|---|
| CampusRelay (peer last-mile) | A student carries orders from the gate to the hostel | **Dropped for safety** |
| Mess Credits | Unused mess meals become Swiggy credit | Needs university buy-in; not chosen |
| Tonight's Surplus | Last-hour campus-timed deals | Surplus marketplaces already exist in some form |
| Hunger Radar | AI predicts cravings and timing | Folded in as craving-timing nudges |
| Flatmate Fridge / Hostel Pantry | Shared floor wishlist with auto-reorder | Overlaps with shared Instamart orders |
| Dining Squad | Group dine-out planning and bill split | Folded in as phase 2 Piggyback Dine |
| Club Orders | Bulk food for societies and fests | Phase 2 extension |
| Taste Passport | Stamps for trying new restaurants | Folded into Piggy Points |
| Sehat Scan | AI healthy-budget swaps | Off-core for this idea |

**Names considered:** Saajha, Pangat, Jugaad, Dabba Gang (Indian-flavoured); Hop In, +1, Dibs, Halfsies, Piggyback, No Cap (Gen Z). **Chosen: Piggyback.**

---

## 21. Open items and caveats

1. **Swiggy MCP capabilities are unverified.** Read the hackathon documentation first and list exactly which tools are available (search, menu, cart, order, tracking, OTP?). Build the adapter around that.
2. **Unit economics are assumptions.** No Swiggy cost data was used. Label every number as an assumption or a survey result.
3. **Originality is unconfirmed.** Check Swiggy's current app and competitors for similar features before claiming the idea is unexplored.
4. **Name availability is unchecked.** "Piggyback" is a common word; search before finalising.
5. **Survey numbers do not exist yet.** The deck's strongest evidence must come from your own campus.
6. **Legal and operational points** (data privacy of student identity, delivery partner liability at campus gates, restaurant packaging changes) should be listed as dependencies in the execution slide, not solved in the prototype.

---

## 22. Glossary

| Term | Meaning |
|---|---|
| **Piggyback** | The product, and the act of joining someone's order |
| **Offer a Piggyback** | The host toggle on an outlet page or checkout |
| **Host** | The student who offers a Piggyback |
| **Piggybacker** | A student who requests to join |
| **Delivery partner** | The Swiggy rider who delivers the order |
| **Cravings** | The wishlist of items a student wants later |
| **Piggyback Mode** | A toggle on a craving that opens it to matching |
| **Piggyback Feed** | Ranked matching groups shown to a student |
| **Piggy Points** | Rewards earned for behaviours that make Piggybacking work |
| **Hot Guarantee** | The freshness budget and same-outlet rule for hot food |
| **Travel class** | Hot-and-fresh, holds-well, or Instamart, deciding the sharing rule |
| **Sealed bag and OTP** | Each member's own bag and own OTP at handoff |
| **Gate point** | The fixed campus location where the delivery partner hands over bags |
| **Consent gate** | The state machine that prevents an order until everyone has accepted and confirmed |
| **MCP adapter** | The single backend module that calls Swiggy MCP, with a mock fallback |
