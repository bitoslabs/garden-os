# GardenOS Monorepo — Agent & Contributor Guide

## Layout
- `apps/web/` — Production Web/PWA app (SvelteKit 2 + Svelte 5 runes + Tailwind v4 + shadcn-svelte)
- `apps/ios/` — Native iOS app (Swift 6 + SwiftUI + `GardenKit` SwiftPM)
- `apps/macos/` — Native macOS desktop app (Swift 6 + SwiftUI sharing `GardenKit`)
- `apps/android/` — Native Android app (Kotlin + Jetpack Compose multi-module Gradle)
- `apps/desktop-ui/` — Shared Rust desktop UI crate consumed by `apps/windows/` and `apps/linux/`
- `apps/windows/` — Native Windows desktop shell linked to `garden-ffi`
- `apps/linux/` — Native Linux desktop shell linked to `garden-ffi`
- `rust-core/` — Shared Rust workspace (`garden-contract`, `garden-domain`, `garden-sim`, `garden-storage`, `garden-nostr`, `garden-sync`, `garden-ffi`, `garden-cli`, `xtask`)
- `shared-resources/` — Canonical design tokens (`design-tokens.json`) and i18n (`i18n/{en,lo}.json`)
- `docs/` — Architecture, Rust contract, and AI/MCP standard specs (`docs/rust-contract.md`, `docs/simulator-spec.md`, `docs/ai/`)

## Core Rules
- **Single Source of Truth:** Never duplicate farm invariants, unit math, simulator equations, or Nostr kind `32000–32099` codecs outside `rust-core/`.
- **Layer Discipline:** Low-level crates (`garden-contract`, `garden-domain`, `garden-sim`) forbid `unsafe` and must never depend on `garden-storage`, `garden-nostr`, `garden-sync`, or `garden-ffi`. Verified by `make check-layers`.
- **Locale-Agnostic Core:** `rust-core/` returns canonical IDs and codes only; UI copy lives in `shared-resources/i18n/`.
- **Progressive Scale:** Support `Personal -> Smallholder -> Commercial -> Enterprise` via `ScaleTier` and `ScaleCapabilities`.
- **AI Assistant, LLM & MCP Standard (`docs/ai/`):**
  - Support dual-mode AI provider settings (`bdgo` built-in `bdgo-ai-service` with `X-App-Id: gardenos` & `zeroRetention: true`, plus `custom` BYOK providers: OpenAI, Anthropic Claude, Google AI Gemini, OpenRouter, Ollama/OpenAI-compatible). See `docs/ai/provider-settings.md`.
  - Keep custom API keys strictly device-local (never sync to Nostr relays, backups, or `bdgo-ai-service`).
  - Execute all farm calculations and state reads locally via `rust-core/` tools; never auto-mutate farm state — all AI writes must use `propose_*` tools mapped to `GardenCommand` with explicit user confirmation. See `docs/ai/standard-architecture.md`, `docs/ai/mcp-and-tools.md`, and `docs/ai/code-guide.md`.

## Verification Commands
```sh
make test-all       # Web check + Rust tests + Rust clippy + layer check
make gen-ts-types   # Export TypeScript contracts from rust-core to apps/web/src/lib/core/generated
make check-desktop  # Verify Windows & Linux desktop shells compile
make check-macos    # Verify macOS Swift package compiles
```
