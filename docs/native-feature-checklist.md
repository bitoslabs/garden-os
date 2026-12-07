# GardenOS — Multi-Platform Feature & Implementation Checklist

> **Single Source of Truth:** Every feature below is backed by `rust-core/` (`garden_invoke` C-ABI / JSON RPC) and shared assets in `shared-resources/` (`design-tokens.json`, `fonts/chanthavong.ttf`, `i18n/{en,lo}.json`).
> Use this checklist to track 100% parity as each native app is built.

Legend: `✅ Done` · `🚧 Scaffold / Partial` · `⬜ Planned`

---

## 1. Core Contract & Engine (`rust-core/`)

| Capability | Rust Crate / RPC | Status |
| :--- | :--- | :---: |
| Domain entities & Nostr NIP-33 kinds (`32000–32099`) | `garden-contract` | ✅ |
| Regional area units (`m²`, `ha`, `rai`, `acre`) | `garden-contract::AreaUnit` | ✅ |
| Progressive Scale Tiers (`Personal → Enterprise`) | `garden-ffi` → `scale_capabilities` | ✅ |
| Feature Module On/Off Flags (Garden ON, Commercial OFF) | `garden-ffi` → `feature_preset` | ✅ |
| Atomic domain reducer (inventory deduct, livestock→finance, rotation warn) | `garden-ffi` → `dispatch` | ✅ |
| Farm-wide derived KPIs (`FarmMetrics`) | `garden-ffi` → `compute_metrics` | ✅ |
| 7-Archetype Plant Detector (EN / LO / TH: `ຜັກກາດ`, `ຖົວ`, `ໝາກແຕງ`, etc.) | `garden-ffi` → `detect_archetype` | ✅ |
| Deterministic GDD + Water + Soil + Day Interventions Simulator | `garden-ffi` → `simulate_crop` | ✅ |
| Reproducible Monte Carlo Risk Distribution (P10 / P50 / P90) | `garden-ffi` → `run_monte_carlo` | ✅ |
| Weekly / Daily Task Schedule Grouping | `garden-ffi` → `task_schedule` | ✅ |
| Offline SQLite WAL storage + Coalescing Outbox | `garden-storage` (`garden_core_open`) | ✅ |
| BIP-340 Schnorr Signing + NIP-44 v2 Self-Encryption | `garden-nostr` (`generate_identity`, `load_secret_key`) | ✅ |
| Live WebSocket Nostr Relay Pool (`publish` / `pull` / `EOSE`) | `garden-nostr` + `garden-sync` + `garden-ffi` (`sync_push`, `sync_pull`) | ✅ |

---

## 2. Platform App Parity Matrix

| Feature Module | `apps/web` (Svelte 5) | `apps/desktop-ui` (Win/Linux egui) | `apps/macos` (SwiftUI) | `apps/ios` (SwiftUI) | `apps/android` (Compose) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Core FFI / Bridge Connected** | ✅ (TS + Rust contract) | ✅ (Direct Rust) | ✅ (`GardenCoreClient`) | 🚧 (`project.yml`) | 🚧 (`settings.gradle.kts`) |
| **Design Tokens + Light/Dark + Primary Accent** | ✅ | ✅ (Dark Lime) | ⬜ | ⬜ | ⬜ |
| **Chanthavong Lao Font + `en`/`lo` i18n** | ✅ | ✅ (Embedded TTF) | ⬜ | ⬜ | ⬜ |
| **Display Density (Comfortable / Compact)** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Settings → Feature Modules (Garden Default ON)** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Bento Dashboard (Weather, Hero KPI, 7-Seg Crops)** | ✅ | 🚧 (Basic KPIs) | ⬜ | ⬜ | ⬜ |
| **Farm & Tree Simulator (Lab + Live Digital Twin)** | ✅ | ✅ (`egui_plot`) | ⬜ | ⬜ | ⬜ |
| **7-Archetype Living Plant Preview (`ຜັກກາດ`/`ຖົວ`/`ໝາກແຕງ`)** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Tasks Weekly Schedule + Kanban Toggle** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **Land, Crops, Plantings, Harvest, Irrigation, Pests** | ✅ | 🚧 (Plots) | ⬜ | ⬜ | ⬜ |
| **Orchards (QR Trees), Inventory, Livestock, Assets, Finance** | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| **OS Keychain / Keystore + Biometrics (`nsec`)** | N/A (NIP-07/Encrypted) | ⬜ | ⬜ | ⬜ | ⬜ |
| **QR / NFC Field Scanner (Trees, Plots, Animals)** | ⬜ | ⬜ | N/A | ⬜ | ⬜ |

---

## 3. Recommended Build Order for Native Apps

1. **Done — `rust-core` Relay Pool (`garden-nostr` + `garden-sync` + `garden-ffi`)**: Live `tungstenite` WebSocket `publish` + `pull` + `EOSE` with NIP-44 encryption & outbox flushing.
2. **Next — Apple `GardenKit` (`apps/macos` + `apps/ios`)**: Build shared SwiftUI views (`DashboardView`, `SimulatorView`, `TasksScheduleView`, `ModulesSettingsView`) powered by `GardenCoreClient` + Apple Keychain.
3. **Android (`apps/android`)**: Add `:core:ffi` JNI bridge (`libgarden_ffi.so`) + Jetpack Compose screens matching the Bento tokens and `Chanthavong` font.
4. **Windows & Linux (`apps/desktop-ui`)**: Expand `egui` app with Feature Module toggles, Weekly Task Schedule, and Light/Dark theme switch.
