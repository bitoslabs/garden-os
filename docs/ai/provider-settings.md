# GardenOS — Dual-Mode AI Provider Settings Specification

> **Scope:** User-facing AI configuration supporting **Option 1: Built-in `bdgo-ai-service`** and **Option 2: Custom Provider (BYOK — Bring Your Own Key)** across OpenAI, Anthropic (Claude), Google AI (Gemini), OpenRouter, and Ollama / Custom OpenAI-Compatible endpoints.

---

## 1. Two Provider Options

Users choose their active AI backend in **Settings -> AI Assistant** (`/settings/ai` on Web, or the matching Settings screen on iOS/macOS/Android/Desktop):

### Option 1: Built-in `bdgo-ai-service` (Default)
- **Mode ID:** `"bdgo"`
- **Zero API Key Setup:** Uses the user's existing GardenOS Nostr identity (`NIP-98 kind: 27235` or `JWT` from `kind: 22242`) with header `X-App-Id: gardenos`.
- **Smart Tier Routing:** Users select a logical tier (`fast`, `balanced`, `reasoning`) rather than managing vendor model names; `bdgo-ai-service` handles automatic failover and circuit breaking.
- **Built-in Multimodal & Billing:** Includes daily free-tier requests, pay-as-you-go Lightning (sats) & Bank QR (LAK/THB) credit top-ups, receipt/label OCR (`/v1/ai/ocr`), structured extraction (`/v1/ai/extract`), and Lao/Thai/English voice transcription (`/v1/ai/transcribe`).
- **Privacy:** `zeroRetention: true` is enabled by default and shown transparently in Settings.

### Option 2: Custom Provider (BYOK — Bring Your Own Key)
- **Mode ID:** `"custom"`
- **Supported Provider Presets:**

| Preset ID | Display Name | Default Base URL | Auth Header | Recommended Default Model | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `openai` | OpenAI | `https://api.openai.com/v1` | `Authorization: Bearer <key>` | `gpt-4o-mini` | OpenAI-compatible wire format |
| `anthropic` | Anthropic (Claude) | `https://api.anthropic.com/v1` | `x-api-key: <key>` + `anthropic-version: 2023-06-01` | `claude-sonnet-4-20250514` | Native Messages API; supports prompt `cache_control` |
| `gemini` | Google AI (Gemini) | `https://generativelanguage.googleapis.com/v1beta/openai` | `Authorization: Bearer <key>` | `gemini-2.5-flash` | Works via Google's OpenAI-compatible endpoint or native Gemini REST API |
| `openrouter` | OpenRouter | `https://openrouter.ai/api/v1` | `Authorization: Bearer <key>` | `google/gemini-2.5-flash` | Multi-model aggregator |
| `ollama` | Ollama (Local / LAN) | `http://localhost:11434/v1` | *(optional)* | `qwen2.5:7b` | Fully offline / LAN private inference |
| `custom_openai` | Custom OpenAI-Compatible | *(user-entered URL)* | `Authorization: Bearer <key>` (optional) | *(user-entered model)* | LM Studio, vLLM, LiteLLM, self-hosted gateways |

---

## 2. Canonical Settings Schema

Non-secret configuration lives in `Settings.ai` (synced/persisted with app preferences). **API keys are NEVER stored in `Settings.ai`.**

```ts
export type AiMode = 'bdgo' | 'custom';

export type BdgoTier = 'fast' | 'balanced' | 'reasoning';

export type CustomAiProvider =
	| 'openai'
	| 'anthropic'
	| 'gemini'
	| 'openrouter'
	| 'ollama'
	| 'custom_openai';

export interface AiSettings {
	enabled: boolean;
	mode: AiMode;

	/** Option 1: Built-in bdgo-ai-service */
	bdgo: {
		baseUrl: string;          // e.g. 'https://ai.bitdigo.example' or LAN URL in dev
		tier: BdgoTier;           // default: 'fast'
		modelOverride?: string;   // optional explicit model ID from GET /v1/ai/models
		zeroRetention: boolean;   // default: true (recommended)
		workspaceId?: string;     // optional X-Workspace-Id for Commercial/Enterprise farms
	};

	/** Option 2: User-supplied Custom Provider (BYOK) */
	custom: {
		provider: CustomAiProvider;
		baseUrl: string;          // prefilled from preset, editable for proxies/Ollama
		model: string;            // e.g. 'gpt-4o-mini', 'claude-sonnet-4-20250514', 'gemini-2.5-flash'
		temperature: number;      // default: 0.3 (factual farm advice)
		maxOutputTokens: number;  // default: 2048
		storagePolicy: 'local' | 'session'; // Web secret persistence choice
	};

	/** Safety & Tooling Preferences */
	safety: {
		allowLocalReadTools: boolean;      // default: true
		allowProposeWriteTools: boolean;   // default: true (always requires confirmation card)
		showToolCallDetails: boolean;      // default: false (collapsible debug view)
	};
}
```

### Default Values
```ts
export const DEFAULT_AI_SETTINGS: AiSettings = {
	enabled: true,
	mode: 'bdgo',
	bdgo: {
		baseUrl: 'https://ai.bitdigo.example',
		tier: 'fast',
		zeroRetention: true
	},
	custom: {
		provider: 'openai',
		baseUrl: 'https://api.openai.com/v1',
		model: 'gpt-4o-mini',
		temperature: 0.3,
		maxOutputTokens: 2048,
		storagePolicy: 'local'
	},
	safety: {
		allowLocalReadTools: true,
		allowProposeWriteTools: true,
		showToolCallDetails: false
	}
};
```

---

## 3. Secret Storage & Security Rules (Non-Negotiable)

1. **Strict Separation of Secrets:**
   - API keys are stored in a dedicated device-local store (`gardenos:ai-secrets` on Web, OS Keychain/Keystore on Native), keyed by `CustomAiProvider`.
   - `Settings.ai` MUST contain zero secrets so settings can safely be inspected, exported, or synced without leaking API keys.
2. **Never Sync or Forward:**
   - Custom API keys MUST NEVER be published to Nostr relays (even encrypted), NEVER included in farm backup exports, and NEVER sent to `bdgo-ai-service`.
3. **Platform Secret Storage Matrix:**
   - **Web / PWA (`apps/web`):** Support `storagePolicy: 'session'` (`sessionStorage`, cleared on tab close) or `'local'` (`localStorage` isolated under `gardenos:ai-secrets`, optionally encrypted with the user's passphrase via WebCrypto AES-GCM).
   - **iOS / macOS (`apps/ios`, `apps/macos`):** Apple Keychain (`kSecAttrAccessibleWhenUnlockedThisDeviceOnly`).
   - **Android (`apps/android`):** Android Keystore + EncryptedSharedPreferences / DataStore.
   - **Windows / Linux (`apps/windows`, `apps/linux`):** OS Credential Manager / Secret Service (`keyring` crate).
4. **Browser CORS Handling (Web/PWA):**
   - **OpenAI, Google AI (Gemini), OpenRouter, Ollama (with `OLLAMA_ORIGINS`):** Direct browser `fetch` is supported.
   - **Anthropic:** Direct browser requests require `anthropic-dangerous-direct-browser-access: true` header; display a clear security notice in Settings when enabled on Web.
   - If a custom endpoint blocks CORS, surface a clear `cors_blocked` error suggesting either enabling CORS on the local server (e.g., Ollama), using a native GardenOS desktop/mobile app, or switching to Option 1 (`bdgo-ai-service`).

---

## 4. Settings UI Layout (`/settings/ai`)

1. **Header & Master Toggle:** Enable/Disable AI Assistant (mirrors `settings.state.features.ai`).
2. **Mode Selector (2-Card Radio Group):**
   - **Card A — Built-in `bdgo-ai-service` (Recommended):**
     - Shows Nostr connection status, remaining credit balance & daily free requests (`GET /v1/billing/balance`), logical tier selector (`Fast` / `Balanced` / `Reasoning`), `Zero Retention` toggle, and quick link to top up credits (Lightning / Bank QR).
   - **Card B — Custom Provider (BYOK):**
     - Provider preset dropdown (`OpenAI`, `Anthropic (Claude)`, `Google AI (Gemini)`, `OpenRouter`, `Ollama (Local)`, `Custom OpenAI-Compatible`).
     - Masked API key input with Show/Hide toggle, Clear Key button, and Storage Policy selector (`This device` vs `This session only`).
     - Base URL input (auto-filled by preset, editable) and Model selector (preset suggestions + custom model input).
     - **"Test Connection"** button that sends a minimal 1-token ping and displays latency + status (`Connected`, `Invalid API Key`, `CORS Blocked`, `Unreachable`).
3. **Privacy & Tool Permissions Section:**
   - Toggle: *Allow AI to read local farm data & run simulator* (`allowLocalReadTools`).
   - Toggle: *Allow AI to propose farm actions (always requires confirmation)* (`allowProposeWriteTools`).
   - Info banner reminding users that custom API keys never leave their device.
