# GardenOS — AI Assistant & MCP Code Guide

> **Scope:** Recommended directory structure, TypeScript/Rust interfaces, provider adapters, tool-loop orchestration, error handling, and testing standards for implementing GardenOS AI features.

---

## 1. Recommended Module Structure

### 1.1 Web / PWA (`apps/web/src/lib/ai/`)

```text
apps/web/src/lib/ai/
├── types.ts                    # Shared ChatMessage, ChatStreamEvent, ToolDefinition, AiProvider, AiError
├── router.ts                   # Resolves active AiProvider from settings.state.ai (bdgo vs custom)
├── agent-loop.ts               # Multi-turn SSE streaming + local tool execution + proposal queue
├── context-builder.ts          # Builds compact farm context string (locale, units, scale tier, date)
├── secrets.ts                  # Device-local API key store (isolated from settings & Nostr sync)
├── providers/
│   ├── bdgo.ts                 # Option 1: Built-in bdgo-ai-service client (NIP-98/JWT + SSE)
│   ├── openai-compatible.ts    # Option 2: OpenAI, Gemini (OpenAI compat), OpenRouter, Ollama, Custom
│   ├── anthropic.ts            # Option 2: Anthropic Messages API (SSE + tool_use + cache_control)
│   └── presets.ts              # Default baseUrls, model lists, and capability metadata per preset
└── tools/
    ├── registry.ts             # Canonical tool definitions filtered by ScaleTier & FeatureFlags
    ├── executor.ts             # Dispatches read/draft/propose_* tools to rust-core / garden store
    ├── read-tools.ts           # Farm metrics, plots, plantings, simulator, inventory, finance
    ├── draft-tools.ts          # Care schedules, pest plans, buyer messages
    └── propose-tools.ts        # Typed GardenCommand proposal builders (confirmation required)
```

### 1.2 UI & Stores (`apps/web/src/`)

```text
apps/web/src/
├── lib/stores/
│   ├── settings.svelte.ts      # Adds `ai: AiSettings` + `'ai'` feature flag (NO secrets here)
│   └── ai-chat.svelte.ts       # Reactive Svelte 5 runes store for sessions, streaming, & pending proposals
├── lib/components/ai/
│   ├── AiDrawer.svelte         # Global slide-over assistant drawer accessible from any module
│   ├── MessageBubble.svelte    # Markdown + streaming cursor + collapsible tool call trace
│   ├── ProposalCard.svelte     # [Confirm] / [Cancel] card for GardenCommand mutations
│   └── ProviderBadge.svelte    # Shows active backend (bdgo-ai-service vs OpenAI/Claude/Gemini/Ollama)
└── routes/settings/ai/
    └── +page.svelte            # Dual-mode AI Settings page (Option 1 vs Option 2 + Test Connection)
```

### 1.3 Rust Core (`rust-core/`)

- `rust-core/crates/garden-contract/src/ai.rs` *(optional cross-platform DTOs)*: Shared `AiMode`, `CustomAiProvider`, `AiSettings`, `AiProposal` structs exported via `ts-rs` (`make gen-ts-types`) so Web, iOS, macOS, Android, Windows, and Linux share identical settings schemas.
- `rust-core/crates/garden-cli/src/mcp.rs`: Local MCP server (`garden-cli mcp`) wrapping `GardenCore` (`garden-storage` + `garden-sim`) over `stdio` and local Streamable HTTP.

---

## 2. Unified Provider Interface

Mirror `bdgo-ai-service/src/modules/ai/providers/types.ts` so the UI and agent loop are 100% transport-agnostic:

```ts
export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';

export interface ToolCall {
	id: string;
	name: string;
	arguments: string; // JSON string
}

export interface ChatMessage {
	role: ChatRole;
	content: string;
	toolCallId?: string;
	toolCalls?: ToolCall[];
	name?: string;
}

export interface ToolDefinition {
	name: string;
	description: string;
	parameters: Record<string, unknown>;
	safety: 'read' | 'draft' | 'propose';
	annotations: {
		readOnlyHint: boolean;
		destructiveHint: boolean;
		idempotentHint: boolean;
		openWorldHint: boolean;
	};
}

export type ChatStreamEvent =
	| { type: 'delta'; text: string }
	| { type: 'tool_call'; call: ToolCall }
	| { type: 'usage'; promptTokens: number; completionTokens: number; cachedPromptTokens?: number }
	| { type: 'done'; finishReason?: string };

export interface AiChatRequest {
	messages: ChatMessage[];
	context: string;
	lang: 'en' | 'lo' | 'th';
	tools?: ToolDefinition[];
	signal?: AbortSignal;
}

export interface AiProvider {
	readonly id: string;
	streamChat(request: AiChatRequest): AsyncGenerator<ChatStreamEvent>;
	testConnection(signal?: AbortSignal): Promise<{ ok: boolean; latencyMs: number; message?: string }>;
}
```

---

## 3. Provider Router Pattern

```ts
// apps/web/src/lib/ai/router.ts
import type { AiSettings } from '$lib/stores/settings.svelte';
import { getCustomApiKey } from './secrets';
import { BdgoAiProvider } from './providers/bdgo';
import { OpenAiCompatibleProvider } from './providers/openai-compatible';
import { AnthropicProvider } from './providers/anthropic';
import type { AiProvider } from './types';

export function resolveAiProvider(ai: AiSettings): AiProvider {
	if (ai.mode === 'bdgo') {
		return new BdgoAiProvider({
			baseUrl: ai.bdgo.baseUrl,
			appId: 'gardenos',
			tier: ai.bdgo.tier,
			modelOverride: ai.bdgo.modelOverride,
			zeroRetention: ai.bdgo.zeroRetention,
			workspaceId: ai.bdgo.workspaceId
		});
	}

	const apiKey = getCustomApiKey(ai.custom.provider, ai.custom.storagePolicy);

	if (ai.custom.provider === 'anthropic') {
		return new AnthropicProvider({
			baseUrl: ai.custom.baseUrl,
			apiKey,
			model: ai.custom.model,
			temperature: ai.custom.temperature,
			maxOutputTokens: ai.custom.maxOutputTokens
		});
	}

	// openai, gemini (OpenAI-compatible endpoint), openrouter, ollama, custom_openai
	return new OpenAiCompatibleProvider({
		id: ai.custom.provider,
		baseUrl: ai.custom.baseUrl,
		apiKey,
		model: ai.custom.model,
		temperature: ai.custom.temperature,
		maxOutputTokens: ai.custom.maxOutputTokens
	});
}
```

---

## 4. Safe Agent Tool-Loop Pattern

1. **Cap Iterations:** Limit automatic tool-loop rounds (e.g., `MAX_TOOL_ROUNDS = 6`) to prevent infinite loops or runaway token spend.
2. **Validate Arguments:** Parse `tool_call.arguments` with a strict schema before executing. If malformed, return a structured `{ error: "invalid_arguments", detail }` tool message so the model can self-correct once.
3. **Branch by Safety Class:**
   - `read` / `draft` -> execute locally via `ToolExecutor`, append `{ role: 'tool', toolCallId, name, content: JSON.stringify(result) }`, and continue the loop.
   - `propose` -> validate the target `GardenCommand`, enqueue a pending `AiProposal` in `ai-chat.svelte.ts`, render `ProposalCard.svelte`, and return `{ status: "awaiting_user_confirmation", proposalId }` to the model. **Never dispatch `GardenCommand` until the user clicks `[Confirm]`.**
4. **Abort Support:** Always pass `AbortSignal` into `streamChat()` so the user can stop generation cleanly.

---

## 5. Error Normalization Standard

All providers MUST map HTTP/network failures into a normalized `AiErrorCode` with i18n keys in `shared-resources/i18n/{en,lo}.json`:

| `AiErrorCode` | Typical Cause | User Action |
| :--- | :--- | :--- |
| `auth_required` | `bdgo` mode without Nostr identity | Prompt to sign in with Nostr or switch to Custom BYOK |
| `insufficient_credits` | `bdgo` mode credit balance exhausted & free tier used | Open Lightning / Bank QR top-up modal or switch to Custom BYOK |
| `invalid_api_key` | `401` / `403` from custom provider | Check API key in `/settings/ai` |
| `rate_limited` | `429` from provider | Retry with backoff or switch tier/provider |
| `cors_blocked` | Browser blocked direct call to custom endpoint | Enable CORS on local server, use native app, or use `bdgo` mode |
| `network_error` | Offline or unreachable base URL | Check connection or use local Ollama |
| `provider_error` | `5xx` or malformed stream | Retry or switch model |

---

## 6. How to Add a New Provider or Tool

### Adding a New Custom Provider Preset
1. Add the preset ID to `CustomAiProvider` in `settings.svelte.ts` (and `garden-contract` if shared).
2. Add default `baseUrl`, recommended models, and `requiresApiKey` metadata in `apps/web/src/lib/ai/providers/presets.ts`.
3. Reuse `OpenAiCompatibleProvider` if the vendor supports `/chat/completions`; otherwise add a dedicated adapter implementing `AiProvider`.
4. Add unit tests for SSE streaming, tool call parsing, and error mapping.

### Adding a New GardenOS Tool
1. Define the tool's name (`snake_case`), description (`<= 512` chars), strict JSON Schema (`<= 8 KB`), `safety` class, and MCP `annotations` in `tools/registry.ts`.
2. Bind it to the required `FeatureKey` / `ScaleTier`.
3. Implement execution in `read-tools.ts`, `draft-tools.ts`, or `propose-tools.ts` calling `rust-core` (never duplicating domain math).
4. If it is a `propose_*` tool, verify it maps to an existing `GardenCommand` and renders cleanly in `ProposalCard.svelte`.
5. Mirror the tool in `garden-cli mcp` when applicable.

---

## 7. Verification & Testing Checklist

Before merging any AI/MCP PR:
- [ ] **Layer & Type Checks:** Run `make test-all` and `make gen-ts-types` (if Rust contracts changed).
- [ ] **Secret Isolation Test:** Verify `JSON.stringify(settings.state)` and Nostr sync payloads never contain any custom API key.
- [ ] **Safety Invariant Test:** Verify `propose_*` tools never invoke `dispatch(GardenCommand)` without explicit user confirmation.
- [ ] **Provider Adapter Tests:** Unit-test SSE chunking, tool-call assembly, and `AiErrorCode` normalization for both `bdgo` and `custom` adapters.
- [ ] **Bilingual Evals:** Verify core prompts and tool answers work cleanly in both English (`en`) and Lao (`lo`).
