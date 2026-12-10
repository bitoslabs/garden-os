import { browser } from '$app/environment';
import { applyAccent } from '$lib/utils/accents';
import {
	generateKeyPair,
	parseKey,
	encodeNpub,
	isNip07Available,
	nip07GetPublicKey,
	encryptSecretKey,
	decryptSecretKey
} from '$lib/utils/nostr';
import type { Locale } from '$lib/i18n';
import type { WeatherProviderKind } from '$lib/core/generated/WeatherProviderKind';
import type { WeatherSettings } from '$lib/core/generated/WeatherSettings';
import { mode } from 'mode-watcher';

function hexToBytes(hex: string): Uint8Array {
	const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
	const bytes = new Uint8Array(clean.length / 2);
	for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
	return bytes;
}

export interface Relay {
	url: string;
	read: boolean;
	write: boolean;
	enabled: boolean;
}

export interface Identity {
	method: 'none' | 'nip07' | 'nsec' | 'nip46' | 'npub';
	pubkey?: string;
	npub?: string;
	secretKey?: string;
	secretKeyEncrypted?: string;
	encrypted?: boolean;
	name?: string;
	picture?: string;
	about?: string;
}

export type FeatureKey =
	| 'simulator'
	| 'land'
	| 'crops'
	| 'orchards'
	| 'plantings'
	| 'harvest'
	| 'tasks'
	| 'inventory'
	| 'livestock'
	| 'assets'
	| 'irrigation'
	| 'pests'
	| 'finance'
	| 'reports'
	| 'marketplace'
	| 'knowledge'
	| 'salesPos'
	| 'packhouseTraceability'
	| 'csaSubscriptions'
	| 'crewLabor'
	| 'iotCea'
	| 'complianceGap'
	| 'coopOutgrower';

export type ScaleTierPreset = 'garden' | 'smallholder' | 'commercial' | 'enterprise';

export type FeatureFlags = Record<FeatureKey, boolean>;

export const GARDEN_DEFAULT_FEATURES: FeatureFlags = {
	// Garden core — ON by default
	simulator: true,
	land: true,
	crops: true,
	plantings: true,
	harvest: true,
	irrigation: true,
	pests: true,
	knowledge: true,
	// Farm / Commercial modules — OFF by default (enable in Settings -> Modules)
	orchards: false,
	tasks: false,
	inventory: false,
	livestock: false,
	assets: false,
	finance: false,
	reports: false,
	marketplace: false,
	// Phase 1-4 Commercial & Enterprise modules — OFF by default
	salesPos: false,
	packhouseTraceability: false,
	csaSubscriptions: false,
	crewLabor: false,
	iotCea: false,
	complianceGap: false,
	coopOutgrower: false
};

// ---- AI Assistant Settings (Zero Secrets — BYOK keys live ONLY in ai-secrets.svelte.ts) ----
export type AiMode = 'bdgo' | 'custom';
export type BdgoTier = 'fast' | 'balanced' | 'reasoning';
export type CustomAiProvider =
	'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'ollama' | 'custom_openai';

export interface AiPrivacyScopes {
	sharePlotsAndCrops: boolean;
	shareHarvests: boolean;
	shareAgronomy: boolean;
	shareLivestock: boolean;
	shareFinance: boolean;
	shareSalesCustomers: boolean;
	shareCrewCompliance: boolean;
}

export type AiPolicyPreset = 'read_only' | 'copilot_approved' | 'full_access_approved' | 'custom';

export interface AiDomainWritePermissions {
	tasksAndPlanning: boolean;
	agronomyAndPests: boolean;
	harvestAndInventory: boolean;
	livestockAndPlf: boolean;
	financeAndSales: boolean;
	crewAndCompliance: boolean;
}

export interface AiPolicySettings {
	preset: AiPolicyPreset;
	allowNavigation: boolean;
	domainWritePermissions: AiDomainWritePermissions;
	customRulesText: string;
}

export interface AiSafetySettings {
	allowLocalReadTools: boolean;
	allowProposeWriteTools: boolean;
	requireApprovalForWrites: boolean;
	showToolCallDetails: boolean;
}

export interface AiSettings {
	enabled: boolean;
	mode: AiMode;
	bdgo: {
		baseUrl: string;
		tier: BdgoTier;
		modelOverride?: string;
		zeroRetention: boolean;
		workspaceId?: string;
	};
	custom: {
		provider: CustomAiProvider;
		baseUrl: string;
		model: string;
		temperature: number;
		maxOutputTokens: number;
		storagePolicy: 'local' | 'session';
	};
	privacy: AiPrivacyScopes;
	policy: AiPolicySettings;
	safety: AiSafetySettings;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
	enabled: true,
	mode: 'bdgo',
	bdgo: {
		baseUrl: 'https://ai.bitdigo.com',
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
	privacy: {
		sharePlotsAndCrops: true,
		shareHarvests: true,
		shareAgronomy: true,
		shareLivestock: false,
		shareFinance: false,
		shareSalesCustomers: false,
		shareCrewCompliance: false
	},
	policy: {
		preset: 'copilot_approved',
		allowNavigation: true,
		domainWritePermissions: {
			tasksAndPlanning: true,
			agronomyAndPests: true,
			harvestAndInventory: true,
			livestockAndPlf: false,
			financeAndSales: true,
			crewAndCompliance: false
		},
		customRulesText: ''
	},
	safety: {
		allowLocalReadTools: true,
		allowProposeWriteTools: true,
		requireApprovalForWrites: true,
		showToolCallDetails: false
	}
};

/** Canonical provider/configuration types are generated from `garden-contract`. */
export type WeatherProvider = WeatherProviderKind;
export type { WeatherSettings };

export type SurfaceStyle =
	| 'classic'
	| 'frosted-matte'
	| 'mono-silk'
	| 'frosted'
	| 'liquid-glass'
	| 'morphism'
	| 'high-contrast';

export type FontFamily =
	| 'default'
	| 'chanthavong'
	| 'kom'
	| 'pixelify'
	| 'rainy-hearts'
	| 'system'
	| 'macos'
	| 'ios'
	| 'windows'
	| 'android';

export interface Settings {
	appearance: {
		accentKey: string;
		fontFamily: FontFamily;
		fontScale: 'sm' | 'base' | 'lg' | 'xl';
		density: 'comfortable' | 'compact';
		radius: 'sharp' | 'normal' | 'soft';
		surfaceStyle: SurfaceStyle;
	};
	identity: Identity;
	relays: Relay[];
	locale: {
		lang: Locale;
		currency: string;
		unitSystem: 'metric' | 'imperial';
		dateFormat: 'dmy' | 'mdy' | 'ymd';
	};
	notifications: {
		tasks: boolean;
		lowStock: boolean;
		pests: boolean;
		sync: boolean;
	};
	sync: {
		offlineMode: boolean;
	};
	weather: WeatherSettings;
	features: FeatureFlags;
	ai: AiSettings;
}

const STORAGE_KEY = 'gardenos:settings';

export const DEFAULT_RELAYS: Relay[] = [
	{ url: 'wss://nostr-01.yakihonne.com', read: true, write: true, enabled: true },
	{ url: 'wss://nos.lol', read: true, write: true, enabled: true },
	{ url: 'wss://relay.bitos.space', read: true, write: true, enabled: true }
];

/** Legacy defaults that were replaced because they are frequently unreachable. */
const LEGACY_DEFAULT_RELAY_URLS = new Set([
	'wss://relay.damus.io',
	'wss://nos.lol',
	'wss://relay.nostr.band'
]);

const DEFAULTS: Settings = {
	appearance: {
		accentKey: 'lime',
		fontFamily: 'default',
		fontScale: 'base',
		density: 'comfortable',
		radius: 'normal',
		surfaceStyle: 'classic'
	},
	identity: { method: 'none' },
	relays: DEFAULT_RELAYS,
	locale: { lang: 'en', currency: 'USD', unitSystem: 'metric', dateFormat: 'dmy' },
	notifications: { tasks: true, lowStock: true, pests: true, sync: true },
	sync: { offlineMode: false },
	weather: {
		provider: 'open-meteo',
		customUrl: '',
		apiKey: '',
		refreshMinutes: 20,
		showOnDashboard: true,
		iotEnabled: false,
		iotUrl: '',
		iotToken: ''
	},
	features: { ...GARDEN_DEFAULT_FEATURES },
	ai: structuredClone(DEFAULT_AI_SETTINGS)
};

function deepMerge<T>(base: T, override: any): T {
	if (!override || typeof override !== 'object') return base;
	const out: any = Array.isArray(base) ? [...(base as any)] : { ...(base as any) };
	for (const k of Object.keys(override)) {
		if (
			override[k] &&
			typeof override[k] === 'object' &&
			!Array.isArray(override[k]) &&
			out[k] &&
			typeof out[k] === 'object'
		) {
			out[k] = deepMerge(out[k], override[k]);
		} else if (override[k] !== undefined) {
			out[k] = override[k];
		}
	}
	return out as T;
}

class SettingsStore {
	state = $state<Settings>(structuredClone(DEFAULTS));

	/** Alias for reactive settings access (`settings.value` / `settings.state`). */
	get value(): Settings {
		return this.state;
	}

	get isLoggedIn(): boolean {
		return this.state.identity.method !== 'none' && !!this.state.identity.pubkey;
	}

	get npub(): string {
		const id = this.state.identity;
		return id.npub ?? (id.pubkey ? encodeNpub(id.pubkey) : '');
	}

	get locked(): boolean {
		return this.state.identity.encrypted === true && !this.state.identity.secretKey;
	}

	get lang(): Locale {
		return this.state.locale.lang;
	}

	// ---- Appearance ----
	setAccent(key: string) {
		this.state.appearance.accentKey = key;
		this.applyAppearanceForMode();
		this.saveToStorage();
	}
	setFontFamily(fontFamily: FontFamily) {
		this.state.appearance.fontFamily = fontFamily;
		this.applyAppearanceForMode();
		this.saveToStorage();
	}
	setFontScale(scale: Settings['appearance']['fontScale']) {
		this.state.appearance.fontScale = scale;
		this.applyAppearanceForMode();
		this.saveToStorage();
	}
	setDensity(density: Settings['appearance']['density']) {
		this.state.appearance.density = density;
		this.applyAppearanceForMode();
		this.saveToStorage();
	}
	setRadius(radius: Settings['appearance']['radius']) {
		this.state.appearance.radius = radius;
		this.applyAppearanceForMode();
		this.saveToStorage();
	}
	setSurfaceStyle(surfaceStyle: SurfaceStyle) {
		this.state.appearance.surfaceStyle = surfaceStyle;
		this.applyAppearanceForMode();
		this.saveToStorage();
	}

	// ---- Identity / login ----
	async loginWithNsec(nsecOrHex: string): Promise<{ ok: boolean; error?: string }> {
		const parsed = parseKey(nsecOrHex);
		if (!parsed || (parsed.type !== 'nsec' && parsed.type !== 'hex-sk')) {
			if (/^[0-9a-fA-F]{64}$/.test(nsecOrHex.trim())) {
				const { getPublicKey } = await import('nostr-tools/pure');
				const skHex = nsecOrHex.trim().toLowerCase();
				const skBytes = hexToBytes(skHex);
				this.state.identity = {
					method: 'nsec',
					secretKey: skHex,
					pubkey: getPublicKey(skBytes)
				};
				this.state.identity.npub = encodeNpub(this.state.identity.pubkey!);
				this.saveToStorage();
				return { ok: true };
			}
			return { ok: false, error: 'Invalid nsec / private key' };
		}
		this.state.identity = {
			method: 'nsec',
			pubkey: parsed.pubkey,
			secretKey: parsed.secretKey,
			npub: encodeNpub(parsed.pubkey)
		};
		this.saveToStorage();
		return { ok: true };
	}

	async loginWithNpub(npubOrHex: string): Promise<{ ok: boolean; error?: string }> {
		const parsed = parseKey(npubOrHex);
		if (!parsed) return { ok: false, error: 'Invalid npub / public key' };
		this.state.identity = {
			method: 'npub',
			pubkey: parsed.pubkey,
			npub: encodeNpub(parsed.pubkey)
		};
		this.saveToStorage();
		return { ok: true };
	}

	async loginWithExtension(): Promise<{ ok: boolean; error?: string }> {
		if (!isNip07Available()) {
			return { ok: false, error: 'No NIP-07 extension detected. Install nos2x / Alby.' };
		}
		try {
			const pubkey = await nip07GetPublicKey();
			this.state.identity = { method: 'nip07', pubkey, npub: encodeNpub(pubkey) };
			this.saveToStorage();
			return { ok: true };
		} catch (e: any) {
			return { ok: false, error: e?.message ?? 'Extension rejected the request' };
		}
	}

	/** Commit an externally-resolved identity (e.g. NIP-46 remote signer). */
	setIdentity(identity: Identity) {
		this.state.identity = identity;
		this.saveToStorage();
	}

	generateNewIdentity() {
		const kp = generateKeyPair();
		this.state.identity = {
			method: 'nsec',
			pubkey: kp.pubkey,
			secretKey: kp.secretKey,
			npub: kp.npub
		};
		this.saveToStorage();
		return kp;
	}

	updateProfile(patch: Partial<Identity>) {
		this.state.identity = { ...this.state.identity, ...patch };
		this.saveToStorage();
	}

	logout() {
		this.state.identity = { method: 'none' };
		this.saveToStorage();
	}

	// ---- Passphrase lock (NIP-49 encrypt-at-rest) ----
	async setPassphrase(password: string): Promise<{ ok: boolean; error?: string }> {
		const sk = this.state.identity.secretKey;
		if (!sk) return { ok: false, error: 'No private key loaded' };
		if (!password) return { ok: false, error: 'Enter a passphrase' };
		try {
			this.state.identity.secretKeyEncrypted = await encryptSecretKey(sk, password);
			this.state.identity.encrypted = true;
			this.saveToStorage();
			return { ok: true };
		} catch (e: any) {
			return { ok: false, error: e?.message ?? 'Encryption failed' };
		}
	}
	async unlock(password: string): Promise<{ ok: boolean; error?: string }> {
		const enc = this.state.identity.secretKeyEncrypted;
		if (!enc) return { ok: false, error: 'No encrypted key' };
		try {
			this.state.identity.secretKey = await decryptSecretKey(enc, password);
			return { ok: true };
		} catch {
			return { ok: false, error: 'Wrong passphrase' };
		}
	}
	lock() {
		if (this.state.identity.encrypted) this.state.identity.secretKey = undefined;
	}
	disableEncryption() {
		this.state.identity.encrypted = false;
		this.state.identity.secretKeyEncrypted = undefined;
		this.saveToStorage();
	}

	// ---- Relays ----
	addRelay(url: string) {
		const u = url.trim();
		if (!u || this.state.relays.some((r) => r.url === u)) return;
		this.state.relays.push({ url: u, read: true, write: true, enabled: true });
		this.saveToStorage();
	}
	updateRelay(url: string, patch: Partial<Relay>) {
		const i = this.state.relays.findIndex((r) => r.url === url);
		if (i !== -1) this.state.relays[i] = { ...this.state.relays[i], ...patch };
		this.saveToStorage();
	}
	removeRelay(url: string) {
		this.state.relays = this.state.relays.filter((r) => r.url !== url);
		this.saveToStorage();
	}

	// ---- Locale / notifications / sync ----
	setLocale(patch: Partial<Settings['locale']>) {
		this.state.locale = { ...this.state.locale, ...patch };
		this.saveToStorage();
	}
	setNotifications(patch: Partial<Settings['notifications']>) {
		this.state.notifications = { ...this.state.notifications, ...patch };
		this.saveToStorage();
	}
	toggleOfflineMode() {
		this.state.sync.offlineMode = !this.state.sync.offlineMode;
		this.saveToStorage();
	}

	// ---- Weather & IoT ----
	setWeather(patch: Partial<WeatherSettings>) {
		this.state.weather = { ...this.state.weather, ...patch };
		this.saveToStorage();
	}

	// ---- AI Assistant (non-secret preferences only) ----
	setAi(patch: Partial<AiSettings>) {
		this.state.ai = { ...this.state.ai, ...patch };
		this.state.ai.safety.requireApprovalForWrites = true;
		this.saveToStorage();
	}
	setAiBdgo(patch: Partial<AiSettings['bdgo']>) {
		this.state.ai = {
			...this.state.ai,
			bdgo: { ...this.state.ai.bdgo, ...patch }
		};
		this.saveToStorage();
	}
	setAiCustom(patch: Partial<AiSettings['custom']>) {
		this.state.ai = {
			...this.state.ai,
			custom: { ...this.state.ai.custom, ...patch }
		};
		this.saveToStorage();
	}
	setAiPrivacy(patch: Partial<AiPrivacyScopes>) {
		this.state.ai = {
			...this.state.ai,
			privacy: { ...this.state.ai.privacy, ...patch },
			policy: { ...this.state.ai.policy, preset: 'custom' }
		};
		this.saveToStorage();
	}
	setAiPolicy(patch: Partial<AiPolicySettings>) {
		this.state.ai = {
			...this.state.ai,
			policy: { ...this.state.ai.policy, ...patch }
		};
		this.saveToStorage();
	}
	setAiDomainPermissions(patch: Partial<AiDomainWritePermissions>) {
		this.state.ai = {
			...this.state.ai,
			policy: {
				...this.state.ai.policy,
				preset: 'custom',
				domainWritePermissions: {
					...this.state.ai.policy.domainWritePermissions,
					...patch
				}
			}
		};
		this.saveToStorage();
	}
	applyAiPolicyPreset(preset: Exclude<AiPolicyPreset, 'custom'>) {
		if (preset === 'read_only') {
			this.state.ai = {
				...this.state.ai,
				privacy: {
					sharePlotsAndCrops: true,
					shareHarvests: true,
					shareAgronomy: true,
					shareLivestock: false,
					shareFinance: false,
					shareSalesCustomers: false,
					shareCrewCompliance: false
				},
				policy: {
					...this.state.ai.policy,
					preset: 'read_only',
					allowNavigation: true,
					domainWritePermissions: {
						tasksAndPlanning: false,
						agronomyAndPests: false,
						harvestAndInventory: false,
						livestockAndPlf: false,
						financeAndSales: false,
						crewAndCompliance: false
					}
				},
				safety: {
					...this.state.ai.safety,
					allowLocalReadTools: true,
					allowProposeWriteTools: false,
					requireApprovalForWrites: true
				}
			};
		} else if (preset === 'copilot_approved') {
			this.state.ai = {
				...this.state.ai,
				privacy: {
					sharePlotsAndCrops: true,
					shareHarvests: true,
					shareAgronomy: true,
					shareLivestock: false,
					shareFinance: false,
					shareSalesCustomers: false,
					shareCrewCompliance: false
				},
				policy: {
					...this.state.ai.policy,
					preset: 'copilot_approved',
					allowNavigation: true,
					domainWritePermissions: {
						tasksAndPlanning: true,
						agronomyAndPests: true,
						harvestAndInventory: true,
						livestockAndPlf: false,
						financeAndSales: true,
						crewAndCompliance: false
					}
				},
				safety: {
					...this.state.ai.safety,
					allowLocalReadTools: true,
					allowProposeWriteTools: true,
					requireApprovalForWrites: true
				}
			};
		} else {
			// full_access_approved
			this.state.ai = {
				...this.state.ai,
				privacy: {
					sharePlotsAndCrops: true,
					shareHarvests: true,
					shareAgronomy: true,
					shareLivestock: true,
					shareFinance: true,
					shareSalesCustomers: true,
					shareCrewCompliance: true
				},
				policy: {
					...this.state.ai.policy,
					preset: 'full_access_approved',
					allowNavigation: true,
					domainWritePermissions: {
						tasksAndPlanning: true,
						agronomyAndPests: true,
						harvestAndInventory: true,
						livestockAndPlf: true,
						financeAndSales: true,
						crewAndCompliance: true
					}
				},
				safety: {
					...this.state.ai.safety,
					allowLocalReadTools: true,
					allowProposeWriteTools: true,
					requireApprovalForWrites: true
				}
			};
		}
		this.saveToStorage();
	}
	setAiSafety(patch: Partial<AiSafetySettings>) {
		this.state.ai = {
			...this.state.ai,
			safety: {
				...this.state.ai.safety,
				...patch,
				// Non-negotiable invariant: AI writes always require explicit user confirmation
				requireApprovalForWrites: true
			}
		};
		this.saveToStorage();
	}

	// ---- Persistence helpers ----
	loadFromStorage() {
		if (!browser) return;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return;
			const saved = JSON.parse(raw) as Partial<Settings>;
			const merged = deepMerge(structuredClone(DEFAULTS), saved);
			// Migrate devices still on the old default relay set.
			const relays = merged.relays ?? [];
			if (
				relays.length === LEGACY_DEFAULT_RELAY_URLS.size &&
				relays.every((relay) => LEGACY_DEFAULT_RELAY_URLS.has(relay.url))
			) {
				merged.relays = structuredClone(DEFAULT_RELAYS);
			}
			this.state = merged;
			if (this.state.ai?.bdgo?.baseUrl === 'https://ai.bitdigo.example') {
				this.state.ai.bdgo.baseUrl = 'https://ai.bitdigo.com';
			}
		} catch {
			/* ignore corrupt storage */
		}
	}

	saveToStorage() {
		if (!browser) return;
		try {
			const toSave = JSON.parse(JSON.stringify(this.state)) as Settings;
			if (toSave.identity.encrypted) delete toSave.identity.secretKey;
			localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
		} catch {
			/* ignore unavailable storage */
		}
	}

	resetAll() {
		this.state = structuredClone(DEFAULTS);
		this.saveToStorage();
	}

	isFeatureEnabled(key?: FeatureKey): boolean {
		if (!key) return true;
		return this.state.features?.[key] ?? GARDEN_DEFAULT_FEATURES[key];
	}

	setFeature(key: FeatureKey, enabled: boolean) {
		this.state.features = { ...this.state.features, [key]: enabled };
		this.saveToStorage();
	}

	applyFeaturePreset(preset: ScaleTierPreset) {
		if (preset === 'garden') {
			this.state.features = { ...GARDEN_DEFAULT_FEATURES };
		} else if (preset === 'smallholder') {
			this.state.features = {
				...GARDEN_DEFAULT_FEATURES,
				orchards: true,
				tasks: true,
				inventory: true,
				livestock: true,
				finance: true,
				marketplace: true,
				salesPos: true
			};
		} else if (preset === 'commercial') {
			this.state.features = {
				...GARDEN_DEFAULT_FEATURES,
				orchards: true,
				tasks: true,
				inventory: true,
				livestock: true,
				assets: true,
				finance: true,
				reports: true,
				marketplace: true,
				salesPos: true,
				packhouseTraceability: true,
				csaSubscriptions: true,
				crewLabor: true,
				iotCea: true,
				complianceGap: true,
				coopOutgrower: false
			};
		} else {
			this.state.features = {
				simulator: true,
				land: true,
				crops: true,
				orchards: true,
				plantings: true,
				harvest: true,
				tasks: true,
				inventory: true,
				livestock: true,
				assets: true,
				irrigation: true,
				pests: true,
				finance: true,
				reports: true,
				marketplace: true,
				knowledge: true,
				salesPos: true,
				packhouseTraceability: true,
				csaSubscriptions: true,
				crewLabor: true,
				iotCea: true,
				complianceGap: true,
				coopOutgrower: true
			};
		}
		this.saveToStorage();
	}

	/** Apply accent + font-size + density to the document for the current color mode. */
	applyAppearance(mode: 'dark' | 'light') {
		applyAccent(this.state.appearance.accentKey, mode);
		if (!browser) return;
		const scale = { sm: '14px', base: '16px', lg: '18px', xl: '20px' }[
			this.state.appearance.fontScale
		];
		const radius = { sharp: '0.125rem', normal: '0.25rem', soft: '0.5rem' }[
			this.state.appearance.radius
		];
		document.documentElement.style.fontSize = scale;
		document.documentElement.style.setProperty('--radius', radius);
		document.documentElement.dataset.density = this.state.appearance.density;
		document.documentElement.dataset.radius = this.state.appearance.radius;
		document.documentElement.dataset.surface = this.state.appearance.surfaceStyle ?? 'classic';
		document.documentElement.dataset.font = this.state.appearance.fontFamily ?? 'default';
	}

	/** Convenience: apply appearance based on the active mode-watcher state. */
	applyAppearanceForMode() {
		this.applyAppearance(mode.current === 'dark' ? 'dark' : 'light');
	}
}

export const settings = new SettingsStore();
