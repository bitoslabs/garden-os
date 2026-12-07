# GardenOS — Full-System Audit, Global Benchmark & Recommended Feature Specification

> **Purpose:** Comprehensive gap analysis and world-class feature specification for **GardenOS** covering **Garden & Farm Management**, **End-to-End Field & Post-Harvest Tracking**, and **Farmer Sales & Commerce** across all progressive scale tiers (`Personal → Smallholder → Commercial → Enterprise`).
> **Architecture Alignment:** All domain models, invariants, unit math, and Nostr NIP-33 (`32000–32099`) codecs MUST live in `rust-core/` (Single Source of Truth), respect `docs/rust-contract.md` and `docs/ai/`, and stay local-first with zero mandatory cloud lock-in.

---

## 1. Current System Audit & Gap Analysis

Based on a full audit of `docs/native-feature-checklist.md`, `rust-core/crates/garden-contract`, `garden-domain`, `garden-sim`, and `apps/web/src/routes/`:

### What GardenOS Already Does Well (Strong Foundation)
- **Single Source of Truth (`rust-core/`):** Pure Rust domain reducer, typed `GardenCommand` CQRS, regional area units (`m²`, `ha`, `rai`, `acre`), progressive `ScaleTier` + `FeatureFlags`, SQLite WAL + coalescing outbox, and BIP-340 / NIP-44 v2 cryptography.
- **Best-in-Class Agronomy Simulator (`garden-sim`):** Deterministic GDD + water + soil + day-by-day interventions, Monte Carlo P10/P50/P90 risk bands, and 7-archetype multilingual plant detection (`en`, `lo`, `th`).
- **Core Operations:** Plots, Crop Varieties, Plantings (9 growth stages + stage history), Activities (with atomic inventory deduction), Harvests (Grade A/B/C), Orchards + per-tree tracking, Tasks (weekly schedule + Kanban), Inventory, Farm Assets + Maintenance, Livestock (profiles, health, production, movements → auto-finance), and Finance records.
- **Privacy-First AI Standard (`docs/ai/`):** Dual-mode `bdgo` (`zeroRetention: true`) + BYOK custom providers, local tool execution, and human-in-the-loop `propose_*` commands.

### Critical Gaps Found in the Current System

| Domain Area | Current State in Repo | Key Missing Capabilities |
| :--- | :--- | :--- |
| **Marketplace & Farmer Sales** | `apps/web/src/routes/marketplace/+page.svelte` is an empty placeholder; `kinds.rs` reserves `32080–32082` (`MARKET_LISTING`, `MARKET_ORDER`, `PRICE_QUOTE`) but **zero Rust structs or commands exist** in `entities.rs` / `commands.rs`. | Unified harvest-to-sale stock, Farmstand/Market POS, QR/Lightning/Cash payments, CSA subscriptions, Wholesale B2B portal, tiered price lists, buyer CRM, invoicing, delivery routes, catch-weight pricing. |
| **Post-Harvest, Packhouse & Traceability** | `Harvest` records quantity & Grade A/B/C only. No lot codes, packhouse logs, cold chain, or consumer QR passports. | Auto-generated **Harvest Lot / Traceability Lot Codes (TLC)**, wash/pack logs, shrinkage/cull tracking, cold-room temperature monitoring, FSMA 204 / GLOBALG.A.P. / ASEAN GAP 24-hour trace-back export, public QR Farm-to-Fork passport. |
| **Pests, Disease & Chemical Safety (PHI / REI)** | `apps/web/src/routes/pests/+page.svelte` only filters `activities` where `type === 'pest_treatment'`. `PEST_SIGHTING (32070)` and `TREATMENT_RECORD (32071)` are reserved in `kinds.rs` but missing from `entities.rs`. | Structured scouting logs (photo, GPS, severity, pest species), **hard PHI (Pre-Harvest Interval) & REI (Restricted-Entry Interval) enforcement** in `garden-domain` to block unsafe harvests, spray tank-mix calculator, IPM thresholds. |
| **Irrigation, Weather & Soil Health** | `apps/web/src/routes/irrigation/+page.svelte` has hardcoded placeholder weather (`Sunny`, `28°`, `10%`) and only lists watering activities. `32020–32023` are reserved but unmodeled. | Live hyper-local weather API + frost/monsoon/heatwave alerts, ET₀-based irrigation schedules, water volume/meter tracking, soil lab tests (pH, N-P-K, organic matter, EC), fertigation recipes. |
| **Crop Planning & Visual Mapping** | Basic plot list & single `CropRotationRisk` warning. | Visual 2D bed/row designer, **succession planting generator**, companion & antagonistic planting matrix, multi-year rotation planner, nursery/seedling tray tracker, seed germination-rate & packet auto-reservation, GIS/GeoJSON field polygons. |
| **Controlled-Environment (CEA) & IoT** | `SENSOR_READING (32023)` reserved; `iot_telemetry` flag exists in `ScaleCapabilities` but no entities or ingestion exist. | Greenhouse climate (Temp, RH, VPD, CO₂, PAR light), Hydroponics/Aquaponics (EC, pH, DO, water temp, NH₃/NO₃), MQTT/LoRaWAN gateway in `garden-cli`, threshold alerts & actuator hooks. |
| **Livestock & Aquaculture Depth** | Profiles, health, production, and movements exist. | **Veterinary drug withdrawal period** enforcement (blocks milk/egg/meat sale), Feed Ration & **FCR (Feed Conversion Ratio)**, breeding/gestation/calving calendar, weight-gain curves, rotational grazing/paddock moves, fish pond water-quality & biomass tracking. |
| **Labor, Crew & Multi-Worker RBAC** | `WORKER_PROFILE (32053)` and `LABOR_LOG (32052)` reserved in `kinds.rs` but missing from `entities.rs`. | Crew directory, clock-in/clock-out & piece-rate harvest logging, labor cost allocation to plots/crops, RBAC roles (Owner, Agronomist, Field Crew, Packhouse, Sales, Auditor). |
| **Finance, Unit Economics & Co-ops** | Basic Income/Expense ledger (`FinanceRecord`). | True **Cost-of-Production (COGS) & Gross Margin per crop / plot / kg / rai / ha**, AR/AP invoice aging, multi-currency FX snapshots (`LAK/THB/USD`), asset depreciation engine, **Cooperative & Outgrower Settlement Hub**. |
| **Compliance, Certifications & Sync** | `CERTIFICATION (32095)` & `COMPLIANCE_LOG (32096)` reserved but unmodeled; Nostr Relay Pool (`garden-nostr` + `garden-sync`) is `⬜ Planned`. | Live WebSocket Nostr relay sync + LAN/offline peer sync, Organic / ASEAN GAP / GLOBALG.A.P. audit checklists, water & carbon/regenerative MRV tracking. |

---

## 2. Global Benchmark Synthesis

To make GardenOS competitive with the best agricultural platforms worldwide while keeping its unique **local-first + Nostr + Rust-core + multilingual (`en`/`lo`/`th`)** edge, this specification synthesizes proven capabilities from global leaders:

| Category | Global Benchmarks Studied | Key Patterns Adopted for GardenOS |
| :--- | :--- | :--- |
| **Market Garden & Crop Planning** | **Tend**, **Seedtime**, **GrowVeg** | Succession planting intervals, visual 2D bed mapping, companion/antagonistic matrix, frost/monsoon-anchored calendars, seed inventory auto-deduction against crop plans. |
| **Open-Source & Agroecology** | **farmOS**, **LiteFarm** | Immutable log-based audit trails, GIS/GeoJSON field polygons, data sovereignty, cost-of-production per crop, ecological/soil-carbon sustainability metrics. |
| **Commercial & Enterprise FMS** | **AGRIVI**, **Cropin**, **FarmERP** | Pest/disease risk alerts, chemical PHI/REI compliance, IoT/satellite NDVI integration, outgrower/cooperative aggregation, enterprise BI & yield-vs-plan analytics. |
| **Farmer Direct Sales & Food Hubs** | **Barn2Door**, **Local Line**, **Open Food Network**, **GrownBy** | Unified multi-channel inventory (D2C + CSA + Wholesale + POS), catch-weight/sell-by-weight reconciliation, CSA box builders & vacation holds, pick-and-pack lists, delivery route sequencing, food-hub multi-farm aggregation. |
| **Food Safety & Traceability** | **FSMA Section 204**, **GLOBALG.A.P.**, **ASEAN GAP** | Traceability Lot Codes (TLC) at harvest, Critical Tracking Events (CTEs) & Key Data Elements (KDEs), 24-hour trace-back/trace-forward export, dynamic consumer QR passports. |
| **CEA, Livestock & Aquaculture** | Precision Livestock Farming (PLF) & Smart CEA | Hydroponic EC/pH & greenhouse VPD monitoring, livestock FCR & antibiotic withdrawal countdowns, rotational grazing, aquaculture DO/ammonia tracking. |

---

## 3. Recommended Full-System Feature & Option Specification (10 Pillars)

Every feature below is designed to respect **Progressive Scale** (`Personal → Smallholder → Commercial → Enterprise`) and **Feature Module On/Off Toggles** so a balcony gardener sees a calm, simple workspace while a commercial farm or cooperative unlocks full ERP, traceability, and omnichannel sales.

---

### Pillar 1: Visual Crop Planning, Succession & Spatial Mapping
- **Visual 2D Bed & Plot Designer (`Personal+`):** Drag-and-drop raised beds, rows, pots, greenhouses, and orchard grids with plant spacing calculators (`spacing_cm` → exact plant count per bed).
- **Succession Planting Generator (`Personal+`):** Define a crop + interval (e.g., *"Plant 2 beds of Butterhead Lettuce every 14 days for 6 rounds"*) to auto-generate staggered seeding, nursery transplant, and harvest tasks.
- **Companion & Antagonistic Planting Matrix (`Personal+`):** Real-time visual badges when placing crops adjacent in a bed or plot (beneficial companions vs. allelopathic/pest-attracting conflicts).
- **Multi-Season Crop Rotation Planner (`Smallholder+`):** 3-to-5-year botanical family history per plot (Solanaceae, Brassicaceae, Fabaceae, Cucurbitaceae, Poaceae, Alliaceae) with cover-crop & fallow recommendations.
- **Nursery & Propagation Trays (`Smallholder+`):** Track seedling trays, germination rates (`%`), hardening-off dates, and transplant survival before crops enter field plots.
- **Seed Inventory Cross-Check (`Personal+`):** Track seed packets/grams, lot numbers, supplier, expiry date, and germination test %; warn if planned successions exceed current seed stock.
- **GIS / GeoJSON Field & Parcel Mapping (`Commercial+`):** Draw or import KML/GeoJSON field boundaries, calculate true area in `m²`/`rai`/`ha`/`acre`, pin soil/pest observations by GPS, and overlay optional satellite NDVI/moisture tiles.

---

### Pillar 2: Agronomy, Field Scouting, Irrigation & Chemical Safety (PHI / REI)
- **Structured Pest, Disease & Weed Scouting (`Personal+`):** Log sightings (`PestSighting`) with photo, GPS/plot/tree link, pest/pathogen name, affected % of block, severity, and optional AI Vision identification (`docs/ai/`).
- **Hard PHI & REI Safety Engine (`Smallholder+`, enforced in `garden-domain`):**
  - Every `Pesticide` / crop-protection item in `InventoryItem` carries `active_ingredient`, `phi_days` (Pre-Harvest Interval), and `rei_hours` (Restricted-Entry Interval).
  - Logging a `TreatmentRecord` locks the plot/planting until `now >= applied_at + rei_hours` (worker re-entry alert) and `harvest_date >= applied_at + phi_days` (**hard block** on `RecordHarvest` unless explicitly overridden with an audit reason).
  - Built-in **Spray Tank-Mix Calculator** (dosage per liter / per rai / per ha) that deducts exact input volume from inventory.
- **Live Weather & Microclimate Alerts (`Personal+`):** Connect pluggable local weather providers (Open-Meteo default free/no-key, plus local weather station) for 7-day forecasts, rainfall totals, frost/heatwave/monsoon storm alerts, and automatic hydration of `garden-sim` Digital Twin.
- **Smart Irrigation Schedules & Water Budgets (`Smallholder+`):** Define zone schedules (drip, sprinkler, flood, manual), log water volume (liters/m³), and calculate ET₀-adjusted watering recommendations.
- **Soil & Water Lab Testing (`Smallholder+`):** Store soil test records per plot (pH, EC, N-P-K, organic matter %, micronutrients, lab date) and track trends across seasons to drive fertilizer prescriptions.

---

### Pillar 3: Controlled-Environment Agriculture (CEA), Hydroponics & IoT
- **Greenhouse & Indoor Growing Logs (`Smallholder+`):** Track temperature, relative humidity, VPD (Vapor Pressure Deficit), CO₂ (ppm), and PAR/photoperiod lighting hours.
- **Hydroponic & Aquaponic Nutrient Logs (`Smallholder+`):** Track reservoir EC (mS/cm), pH, water temperature, nutrient A/B dosing, and water top-ups with safe-range alerts.
- **Edge IoT Gateway via `garden-cli` (`Commercial+`):** Ingest `SensorReading` events over MQTT, LoRaWAN (ChirpStack/TTN), Modbus, or HTTP webhooks into local SQLite + Nostr outbox.
- **Threshold Alerts & Closed-Loop Rules (`Commercial+`):** Configurable rules (e.g., *"If Greenhouse 1 Temp > 35°C for 10 min → alert crew / trigger vent webhook"*).

---

### Pillar 4: Post-Harvest, Packhouse, Cold Chain & QR Traceability
- **Automatic Harvest Lot / Traceability Lot Code (`Smallholder+`):** Every `Harvest` or `TreeHarvest` can mint a unique `HarvestLot` (e.g., `LOT-20261207-P03-TOM-01`) linked to plot, planting, seed lot, harvest crew, quality grade (A/B/C/Cull), and PHI-verified spray history.
- **Packhouse Washing, Grading & Packing (`Smallholder+`):** Transform raw field harvest weight into packed SKUs (e.g., `120 kg bulk tomatoes → 200 × 500g clamshells + 12 kg Grade B + 8 kg cull/shrinkage`), automatically calculating **post-harvest shrinkage %**.
- **Cold Chain & Storage Monitoring (`Commercial+`):** Track cold-room bin locations, FIFO/FEFO expiry dates, and continuous temperature/humidity logs with cold-chain break warnings.
- **Consumer & B2B QR Farm-to-Fork Passport (`Smallholder+`):** Generate printable thermal/PDF box & package QR labels. Scanning shows origin farm, plot/orchard, harvest date, freshness age, organic/GAP certifications, and PHI-clean verification (public Nostr event or static signed proof).
- **24-Hour Recall & Audit Export (`Enterprise`):** One-click FSMA 204 / GLOBALG.A.P. / ASEAN GAP trace-back (lot → field → inputs) and trace-forward (lot → packhouse → orders → buyers) CSV/PDF report.

---

### Pillar 5: Farmer Sales, Omnichannel Commerce, CSA & POS (Core Revenue Engine)
This is currently the largest functional gap in GardenOS and the highest-ROI module for real farmers:

1. **Unified Harvest-to-Sale Inventory Pool (`Smallholder+`):**
   - Link `HarvestLot` / `LivestockProductionLog` (eggs, milk, meat) directly to sellable `ProductSku` items.
   - Real-time stock reservation across **Farmstand POS**, **Online/Nostr Store**, **CSA Boxes**, and **Wholesale Orders** — preventing double-selling.
2. **Offline-First Farmstand & Farmers Market POS (`Smallholder+`):**
   - Fast touch-friendly mobile/tablet register that works with zero internet at rural markets.
   - **Catch-Weight / Sell-by-Weight:** Support variable-weight produce & meat (enter exact scale weight or connect Bluetooth scale; reconcile final price against deposit).
   - **Localized & Global Payment Options:** Cash (with change calculator), **LaoQR / PromptPay / Static & Dynamic Bank Transfer QR** (with slip photo attachment), Card/Tap-to-Pay bridge, **Bitcoin Lightning / Nostr Zaps**, and Store Credit / Tab.
   - Instant digital receipt (QR/SMS/WhatsApp/LINE) or Bluetooth thermal printer receipt.
3. **Direct-to-Consumer (D2C) & Nostr Marketplace (`Smallholder+`):**
   - Publish `MarketListing (32080)` to local Nostr relays or shareable web catalog link (`apps/web/src/routes/u/...`).
   - Support **Harvest Pre-Orders** (sell projected Grade A yield from `garden-sim` before harvest day to reduce waste).
   - Configurable pickup locations (farm gate, weekend market) and local delivery zones/days.
4. **CSA (Community Supported Agriculture) & Subscriptions (`Smallholder+`):**
   - Weekly / bi-weekly / monthly produce, egg, or meat share plans.
   - Member box customization / item swaps, vacation holds/skips, and harvest-to-box allocation planner.
5. **Wholesale, Restaurant & Buyer CRM (`Commercial+`):**
   - **Customer Directory (`Customer`):** Retail, Restaurant, Supermarket, Wholesaler, Exporter, Cooperative.
   - **Tiered Price Lists (`PriceList`):** Separate Farmgate, Retail, Wholesale, and Export prices per SKU + volume tiers & MOQ.
   - **Order-to-Cash Workflow:** Quote → Sales Order → **Aggregated Pick-and-Pack List** (grouped by crop for field harvesters, and by buyer/route for packers) → Delivery Note → Invoice (Net-7 / Net-15 / Net-30) → Payment Reconciliation.
   - **Delivery Route Sequencing:** Group orders by zone/drop-off window and export stops to Google Maps / Apple Maps / OSM.
6. **Market Price Intelligence (`Smallholder+`):**
   - Log & share regional wholesale/farmgate `PriceQuote (32082)` feeds (e.g., Vientiane, Bangkok, local district markets).
   - Compare your farm's realized sale price vs. market average and flag distress-sale periods (suggesting cold storage, drying, or value-added processing).

---

### Pillar 6: Precision Livestock, Dairy & Aquaculture
- **Veterinary Withdrawal Period Guard (`Smallholder+`, enforced in `garden-domain`):** Logging an antibiotic or chemical treatment sets `withdrawal_until` on the animal/flock; the system blocks milk/egg/meat sales or slaughter lots until the period clears.
- **Feed Rations & FCR Calculator (`Smallholder+`):** Track daily feed consumption from `InventoryItem` + periodic animal weights → automatic **Feed Conversion Ratio (FCR)** and feed cost per kg of gain/milk/dozen eggs.
- **Breeding, Lineage & Gestation Calendar (`Smallholder+`):** Record mating/AI dates, auto-calculate expected birthing/hatching dates, track sire/dam lineage, and alert for dry-off or vaccination schedules.
- **Rotational Grazing & Paddock Moves (`Commercial+`):** Assign herds to `Plot` paddocks, track stocking density, grazing days, and pasture rest/recovery days.
- **Aquaculture Pond Module (`Smallholder+`):** Extend `LivestockSpecies::Fish` with pond water-quality logs (Dissolved Oxygen, pH, Temperature, Ammonia, Nitrite), stocking density, mortality %, and biomass sampling.

---

### Pillar 7: Labor, Crew Management & Multi-Worker RBAC
- **Crew Profiles & Roles (`Commercial+`):** `WorkerProfile (32053)` with role-based permissions:
  - `Owner` (full access + finance + keys)
  - `Agronomist` (plans, simulator, scouting, treatments, PHI)
  - `FieldCrew` (assigned tasks, watering, harvest logging — no financial ledger)
  - `Packhouse` (grading, lot labeling, packing, cold room)
  - `Sales` (POS, orders, customers, invoices)
  - `Auditor` (read-only compliance & traceability exports)
- **Time-Clock & Piece-Rate Harvest Logging (`Commercial+`):** Log hours worked (`LaborLog 32052`) or piece-rate harvest units (e.g., per kg/crate picked) linked to `plot_id` / `crop_id`, automatically feeding labor costs into Crop P&L and payroll summaries.

---

### Pillar 8: Farm Finance, True Unit Economics & Cooperative Hub
- **Crop & Plot Unit Economics (`Smallholder+`):** Automatic P&L per crop, planting, orchard, and livestock group:
  - Revenue (from linked `SaleOrder` / POS / `LivestockMovement`)
  - Direct COGS (seeds, fertilizer, pesticides, feed, packaging deducted via activities & packhouse)
  - Labor & Machinery allocation
  - Output KPIs: **Cost per kg**, **Break-even price**, **Gross Margin %**, **Profit per m² / rai / ha**.
- **Accounts Receivable (AR) & Payable (AP) (`Commercial+`):** Track unpaid wholesale invoices, overdue reminders, supplier bills, and cash-flow forecast (integrating `garden-sim` projected harvest revenue).
- **Multi-Currency & FX Snapshots (`Smallholder+`):** Native support for `LAK`, `THB`, `USD`, `EUR`, and `BTC/sats` with transaction-date FX rate snapshots so cross-border farms (e.g., Laos–Thailand export) get accurate consolidated reports.
- **Asset Depreciation & Fuel/Hours Tracking (`Commercial+`):** Straight-line and declining-balance depreciation schedules, tractor/pump operating hours, and maintenance due alerts.
- **Cooperative & Outgrower Aggregation Hub (`Enterprise`):** Manage member farmer registries, contract-farming quotas, input-loan advances (seeds/fertilizer given on credit), collection-center intake weighing & grading, and automated net payout settlements (Gross Harvest Value − Input Loan − Transport Fee).

---

### Pillar 9: Compliance, Certifications & Sustainability / Carbon MRV
- **Certification Vault & Renewal Tracker (`Commercial+`):** Store `Certification (32095)` records (ASEAN GAP, GLOBALG.A.P., Organic, PGS, FairTrade) with GGN/certificate IDs, scope (plots/crops), validity dates, and renewal reminders.
- **Guided Audit Checklists (`Enterprise`):** Built-in self-assessment checklists mapped to GAP/Organic clauses with photo evidence attachments (`ComplianceLog 32096`).
- **Sustainability & Carbon MRV (`Commercial+`):** Track synthetic vs. organic N-P-K ratio, water-use efficiency (`liters / kg produced`), fuel emissions, cover-cropping/no-till practices, and soil organic carbon trends for eco-premium marketing or carbon credits.

---

### Pillar 10: AI Copilot, Offline-First Sync & Multi-Platform UX Options
- **Field-Ready AI Workflows (built on `docs/ai/`):**
  - **Voice-to-Log (Lao / Thai / English):** Speak *"Harvested 45 kg Grade A tomatoes from Plot 2"* in the field → STT + `propose_record_harvest` confirmation card.
  - **Vision Diagnostics & Grading:** Snap a leaf photo for pest/nutrient deficiency triage, or a receipt/invoice photo for OCR expense entry (`propose_finance_record`).
  - **Demand-to-Planting Advisor:** Ask *"I need 100 kg of chili every week for my restaurant buyers"* → uses `garden-sim` to propose a staggered succession planting plan.
- **Live Nostr Relay Pool + Rural Offline Sync (`All Tiers`):**
  - Complete `garden-nostr` + `garden-sync` WebSocket relay pool (`publish` / `pull` / `EOSE`).
  - Optional **LAN / Local Wi-Fi Peer Sync** for farm teams working on a single compound without reliable cellular internet.
- **User-Configurable System Options (`Settings`):**
  - **Scale Tier Preset:** `Personal` | `Smallholder` | `Commercial` | `Enterprise` (with per-module overrides).
  - **Unit System & Regional Presets:** Metric (`m²`/`ha`), Thai/Lao (`rai`/`ngan`/`wah`), Imperial (`acre`/`lb`), primary currency + secondary export currency.
  - **Sales & Payment Options:** Tax/VAT rate, default invoice terms (`Net-0/7/15/30`), QR payment payload config (LaoQR/PromptPay/Lightning), thermal receipt header, auto-generate lot codes on harvest (`ON/OFF`).
  - **Safety & Compliance Options:** Strict PHI/REI harvest blocking (`Warn` vs `Hard Block`), Livestock withdrawal blocking (`Warn` vs `Hard Block`), default traceability standard (`None` / `ASEAN GAP` / `GLOBALG.A.P.` / `FSMA 204`).

---

## 4. Recommended `rust-core/` Contract Extensions

To keep `rust-core/` as the Single Source of Truth, all new capabilities should be modeled cleanly in `garden-contract` and enforced in `garden-domain` before building UI screens.

### 4.1 Proposed New Entities (`garden-contract/src/entities.rs`)

| Entity | Nostr Kind (`32000–32099`) | Key Fields |
| :--- | :---: | :--- |
| `CropRotationPlan` | `32014` | `id`, `plot_id`, `season_year`, `planned_crop_id`, `family`, `cover_crop`, `status` |
| `IrrigationSchedule` | `32020` | `id`, `plot_id`, `method`, `frequency_days`, `volume_liters`, `active`, `next_run_at` |
| `SoilTest` | `32022` (or `32024`) | `id`, `plot_id`, `tested_at`, `ph`, `ec_ms`, `n_ppm`, `p_ppm`, `k_ppm`, `organic_matter_pct`, `lab_name` |
| `SensorReading` | `32023` | `id`, `device_id`, `plot_id`, `metric` (`temp_c`/`rh_pct`/`soil_moisture`/`ec`/`ph`/`do_mg_l`/`vpd`), `value`, `recorded_at` |
| `HarvestLot` | `32033` | `id`, `lot_code`, `harvest_id`, `crop_id`, `plot_id`, `initial_qty`, `remaining_qty`, `packed_qty`, `shrinkage_qty`, `unit`, `quality`, `harvested_at`, `expires_at`, `phi_verified`, `storage_location` |
| `ColdChainLog` | `32034` | `id`, `storage_location`, `lot_id`, `temp_c`, `humidity_pct`, `recorded_at`, `alert_triggered` |
| `WorkerProfile` | `32053` | `id`, `name`, `pubkey`, `role` (`owner`/`agronomist`/`field_crew`/`packhouse`/`sales`/`auditor`), `hourly_rate`, `currency`, `active` |
| `LaborLog` | `32052` | `id`, `worker_id`, `task_id`, `plot_id`, `crop_id`, `date`, `hours`, `piece_qty`, `total_cost`, `currency` |
| `PestSighting` | `32070` | `id`, `plot_id`, `planting_id`, `pest_name`, `category` (`insect`/`fungal`/`bacterial`/`viral`/`weed`), `severity`, `affected_pct`, `observed_at`, `photo_ref` |
| `TreatmentRecord` | `32071` | `id`, `plot_id`, `planting_id`, `sighting_id`, `input_id`, `dosage`, `unit`, `applied_at`, `phi_days`, `rei_hours`, `safe_harvest_at`, `safe_reentry_at`, `applicator` |
| `Customer` | `32083` | `id`, `name`, `customer_type` (`retail`/`restaurant`/`wholesale`/`csa`/`exporter`), `phone`, `address`, `delivery_zone`, `price_tier`, `payment_terms_days`, `credit_limit` |
| `ProductSku` | `32080` (`MARKET_LISTING`) | `id`, `name`, `crop_id`, `livestock_product`, `unit`, `sell_by_weight`, `retail_price`, `wholesale_price`, `currency`, `available_stock`, `linked_lot_ids`, `published` |
| `SaleOrder` | `32081` (`MARKET_ORDER`) | `id`, `order_number`, `channel` (`pos`/`d2c`/`csa`/`wholesale`), `customer_id`, `items` (with `sku_id`, `lot_id`, `qty`, `actual_weight`, `unit_price`), `subtotal`, `discount`, `tax`, `total`, `currency`, `payment_method`, `payment_status`, `fulfillment_status`, `delivery_date`, `finance_id` |
| `CsaSubscription` | `32084` | `id`, `customer_id`, `plan_name`, `frequency`, `price_per_box`, `currency`, `next_delivery_at`, `status` (`active`/`paused`/`cancelled`), `skip_dates` |
| `PriceQuote` | `32082` | `id`, `crop_id`, `market_name`, `grade`, `price_per_unit`, `unit`, `currency`, `observed_at`, `source` |
| `Certification` | `32095` | `id`, `standard` (`asean_gap`/`globalgap`/`organic`/`pgs`/`fairtrade`), `certificate_no`, `issuer`, `valid_from`, `valid_until`, `plot_ids`, `status` |
| `ComplianceLog` | `32096` | `id`, `certification_id`, `clause`, `status` (`pass`/`fail`/`action_required`), `checked_at`, `notes`, `evidence_ref` |

### 4.2 Proposed New Atomic `GardenCommand` Invariants (`garden-domain`)
1. `LogTreatment(TreatmentRecord)` → Atomically deducts `InventoryItem` stock + computes `safe_harvest_at` / `safe_reentry_at` + emits `DomainWarning::PhiLockActive`.
2. `RecordHarvest { harvest, close_planting, create_lot, override_phi_reason }` → Checks active `TreatmentRecord` PHI locks for that `plot_id`/`planting_id`; rejects with `DomainError::PhiViolation` unless overridden; optionally auto-mints a `HarvestLot`.
3. `PackHarvestLot { lot_id, sku_id, packed_qty, shrinkage_qty }` → Deducts from `HarvestLot.remaining_qty`, records shrinkage, and increments `ProductSku.available_stock`.
4. `CreateSaleOrder { order, generate_finance }` → Validates `ProductSku.available_stock` & livestock withdrawal safety; atomically deducts SKU & `HarvestLot` stock; generates linked `FinanceRecord` (Income) when paid.
5. `LogLivestockHealth(LivestockHealthLog)` → If `withdrawal_days > 0`, sets `withdrawal_until` on `LivestockProfile` and emits `DomainWarning::WithdrawalPeriodActive`.

### 4.3 Extended `FeatureFlags` Options (`garden-contract/src/units.rs`)
Add opt-in toggles so the sidebar and settings stay clean per tier:
- `sales_pos: bool` (Farmstand POS, D2C, Wholesale Orders, Customers)
- `csa_subscriptions: bool` (CSA box plans & member holds)
- `packhouse_traceability: bool` (Harvest Lots, Shrinkage, Cold Chain, QR Passports)
- `crew_labor: bool` (Workers, Time-Clock, RBAC, Piece-Rate Payroll)
- `iot_cea: bool` (Sensors, Greenhouse VPD, Hydroponics EC/pH)
- `compliance_gap: bool` (PHI/REI enforcement, GAP/Organic Certifications, Audit Exports)
- `coop_outgrower: bool` (Enterprise Cooperative / Outgrower Aggregation & Settlements)

---

## 5. Phased Implementation Roadmap

### Phase 1 — Core Tracking, Safety & Sync Foundation (Highest Impact for Daily Farming)
1. **Live Nostr Relay Pool (`garden-nostr` + `garden-sync`):** WebSocket `publish` / `pull` / `EOSE` so all offline-first devices sync cleanly.
2. **PHI / REI Chemical Safety & Pest Scouting:** Add `PestSighting` + `TreatmentRecord` to `garden-contract` & `garden-domain`; upgrade `/pests` UI.
3. **Live Weather & Irrigation Schedules:** Replace placeholder weather in `/irrigation` with Open-Meteo + `IrrigationSchedule` + `SoilTest` logs.
4. **Harvest Lots & QR Traceability MVP:** Auto-mint `HarvestLot` on harvest with printable QR passport and basic shrinkage tracking.

### Phase 2 — Farmer Sales, POS & Revenue Engine (Highest ROI for Smallholders & Commercial Farms)
5. **Sales & Commerce Core (`rust-core`):** Add `Customer`, `ProductSku`, `SaleOrder`, `PriceQuote` entities and atomic stock-to-finance commands.
6. **Offline-First Farmstand POS:** Fast checkout with Cash + **LaoQR / PromptPay / Lightning** + catch-weight pricing + receipt export.
7. **Wholesale Orders, Pick-and-Pack Lists & Invoicing:** Tiered price lists (Farmgate/Retail/Wholesale), aggregated harvest/pack lists, and AR invoice tracking.
8. **True Crop Unit Economics:** Upgrade `/reports` and `/finance` with per-crop/per-plot COGS, gross margin, and profit per `m²`/`rai`/`ha`.

### Phase 3 — Planning Depth, CSA, Livestock PLF & Native Parity
9. **Visual 2D Bed Designer & Succession Generator:** Interactive bed layout, companion planting warnings, seed stock check, and staggered task generation.
10. **CSA Subscription Manager & Nostr Marketplace:** Recurring share boxes, customer swaps/holds, and NIP-33 `32080` storefront listings.
11. **Livestock & Aquaculture Upgrades:** Drug withdrawal enforcement, Feed/FCR calculator, breeding calendar, and fish pond water-quality logs.
12. **Native App Parity (`apps/macos`, `apps/ios`, `apps/android`, `apps/desktop-ui`):** Shared `GardenCoreClient` + QR/NFC field scanner + OS Keychain.

### Phase 4 — Precision Ag, Compliance & Enterprise Scale
13. **Crew & Multi-Worker RBAC:** `WorkerProfile`, `LaborLog`, piece-rate harvest tracking, and role-scoped views.
14. **IoT & CEA Telemetry:** `garden-cli` MQTT/LoRaWAN gateway, greenhouse VPD & hydroponic EC/pH dashboards, and cold-chain alerts.
15. **GAP / Organic / FSMA 204 Compliance & Co-op Hub:** Audit checklists, 24-hour trace-back/trace-forward exports, carbon/water MRV, and cooperative outgrower settlement engine.
16. **AI Field Copilot (`docs/ai/`):** Multilingual Lao/Thai/English voice-to-log, vision pest triage, and demand-to-planting assistant.
