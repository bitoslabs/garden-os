# GardenOS — Rust Core Contract Specification (`rust-core/`)

> **Goal:** Single Source of Truth for GardenOS domain models, farm invariants, unit conversions, progressive scale tiers (`Personal -> Smallholder -> Commercial -> Enterprise`), deterministic Farm/Garden Simulator (`garden-sim`), offline storage, and Nostr NIP-33 (`32000–32099`) sync across **Web, iOS, macOS, Android, Windows, and Linux**.

## 1. Workspace Crate Graph

```text
rust-core/
├── Cargo.toml                  # Workspace lint: unsafe_code = "forbid"
└── crates/
    ├── garden-contract/        # Pure DTOs, Nostr kinds (32000–32099), units, ScaleTier, Commands, Sim DTOs
    ├── garden-domain/          # Pure state reducer, atomic cross-module invariants, FarmMetrics
    ├── garden-sim/             # Deterministic GDD/Water/Soil/Companion/Finance & Monte Carlo simulator
    ├── garden-storage/         # StoreRepository trait, InMemory + SQLite WAL repositories
    ├── garden-nostr/           # NIP-33 (32000–32099) event templates, d-tag codec, NIP-44 encryption
    ├── garden-sync/            # Outbox coalescing queue & LWW merge engine
    ├── garden-ffi/             # GardenCore facade + `invoke_json` dispatcher + thin C-ABI (`garden_invoke`)
    ├── garden-cli/             # Headless CLI & Edge IoT gateway
    └── xtask/                  # Layer-boundary verifier (`make check-layers`)
```

## 2. Wire Contract (`garden_invoke`)

Every native platform shell (Swift, Kotlin, Windows, Linux) calls `GardenCore::invoke_json` (or C-ABI `garden_invoke`) with a tagged JSON `CoreRequest`:

- `{"method": "get_state", "params": {"owner": "local"}}`
- `{"method": "dispatch", "params": {"owner": "local", "command": {...}}}`
- `{"method": "compute_metrics", "params": {"owner": "local"}}`
- `{"method": "simulate_crop", "params": {...}}`
- `{"method": "run_monte_carlo", "params": {"request": {...}, "iterations": 200, "seed": 42}}`
- `{"method": "scale_capabilities", "params": {"tier": "commercial"}}`
- `{"method": "pending_outbox_count"}`

TypeScript types for `apps/web/` are auto-generated directly from `rust-core/` via `make gen-ts-types`.
