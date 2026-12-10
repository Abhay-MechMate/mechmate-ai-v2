# MechMate v2 — Backlog (parked ideas)

Ideas live here until their phase comes up in the roadmap (`ROADMAP.md`).
Nothing here is scheduled — that's the point. When a phase opens, we pull from this list.

## Owner-sequenced after Phase 6 (decided Dec 10, 2026)

The owner set the product direction as a full car history tracker: diagnose, and track anything and everything to do with the car. These three are approved in this order and start only when the one before it is done and live.

1. **Parts and repair warranty tracker.** Record what was bought or installed (part, vendor, date, mileage, warranty length) against a vehicle, and surface what is still covered, what is expiring, and what a diagnosed part would replace. Open questions for its design doc: does a warranty attach to a diagnosis, a manual entry, or both; what counts as expiring soon; whether receipts get attached.
2. **Fuel economy and mileage tracker.** Log fill-ups (odometer, gallons, price, partial vs full) and derive MPG per tank, a rolling trend, cost per mile, and a mileage-based service nudge. Also becomes the odometer source other features read. Open questions: how existing vehicles' `mileage` column reconciles with logged fill-ups, and whether a partial fill-up is allowed.
3. **Proactive AI outreach.** The app starts the conversation: a maintenance nudge, a follow-up on an unfinished diagnosis, a warranty expiring, or a fuel-economy drop worth investigating. Needs an email or push channel, a scheduling mechanism, per-user opt-in, and a cost ceiling, since it spends AI money without a person pressing a button.
- Bluetooth OBD-II dongle reading (ELM327 via browser Web Bluetooth) — roadmap Phase 5
- Real-time parts availability via store APIs / affiliate programs — roadmap Phase 4 upgrade
- Verified part numbers in the parts section (store interchange search, affiliate/part-catalog feeds, or owner-verified additions to `CAUSE_PARTS`) — Phase 4 follow-up; v1 ships named part lines only (docs/PARTS_DESIGN.md §1.2)
- Refresh the store-location dataset (`node scripts/refresh-parts-data.mjs <raw-dir>`) when chain store counts drift — data is OpenStreetMap (ODbL), attribution is shown in the parts section
- Move zip + pinned store from browser localStorage to the user profile (cross-device)
- Parts section on the assistant conversation page, not just the report — Phase 4 follow-up
- Per-user store preference (remember which store they like first) — Phase 4 follow-up
- Affiliate/referral params appended in one place (`buildStoreLinks`) once there is traffic to monetize
- Maintenance reminders and service tracking per vehicle
- Repair cost estimates per diagnosis
- Guided assistant handoff: user feedback (2026-11-03) — the report's "First checks" section is the natural entry point for the Phase 3 conversational assistant; Phase 3 design must make that section the bridge into follow-up Q&A
- Open-ended assistant chat beyond the per-round note — Phase 3 follow-up
- Persist draft answers (localStorage keyed by turn id)
- Lock `diagnostic_sessions.result` writes to RPC-only before any sharing feature
- Backport 'floor replaces steps at ≥ drive_to_shop_only' to the first-pass engine
- Fix SYSTEM_PROMPT tail ('non-mechanic') to match the DIY voice
- Pre-signup diagnosis: let visitors run one diagnosis before creating an account; attach to the account when they join (parked Nov 10, 2026 — owner liked it, deferred)
- Light-mode theme toggle (dark is the only theme for now; research says offer a choice eventually)
- (add more as they come — just ask)

## Rules
1. One roadmap phase at a time; a phase is done before the next starts.
2. New ideas get parked here, never started mid-phase.
