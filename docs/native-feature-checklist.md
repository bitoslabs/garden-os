# GardenOS — Multi-Platform Feature & Implementation Checklist

> **Single Source of Truth:** Every feature below is backed by `rust-core/` (`garden_invoke` C-ABI / JSON RPC) and shared assets in `shared-resources/` (`design-tokens.json`, `fonts/chanthavong.ttf`, `i18n/{en,lo}.json`).
> See [system-feature-roadmap-spec.md](./system-feature-roadmap-spec.md) for the full 10-pillar architecture, Rust contract spec, and Phase 1–4 roadmap.
> Use this checklist to track 100% parity as each native app is built.

Legend: `✅ Done` · `🚧 Scaffold / Partial` · `⬜ Planned`

---

## 1. Core Contract & Engine (`rust-core/`)

| Capability | Rust Crate / RPC | Status |
| :--- | :--- | :---: |
| Domain entities & Nostr NIP-33 kinds (`32000–32099`) | `garden-contract` | ✅ |
| Regional area units (`m²`, `ha`, `rai`, `acre`) | `garden-contract::AreaUnit` | ✅ |
| Progressive Scale Tiers (`Personal → Enterprise`) | `garden-ffi` → `scale_capabilities` | ✅ |
| Feature Module On/Off Flags (Garden ON, Commercial/Sales opt-in) | `garden-ffi` → `feature_preset` | ✅ |
| Atomic domain reducer (inventory deduct, livestock→finance, rotation warn) | `garden-ffi` → `dispatch` | ✅ |
| Farm-wide derived KPIs (`FarmMetrics`) | `garden-ffi` → `compute_metrics` | ✅ |
| 7-Archetype Plant Detector (EN / LO / TH: `ຜັກກາດ`, `ຖົວ`, `ໝາກແຕງ`, etc.) | `garden-ffi` → `detect_archetype` | ✅ |
| Deterministic GDD + Water + Soil + Day Interventions Simulator | `garden-ffi` → `simulate_crop` | ✅ |
| Reproducible Monte Carlo Risk Distribution (P10 / P50 / P90) | `garden-ffi` → `run_monte_carlo` | ✅ |
| Weekly / Daily Task Schedule Grouping | `garden-ffi` → `task_schedule` | ✅ |
| Offline SQLite WAL storage + Coalescing Outbox | `garden-storage` (`garden_core_open`) | ✅ |
| BIP-340 Schnorr Signing + NIP-44 v2 Self-Encryption | `garden-nostr` (`generate_identity`, `load_secret_key`) | ✅ |
| Live WebSocket Nostr Relay Pool (`publish` / `pull` / `EOSE`) | `garden-nostr` + `garden-sync` + `garden-ffi` (`sync_push`, `sync_pull`) | ✅ |
| Pest Scouting & PHI/REI Safety Guard (`32070–32071`, `PhiViolation` / `PhiLockActive`) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| Harvest Lots & Packhouse Shrinkage / QR Traceability (`32033`, `PackHarvestLot`) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| Irrigation Schedules & Soil Lab Tests (`32020`, `32024`) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| Farmer Sales, POS, Buyer CRM, Orders & Price Quotes (`32080–32083`, stock→finance) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| CSA Subscriptions & Recurring Box Plans (`32084`, `UpsertCsaSubscription`, `ToggleCsaSkipDate`) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| Livestock Drug Withdrawal Guard & Feed/FCR Calculator (`32064`, `WithdrawalViolation`, `compute_fcr`) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| Succession Planting, Companion Matrix & Crop Unit Economics (`crop_economics`) | `garden-domain` + `garden-ffi` → `crop_economics` | ✅ |
| Crew Directory, Time-Clock & Multi-Worker RBAC (`32052–32053`, `LogLabor`→finance) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| IoT & CEA Telemetry (`32023`, `SensorReading`) & Cold Chain (`32034`, `ColdChainBreak`) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |
| GAP / Organic / FSMA 204 Compliance (`32095–32096`) & 24h Traceability (`trace_harvest_lot`) | `garden-contract` + `garden-domain` + `garden-ffi` (`trace_harvest_lot`) | ✅ |
| Cooperative & Outgrower Hub (`32085–32086`, intake grading & net payout settlements) | `garden-contract` + `garden-domain` → `dispatch` | ✅ |

---

## 2. Platform App Parity Matrix

| Feature Module | `apps/web` (Svelte 5) | `apps/desktop-ui` (Win/Linux egui) | `apps/macos` (SwiftUI) | `apps/ios` (SwiftUI) | `apps/android` (Compose) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Core FFI / Bridge Connected** | ✅ (TS + Rust contract) | ✅ (Direct Rust) | ✅ (`GardenCoreClient`) | 🚧 (`project.yml`) | 🚧 (`settings.gradle.kts`) |
| **Design Tokens + Light/Dark + Primary Accent** | ✅ | ✅ (Dark Lime) | ⬜ | ⬜ | ⬜ |
| **Chanthavong Lao Font + `en`/`lo` i18n** | ✅ | ✅ (Embedded TTF) | ⬜ | ⬜ | ⬜ |
| **Display Density (Comfortable / Compact)** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Settings → Feature Modules & Scale-Tier Presets** | ✅ (`/settings/modules`, 4 tiers) | ⬜ | ⬜ | ⬜ | ⬜ |
| **AI Assistant, Dual-Mode Providers, Privacy & Approvals** | ✅ (`/settings/ai` + Copilot Drawer) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Bento Dashboard (Weather, Hero KPI, 7-Seg Crops)** | ✅ | 🚧 (Basic KPIs) | ⬜ | ⬜ | ⬜ |
| **Farm & Tree Simulator (Lab + Live Digital Twin)** | ✅ | ✅ (`egui_plot`) | ⬜ | ⬜ | ⬜ |
| **7-Archetype Living Plant Preview (`ຜັກກາດ`/`ຖົວ`/`ໝາກແຕງ`)** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Tasks Weekly Schedule + Kanban Toggle** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Land, Crops, Plantings, Harvest, Irrigation, Pests** | ✅ | 🚧 (Plots) | ⬜ | ⬜ | ⬜ |
| **2D Bed Designer, Companion Matrix & Succession Planner** | ✅ (`/land`) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Orchards (QR Trees), Inventory, Livestock, Assets, Finance** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Precision Livestock (PLF) Drug Withdrawal Guard & Feed/FCR** | ✅ (`/livestock`) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Crop Unit Economics & Profitability Reports** | ✅ (`/reports` + CSV) | ⬜ | ⬜ | ⬜ | ⬜ |
| **PHI/REI Pest Scouting & Live Weather/Irrigation** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **IoT / CEA Sensor Telemetry & Cold Chain Monitor** | ✅ (`/irrigation` & `/marketplace`) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Harvest Lots, QR Passport & 24h FSMA 204/GAP Trace Export** | ✅ (Offline SVG QR, CSV/JSON) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Farmer Sales & Offline POS (Cash/LaoQR/PromptPay/Lightning)** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **CSA & Wholesale Orders** | ✅ (CSA Boxes + Wholesale Pick-and-Pack) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Cooperative & Outgrower Hub (Intake & Net Settlements)** | ✅ (`/marketplace` Tab 6 + CSV) | ⬜ | ⬜ | ⬜ | ⬜ |
| **Crew RBAC, Labor Logs & GAP/Organic Compliance Vault** | ✅ (`/tasks` & `/reports` + Audit CSV) | ⬜ | ⬜ | ⬜ | ⬜ |
| **OS Keychain / Keystore + Biometrics (`nsec`)** | N/A (NIP-07/Encrypted) | ⬜ | ⬜ | ⬜ | ⬜ |
| **QR / NFC Field Scanner (Trees, Plots, Animals)** | ⬜ | ⬜ | N/A | ⬜ | ⬜ |

---

## 3. Recommended Build Order for Native Apps

1. **Done — `rust-core` Relay Pool (`garden-nostr` + `garden-sync` + `garden-ffi`)**: Live `tungstenite` WebSocket `publish` + `pull` + `EOSE` with NIP-44 encryption & outbox flushing.
2. **Next — Apple `GardenKit` (`apps/macos` + `apps/ios`)**: Build shared SwiftUI views (`DashboardView`, `SimulatorView`, `TasksScheduleView`, `ModulesSettingsView`) powered by `GardenCoreClient` + Apple Keychain.
3. **Android (`apps/android`)**: Add `:core:ffi` JNI bridge (`libgarden_ffi.so`) + Jetpack Compose screens matching the Bento tokens and `Chanthavong` font.
4. **Windows & Linux (`apps/desktop-ui`)**: Expand `egui` app with Feature Module toggles, Weekly Task Schedule, and Light/Dark theme switch.
