import { browser } from '$app/environment';
import type { CustomAiProvider } from './settings.svelte';

/**
 * Strictly device-local secret store for Custom AI Provider (BYOK) API keys.
 *
 * Security invariants (docs/ai/provider-settings.md):
 * - Stored ONLY in `gardenos:ai-secrets` inside `localStorage` or `sessionStorage`
 *   according to `settings.value.ai.custom.storagePolicy`.
 * - NEVER stored in `Settings.ai`, NEVER synced to Nostr relays, NEVER exported in backups,
 *   and NEVER forwarded to `bdgo-ai-service`.
 */

const SECRETS_STORAGE_KEY = 'gardenos:ai-secrets';

export type SecretStoragePolicy = 'local' | 'session';

export interface CustomProviderPreset {
	id: CustomAiProvider;
	label: string;
	defaultBaseUrl: string;
	defaultModel: string;
	suggestedModels: string[];
	requiresKey: boolean;
	keyPlaceholder: string;
	note: string;
	corsNotice?: string;
}

export const CUSTOM_PROVIDER_PRESETS: Record<CustomAiProvider, CustomProviderPreset> = {
	openai: {
		id: 'openai',
		label: 'OpenAI',
		defaultBaseUrl: 'https://api.openai.com/v1',
		defaultModel: 'gpt-4o-mini',
		suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'o4-mini'],
		requiresKey: true,
		keyPlaceholder: 'sk-...',
		note: 'OpenAI-compatible Chat Completions API'
	},
	anthropic: {
		id: 'anthropic',
		label: 'Anthropic (Claude)',
		defaultBaseUrl: 'https://api.anthropic.com/v1',
		defaultModel: 'claude-sonnet-4-20250514',
		suggestedModels: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
		requiresKey: true,
		keyPlaceholder: 'sk-ant-...',
		note: 'Native Anthropic Messages API',
		corsNotice:
			'Direct browser calls to Anthropic send the `anthropic-dangerous-direct-browser-access: true` header. Your key stays strictly on this device.'
	},
	gemini: {
		id: 'gemini',
		label: 'Google AI (Gemini)',
		defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
		defaultModel: 'gemini-2.5-flash',
		suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
		requiresKey: true,
		keyPlaceholder: 'AIza...',
		note: 'Google Gemini OpenAI-compatible endpoint'
	},
	openrouter: {
		id: 'openrouter',
		label: 'OpenRouter',
		defaultBaseUrl: 'https://openrouter.ai/api/v1',
		defaultModel: 'google/gemini-2.5-flash',
		suggestedModels: [
			'google/gemini-2.5-flash',
			'anthropic/claude-sonnet-4',
			'openai/gpt-4o-mini'
		],
		requiresKey: true,
		keyPlaceholder: 'sk-or-...',
		note: 'Multi-model router with single API key'
	},
	ollama: {
		id: 'ollama',
		label: 'Ollama (Local / LAN)',
		defaultBaseUrl: 'http://localhost:11434/v1',
		defaultModel: 'qwen2.5:7b',
		suggestedModels: ['qwen2.5:7b', 'llama3.2:latest', 'gemma3:4b'],
		requiresKey: false,
		keyPlaceholder: 'Optional (leave blank for local Ollama)',
		note: 'Fully offline / LAN private inference. Set OLLAMA_ORIGINS=* if CORS is blocked.'
	},
	custom_openai: {
		id: 'custom_openai',
		label: 'Custom OpenAI-Compatible',
		defaultBaseUrl: '',
		defaultModel: '',
		suggestedModels: [],
		requiresKey: false,
		keyPlaceholder: 'Optional bearer token',
		note: 'LM Studio, vLLM, LiteLLM, or self-hosted gateway'
	}
};

export const CUSTOM_PROVIDER_LIST: CustomProviderPreset[] = Object.values(CUSTOM_PROVIDER_PRESETS);

type SecretsMap = Partial<Record<CustomAiProvider, string>>;

function getStorage(policy: SecretStoragePolicy): Storage | null {
	if (!browser) return null;
	try {
		return policy === 'session' ? window.sessionStorage : window.localStorage;
	} catch {
		return null;
	}
}

function readRaw(storage: Storage | null): SecretsMap {
	if (!storage) return {};
	try {
		const raw = storage.getItem(SECRETS_STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object') return {};
		const clean: SecretsMap = {};
		for (const key of Object.keys(CUSTOM_PROVIDER_PRESETS) as CustomAiProvider[]) {
			if (typeof parsed[key] === 'string' && parsed[key].trim()) {
				clean[key] = parsed[key].trim();
			}
		}
		return clean;
	} catch {
		return {};
	}
}

function writeRaw(storage: Storage | null, map: SecretsMap) {
	if (!storage) return;
	try {
		if (Object.keys(map).length === 0) {
			storage.removeItem(SECRETS_STORAGE_KEY);
		} else {
			storage.setItem(SECRETS_STORAGE_KEY, JSON.stringify(map));
		}
	} catch {
		/* ignore unavailable storage */
	}
}

class AiSecretsStore {
	keys = $state<SecretsMap>({});
	activePolicy = $state<SecretStoragePolicy>('local');

	/** Load device-local keys from the configured browser storage. */
	load(policy: SecretStoragePolicy = 'local') {
		this.activePolicy = policy;
		if (!browser) return;
		const primary = readRaw(getStorage(policy));
		// If primary is empty, check the other storage in case policy was restored after reload
		const fallbackPolicy: SecretStoragePolicy = policy === 'local' ? 'session' : 'local';
		const merged =
			Object.keys(primary).length > 0 ? primary : readRaw(getStorage(fallbackPolicy));
		this.keys = merged;
	}

	getKey(provider: CustomAiProvider): string {
		return this.keys[provider] ?? '';
	}

	hasKey(provider: CustomAiProvider): boolean {
		return Boolean(this.keys[provider]?.trim());
	}

	setKey(provider: CustomAiProvider, apiKey: string, policy: SecretStoragePolicy = this.activePolicy) {
		this.activePolicy = policy;
		const trimmed = apiKey.trim();
		const next: SecretsMap = { ...this.keys };
		if (trimmed) {
			next[provider] = trimmed;
		} else {
			delete next[provider];
		}
		this.keys = next;
		writeRaw(getStorage(policy), next);
	}

	clearKey(provider: CustomAiProvider, policy: SecretStoragePolicy = this.activePolicy) {
		this.activePolicy = policy;
		const next: SecretsMap = { ...this.keys };
		delete next[provider];
		this.keys = next;
		writeRaw(getStorage('local'), policy === 'local' ? next : readRaw(getStorage('local')));
		writeRaw(getStorage('session'), policy === 'session' ? next : readRaw(getStorage('session')));
		// Also ensure cleared from both storages for safety
		const otherPolicy: SecretStoragePolicy = policy === 'local' ? 'session' : 'local';
		const other = readRaw(getStorage(otherPolicy));
		if (provider in other) {
			delete other[provider];
			writeRaw(getStorage(otherPolicy), other);
		}
	}

	clearAll() {
		this.keys = {};
		if (!browser) return;
		try {
			window.localStorage.removeItem(SECRETS_STORAGE_KEY);
			window.sessionStorage.removeItem(SECRETS_STORAGE_KEY);
		} catch {
			/* ignore */
		}
	}

	/** Move stored keys cleanly when user switches between 'local' and 'session' storagePolicy. */
	migratePolicy(nextPolicy: SecretStoragePolicy) {
		const prevPolicy = this.activePolicy;
		this.activePolicy = nextPolicy;
		if (!browser || prevPolicy === nextPolicy) return;
		const snapshot: SecretsMap = { ...this.keys };
		writeRaw(getStorage(nextPolicy), snapshot);
		try {
			getStorage(prevPolicy)?.removeItem(SECRETS_STORAGE_KEY);
		} catch {
			/* ignore */
		}
	}
}

export const aiSecrets = new AiSecretsStore();
