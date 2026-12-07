# GardenOS — MCP & Client-Side Tool Calling Standard

> **Scope:** Unified tool definitions, safety tiers, canonical GardenOS tool catalog, and dual-mode Model Context Protocol (MCP) architecture.  
> **Reference:** Aligned with `bdgo-ai-service` (`docs/tools-and-mcp.md`, `docs/integrations/mcp.md`) and the MCP Streamable HTTP / stdio specification.

---

## 1. One Tool Schema, Three Transports

Every GardenOS AI tool is defined **once** with a strict JSON Schema and MCP annotations, then projected into three transports without duplicating logic:

1. **In-App `bdgo-ai-service` SSE Tool Calling:** Sent in `POST /v1/ai/chat` (`tools: ToolDefinition[]`); server emits SSE `tool_call` events; client executes locally against `rust-core` and posts back `{ role: "tool", toolCallId, name, content }`.
2. **In-App Custom BYOK Tool Calling:** Translated by the active provider adapter (`OpenAiCompatibleAdapter`, `AnthropicAdapter`, `GeminiAdapter`) into native function/tool schemas and executed by the exact same local `ToolExecutor`.
3. **External MCP (`tools/list`, `tools/call`):** Exposed by `garden-cli mcp` to external AI hosts (Claude Desktop, Cursor, Antigravity) with standard MCP `annotations`.

### Tool Naming & Validation Rules
- **Name format:** `/^[a-z][a-z0-9_]{1,63}$/` (snake_case, deterministic alphabetical sort order for prompt caching).
- **Description:** Concise, imperative, max `512` characters.
- **Parameters:** Strict JSON Schema (`additionalProperties: false`), serialized size `<= 8 KB` per tool.

---

## 2. Safety Classification & MCP Annotations

Every tool MUST declare one of three safety classes:

| Class | Naming Convention | Execution Policy | MCP Annotations |
| :--- | :--- | :--- | :--- |
| **`read`** | `get_*`, `list_*`, `search_*`, `simulate_*`, `run_*` | Auto-executes locally against `rust-core` (never mutates state) | `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false` |
| **`draft`** | `draft_*` | Returns editable text or structured plan; user copies/sends manually | `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: false`, `openWorldHint: false` |
| **`propose`** | `propose_*` | Builds a validated `GardenCommand` preview; UI renders `[Confirm]` / `[Cancel]` card. **Never auto-commits.** | `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false`, `openWorldHint: false` |

> **Workspace RBAC Rule:** In `Commercial` / `Enterprise` workspaces, `bdgo-ai-service` and the local `ToolExecutor` reject `propose_*` write tools when the caller's role is `staff` without write permissions.

---

## 3. Canonical GardenOS Tool Catalog

Tools are filtered at runtime by the user's active `ScaleTier` and `FeatureFlags`.

### 3.1 Read Tools (`read` — Auto-Executed Locally)

| Tool Name | Required Feature Flag | Backing `rust-core` Method / Query | Summary Output |
| :--- | :--- | :--- | :--- |
| `get_farm_metrics` | *(always on)* | `compute_metrics` | Active plots, plantings, upcoming tasks, harvest totals, warnings |
| `list_plots` | `land` | `get_state` (plots slice) | Plot IDs, names, area, soil type, sun exposure, active crop count |
| `list_active_plantings` | `plantings` | `get_state` (plantings slice) | Planting IDs, crop variety, plot, growth stage, planted date, expected harvest |
| `search_crops` | `crops` | Local crop catalog query | Matching varieties, days to maturity, family, spacing, companion notes |
| `simulate_crop` | `simulator` | `simulate_crop` (`garden-sim`) | Deterministic GDD, water need, soil balance, expected yield & ROI |
| `run_monte_carlo` | `simulator` | `run_monte_carlo` (`garden-sim`) | P10 / P50 / P90 yield and financial risk distribution |
| `get_overdue_tasks` | `tasks` | `get_state` (tasks slice) | Open/overdue tasks sorted by due date and priority |
| `get_low_stock_items` | `inventory` | `get_state` (inventory slice) | Items where `quantity <= reorder_level` |
| `get_harvest_summary` | `harvest` | `get_state` (harvests slice) | Totals by crop, grade, and date range |
| `get_finance_summary` | `finance` | `get_state` (finance slice) | Income, expense, net profit grouped by category and date range |
| `get_livestock_summary` | `livestock` | `get_state` (livestock slice) | Herd/flock counts, recent movements, health alerts |

### 3.2 Draft Tools (`draft` — Editable Output Only)

| Tool Name | Required Feature Flag | Output |
| :--- | :--- | :--- |
| `draft_care_schedule` | `plantings` | Editable weekly watering/fertilizing/scouting checklist |
| `draft_pest_action_plan` | `pests` | Editable IPM (Integrated Pest Management) treatment steps |
| `draft_buyer_message` | `marketplace` | Editable harvest availability / order message in user's locale (`en`, `lo`, `th`) |

### 3.3 Write Proposal Tools (`propose` — Maps 1:1 to `GardenCommand`)

Every `propose_*` tool validates its payload against `garden-contract` rules and returns a confirmation card instead of writing immediately:

| Tool Name | Required Feature Flag | Target `GardenCommand` |
| :--- | :--- | :--- |
| `propose_planting` | `plantings` | `GardenCommand::CreatePlanting` |
| `propose_planting_activity` | `plantings` | `GardenCommand::LogPlantingActivity` |
| `propose_harvest` | `harvest` | `GardenCommand::RecordHarvest` |
| `propose_task` | `tasks` | `GardenCommand::UpsertTask` |
| `propose_inventory_adjustment` | `inventory` | `GardenCommand::AdjustInventoryStock` |
| `propose_finance_record` | `finance` | `GardenCommand::RecordFinance` |

---

## 4. Dual MCP Server Architecture

GardenOS uses **two complementary MCP modes** so private farm data stays on-device while stateless AI utilities can leverage the cloud gateway:

| Mode | Runtime / Endpoint | Target Users | Exposed Capabilities |
| :--- | :--- | :--- | :--- |
| **Local GardenOS MCP Server** | `garden-cli mcp` (`stdio` or local `http://127.0.0.1:<port>/mcp`) | Farm owners, agronomists, developers using Claude Desktop, Cursor, or Antigravity | Local-first farm `read` tools, `garden-sim` simulations, `garden://` resources, and prompt templates over local SQLite WAL — zero cloud data upload |
| **Hosted Stateless MCP Gateway** | `bdgo-ai-service` `POST /mcp` (Streamable HTTP) | Automations, external agents, partner apps | Stateless metered utilities: `ocr_receipt`, `extract_structured_data`, `transcribe_audio`, `check_credit_balance` |

### 4.1 Local MCP Resources (`garden://`)
- `garden://farm/profile` — Active farm profile, location climate zone, and `ScaleTier`.
- `garden://farm/metrics` — Current computed `FarmMetrics` snapshot.
- `garden://plots/{plot_id}` — Plot geometry, soil metadata, and rotation history.
- `garden://plantings/active` — Active plantings with current growth stages.

### 4.2 Local MCP Prompts
- `plan_season_rotation` — Guides crop rotation planning using plot history and `CropRotationRisk` invariants.
- `diagnose_crop_issue` — Structured intake for pest/disease/nutrient triage using plot and planting context.
- `simulate_profitability` — Runs `simulate_crop` + `run_monte_carlo` to compare candidate crops.

### 4.3 Example MCP Client Config (Claude Desktop / Cursor / Antigravity)

```json
{
  "mcpServers": {
    "gardenos-local": {
      "command": "garden-cli",
      "args": ["mcp", "--db", "/path/to/garden.sqlite"]
    },
    "bdgo-ai-utilities": {
      "url": "https://ai.bitdigo.example/mcp",
      "headers": {
        "Authorization": "Bearer <nostr-jwt>",
        "X-App-Id": "gardenos"
      }
    }
  }
}
```
