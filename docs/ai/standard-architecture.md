# GardenOS — Global AI Assistant, LLM & MCP Standard Architecture

> **Status:** Active Standard  
> **Scope:** Cross-platform AI Assistant, LLM Provider Routing, and Model Context Protocol (MCP) across **Web/PWA, iOS, macOS, Android, Windows, Linux, and `garden-cli`**.  
> **Related Docs:**
> - [Rust Core Contract](../rust-contract.md)
> - [Dual-Mode AI Provider Settings](provider-settings.md)
> - [MCP & Canonical Tool Calling Standard](mcp-and-tools.md)
> - [AI Structure & Code Guide](code-guide.md)

---

## 1. Purpose & Design Principles

GardenOS is a **local-first, Nostr-synced, multi-platform farm and garden operating system**. Any AI Assistant, LLM integration, or MCP server in GardenOS MUST uphold these five non-negotiable invariants:

1. **Local-First Privacy & Zero Retention**
   - Raw farm databases, financial ledgers, customer/buyer records, and user `nsec` keys MUST never be persisted on an external AI server.
   - When using the built-in `bdgo-ai-service`, every chat request MUST send `zeroRetention: true` by default so prompts, tool outputs, and assistant responses are never stored in server logs or `ai_messages`.
   - User-supplied custom provider API keys (BYOK) MUST stay strictly device-local and MUST never be synced to Nostr relays, exported in backups, or transmitted to `bdgo-ai-service`.
2. **Single Source of Truth (`rust-core/`)**
   - LLMs MUST never invent unit conversions, GDD (Growing Degree Days) math, soil/water balance, companion-planting rules, or yield/financial forecasts.
   - All calculations and state queries MUST be executed locally via `rust-core/` (`garden-domain`, `garden-sim`, `garden-storage`) through typed tools.
3. **Human-in-the-Loop Mutations**
   - AI tools MUST never auto-mutate farm state, inventory, livestock, or finance records.
   - Every write capability MUST be modeled as a `propose_*` tool that produces a typed `GardenCommand` preview requiring explicit user confirmation (`[Confirm]` / `[Cancel]`) before dispatching to `rust-core/`.
4. **Locale-Agnostic Core, Multilingual Assistant**
   - Core tools return canonical IDs, ISO dates, and SI/canonical units only.
   - The assistant formats responses in the user's active locale (`en`, `lo`, `th`) and unit system (`metric` / `imperial`) using `shared-resources/i18n/` and runtime settings context.
5. **Progressive Scale Awareness**
   - Tool visibility and system prompts MUST respect the user's active `ScaleTier` (`Personal -> Smallholder -> Commercial -> Enterprise`) and `FeatureFlags`. Commercial-only tools (e.g., `propose_finance_record`, `get_livestock_summary`) are omitted when those modules are disabled.

---

## 2. System Architecture

```mermaid
flowchart TB
  subgraph Client["GardenOS Client (Web / iOS / macOS / Android / Desktop)"]
    UI["AI Assistant UI & /settings/ai"]
    Loop["Agent Orchestrator & Tool Loop"]
    Router["Unified AiProvider Adapter"]
    Tools["Local Tool Executor (read / draft / propose_*)"]
    Core["rust-core (garden-domain, garden-sim, garden-storage)"]
  end

  subgraph Opt1["Option 1: Built-in Server AI (Default)"]
    BDGO["bdgo-ai-service\n(X-App-Id: gardenos, NIP-98/JWT, zeroRetention)"]
    BDGOMCP["Hosted MCP (/mcp)\nOCR / STT / Extract / Balance"]
  end

  subgraph Opt2["Option 2: Custom Provider (BYOK)"]
    OAI["OpenAI API"]
    ANT["Anthropic Claude API"]
    GEM["Google AI (Gemini) API"]
    LOC["OpenRouter / Ollama / Custom OpenAI-Compatible"]
  end

  subgraph ExtMCP["External AI Hosts (Claude Desktop, Cursor, Antigravity)"]
    CLI["Local MCP Server (garden-cli mcp)\nstdio / local Streamable HTTP"]
  end

  UI --> Loop
  Loop --> Router
  Loop --> Tools --> Core
  Router -- "mode = bdgo" --> BDGO
  Router -- "mode = custom" --> OAI
  Router -- "mode = custom" --> ANT
  Router -- "mode = custom" --> GEM
  Router -- "mode = custom" --> LOC
  CLI --> Core
  ExtMCP --> CLI
  ExtMCP -. "stateless utilities" .-> BDGOMCP
```

---

## 3. Dual-Mode AI Execution Model

GardenOS decouples the **Agent Loop & Tool Registry** from the **LLM Transport**, allowing users to switch between two provider modes without changing any UI or tool behavior:

| Mode | Identifier | Transport | Auth | Primary Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Built-in `bdgo-ai-service`** | `"bdgo"` (default) | `POST /v1/ai/chat` (SSE), `/ocr`, `/extract`, `/transcribe` | Existing GardenOS Nostr identity (NIP-98 `kind: 27235` or JWT from `kind: 22242`) | Zero-setup experience, daily free tier, Lightning/Bank QR pay-as-you-go credits, automatic provider fallback, Lao/Thai/English tuned models |
| **Custom Provider (BYOK)** | `"custom"` | Direct provider API (OpenAI, Anthropic, Google AI Gemini, OpenRouter, Ollama/local) | User's own API key (or none for local Ollama) | Power users, commercial farms with existing AI billing, offline/LAN local models |

See [provider-settings.md](provider-settings.md) for the exact settings schema, security boundaries, and UX specification.

---

## 4. `bdgo-ai-service` Registration Contract

When connecting to `bdgo-ai-service`, GardenOS uses the multi-app registry (`apps` table):

- **App ID Header:** `X-App-Id: gardenos`
- **Optional Workspace Header:** `X-Workspace-Id: <farm-workspace-id>` (for `Commercial` / `Enterprise` shared farms)
- **Authentication:** `Authorization: Bearer <jwt>` (preferred for streaming sessions) or `Authorization: Nostr <base64(kind:27235)>`
- **Recommended `apps.config` on `bdgo-ai-service`:**
  ```json
  {
    "status": "active",
    "langs": ["lo", "th", "en"],
    "defaultTier": "fast",
    "allowCustomTools": true,
    "maxTools": 64,
    "maxToolPayloadBytes": 131072,
    "freeRequestsPerDay": 5,
    "requireWorkspace": false
  }
  ```
- **Logical Model Tiers:** Clients request logical tiers (`fast`, `balanced`, `reasoning`, `vision`) rather than hardcoding vendor model IDs when in `bdgo` mode, so `bdgo-ai-service` can handle automatic fallback and circuit breaking across providers.

---

## 5. System Prompt & Context Budget Standard

1. **Server vs. Client System Prompt:**
   - In `bdgo` mode, `bdgo-ai-service` owns the base `system` prompt (client `messages` MUST NOT include `role: "system"` — `bdgo-ai-service` rejects client `system` roles to prevent prompt injection). Pass dynamic farm metadata (active locale, unit system, scale tier, enabled modules, current date) via the `context` field (max 8,000 chars).
   - In `custom` (BYOK) mode, the client prepends a deterministic GardenOS system prompt assembled from the same canonical template + dynamic farm context.
2. **Prefix Caching Discipline:**
   - Keep the system prompt and sorted `tools` array byte-identical across tool-loop turns so OpenAI, Gemini, and Anthropic prompt caching triggers automatically.
3. **Bounded Payloads:**
   - Individual tool JSON Schemas MUST be `<= 8 KB`; total tool definitions payload MUST be `<= 128 KB`.
   - Tool execution results MUST return compact, summarized JSON (never dump raw unbounded tables or binary blobs into context).

---

## 6. Cross-Platform Layer Discipline

- **`rust-core/crates/garden-contract`**: Defines shared, locale-agnostic DTOs (`AiSettings`, `AiToolCall`, `AiProposal`) exported to TypeScript via `make gen-ts-types`. Forbids `unsafe` and network I/O.
- **`rust-core/crates/garden-cli`**: Hosts the optional local MCP server (`garden-cli mcp`) over `stdio` / local Streamable HTTP.
- **UI Shells (`apps/web`, `apps/ios`, `apps/macos`, `apps/android`, `apps/desktop-ui`)**: Own HTTP/SSE transport, OS keychain / local secret storage, streaming UI, and `[Confirm]` / `[Cancel]` proposal cards.
