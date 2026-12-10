import { browser } from '$app/environment';
import type { EventTemplate } from 'nostr-tools/pure';
import { auth } from './auth.svelte';
import { settings } from './settings.svelte';

const BDGO_SESSION_KEY = 'gardenos:bdgo-session';
const BDGO_APP_ID = 'gardenos';
const CHALLENGE_KIND = 22242;
const TOKEN_SKEW_MS = 60_000;

export type BdgoConnectionState =
	| 'disconnected'
	| 'connecting'
	| 'connected'
	| 'auth-required'
	| 'offline'
	| 'error';

export interface BdgoSession {
	pubkey: string;
	accessToken: string;
	refreshToken: string;
	accessExpiresAt: number;
	refreshExpiresAt: number;
}

export interface BdgoModelInfo {
	key: string;
	id: string;
	provider: string;
	label: string;
}

export interface BdgoFreeTierInfo {
	used?: number;
	limit?: number;
	remaining?: number;
	resetsAt?: string;
}

export interface BdgoCreditPack {
	id: string;
	label?: string;
	name?: string;
	credits: string;
	prices?: {
		SAT?: string;
		LAK?: string;
		THB?: string;
	};
}

export interface BdgoPaymentMethods {
	rails: ('lightning' | 'bank_qr')[];
	lightning: {
		enabled: boolean;
		provider?: string;
		currency?: string;
	};
	bankQr: {
		enabled: boolean;
		currencies: ('LAK' | 'THB')[];
		schemes?: {
			LAK?: 'laoqr' | 'mock' | null;
			THB?: 'promptpay' | 'mock' | null;
		};
	};
}

export interface BdgoFxRates {
	source?: string;
	updatedAt?: string;
	btcPriceMinor?: {
		LAK?: string;
		THB?: string;
	};
}

export interface BdgoPaymentOrder {
	id: string;
	rail: 'lightning' | 'bank_qr' | string;
	provider?: string;
	status: 'pending' | 'paid' | 'expired' | 'failed' | 'manual_review' | string;
	currency: string;
	amountMinor: string;
	creditsToGrant: string;
	externalRef?: string | null;
	qrOrInvoice?: string | null;
	expiresAt?: string | null;
	paidAt?: string | null;
	createdAt?: string | null;
}

export interface BdgoLedgerEntry {
	id: string;
	kind?: string;
	deltaUnits: string;
	balanceAfter?: string;
	reason?: string;
	createdAt?: string;
}

export type BdgoContentPart =
	| { type: 'text'; text: string }
	| { type: 'image'; imageUrl: string; mimeType?: string };

export interface BdgoChatMessage {
	role: 'user' | 'assistant';
	content: string | BdgoContentPart[];
}

function hexToBytes(hex: string): Uint8Array {
	const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
	const bytes = new Uint8Array(clean.length / 2);
	for (let i = 0; i < bytes.length; i++) {
		bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
	}
	return bytes;
}

function normalizeUrl(raw: string): string {
	const trimmed = raw.trim().replace(/\/+$/, '');
	if (!trimmed) return '';
	try {
		const url = new URL(trimmed);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
		return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
	} catch {
		return '';
	}
}

function parseTokens(raw: unknown, now = Date.now()): Omit<BdgoSession, 'pubkey'> | null {
	if (!raw || typeof raw !== 'object') return null;
	const root = raw as Record<string, unknown>;
	const tokens =
		root.tokens && typeof root.tokens === 'object'
			? (root.tokens as Record<string, unknown>)
			: root;

	const accessToken = typeof tokens.accessToken === 'string' ? tokens.accessToken : '';
	const refreshToken = typeof tokens.refreshToken === 'string' ? tokens.refreshToken : '';
	if (!accessToken || !refreshToken) return null;

	const accessExpiresIn = Number(tokens.accessExpiresIn ?? 900);
	const refreshExpiresIn = Number(tokens.refreshExpiresIn ?? 604800);
	return {
		accessToken,
		refreshToken,
		accessExpiresAt:
			typeof tokens.accessExpiresAt === 'number'
				? tokens.accessExpiresAt
				: now + accessExpiresIn * 1000,
		refreshExpiresAt:
			typeof tokens.refreshExpiresAt === 'number'
				? tokens.refreshExpiresAt
				: now + refreshExpiresIn * 1000
	};
}

class BdgoAiClient {
	status = $state<BdgoConnectionState>('disconnected');
	lastError = $state<string | null>(null);
	models = $state<BdgoModelInfo[]>([]);
	balanceUnits = $state<string | null>(null);
	freeTier = $state<BdgoFreeTierInfo | null>(null);
	packs = $state<BdgoCreditPack[]>([]);
	paymentMethods = $state<BdgoPaymentMethods | null>(null);
	fxRates = $state<BdgoFxRates | null>(null);
	orders = $state<BdgoPaymentOrder[]>([]);
	ledger = $state<BdgoLedgerEntry[]>([]);
	topupOpen = $state(false);
	session = $state<BdgoSession | null>(null);

	private connectInFlight: Promise<boolean> | null = null;

	private loadStoredSession(pubkey: string): BdgoSession | null {
		if (!browser) return null;
		try {
			const raw = window.localStorage.getItem(BDGO_SESSION_KEY);
			if (!raw) return null;
			const parsed = JSON.parse(raw) as BdgoSession;
			if (parsed?.pubkey?.toLowerCase() !== pubkey.toLowerCase()) return null;
			return parsed;
		} catch {
			return null;
		}
	}

	private saveSession(next: BdgoSession | null) {
		this.session = next;
		if (!browser) return;
		try {
			if (!next) {
				window.localStorage.removeItem(BDGO_SESSION_KEY);
			} else {
				window.localStorage.setItem(BDGO_SESSION_KEY, JSON.stringify(next));
			}
		} catch {
			/* ignore */
		}
	}

	private canSignNostr(): boolean {
		const id = settings.value.identity;
		if (id.method === 'nip07' && id.pubkey) return true;
		if (id.method === 'nip46' && id.pubkey) return true;
		if (id.method === 'nsec' && id.pubkey && id.secretKey) return true;
		return false;
	}

	private async signTemplate(template: EventTemplate) {
		if (!this.canSignNostr()) {
			throw new Error(
				'No Nostr signing key available (connect NIP-07, NIP-46, or unlocked nsec in Settings → Account).'
			);
		}
		return await auth.signEvent(template);
	}

	private headers(token?: string, hasBody = false): Record<string, string> {
		const h: Record<string, string> = {
			Accept: 'application/json',
			'X-App-Id': BDGO_APP_ID
		};
		if (hasBody) h['Content-Type'] = 'application/json';
		if (token) h['Authorization'] = `Bearer ${token}`;
		const ws = settings.value.ai.bdgo.workspaceId?.trim();
		if (ws) h['X-Workspace-Id'] = ws;
		return h;
	}

	async ensureSession(): Promise<BdgoSession> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');

		const pubkey = settings.value.identity.pubkey;
		if (!pubkey || !this.canSignNostr()) {
			this.status = 'auth-required';
			throw new Error('Sign in with Nostr (NIP-07 or unlocked nsec) in Settings → Account.');
		}

		const current = this.session ?? this.loadStoredSession(pubkey);
		if (current && current.accessExpiresAt - TOKEN_SKEW_MS > Date.now()) {
			this.session = current;
			return current;
		}

		if (current && current.refreshExpiresAt > Date.now()) {
			try {
				const res = await fetch(`${baseUrl}/v1/auth/refresh`, {
					method: 'POST',
					headers: this.headers(undefined, true),
					body: JSON.stringify({ refreshToken: current.refreshToken }),
					credentials: 'omit',
					cache: 'no-store'
				});
				if (res.ok) {
					const tokens = parseTokens(await res.json());
					if (tokens) {
						const refreshed: BdgoSession = { ...tokens, pubkey: pubkey.toLowerCase() };
						this.saveSession(refreshed);
						return refreshed;
					}
				}
			} catch {
				/* fall through to fresh challenge login */
			}
		}

		// Challenge + NIP-42/22242 Verify (same as bdgo-os)
		const challengeRes = await fetch(`${baseUrl}/v1/auth/challenge`, {
			method: 'POST',
			headers: this.headers(undefined, true),
			body: JSON.stringify({ pubkey, appId: BDGO_APP_ID }),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!challengeRes.ok) throw new Error(`Auth challenge failed (HTTP ${challengeRes.status})`);
		const challengeData = (await challengeRes.json()) as Record<string, unknown>;
		const challenge = String(
			challengeData.challenge ?? challengeData.nonce ?? challengeData.challengeId ?? ''
		);
		if (!challenge) throw new Error('Missing challenge from bdgo-ai-service');

		const domain = new URL(baseUrl).host;
		const event = await this.signTemplate({
			kind: CHALLENGE_KIND,
			created_at: Math.floor(Date.now() / 1000),
			tags: [
				['challenge', challenge],
				['domain', domain]
			],
			content: ''
		});

		const verifyRes = await fetch(`${baseUrl}/v1/auth/verify`, {
			method: 'POST',
			headers: this.headers(undefined, true),
			body: JSON.stringify({ event, challenge, appId: BDGO_APP_ID, domain }),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!verifyRes.ok) throw new Error(`Auth verify failed (HTTP ${verifyRes.status})`);
		const verifyPayload = (await verifyRes.json()) as Record<string, unknown>;
		const tokens = parseTokens(verifyPayload);
		if (!tokens) throw new Error('Invalid tokens returned by bdgo-ai-service');

		// Capture initial balance & daily freeTier returned directly by /v1/auth/verify
		const userObj = verifyPayload.user as Record<string, unknown> | undefined;
		if (userObj) {
			if (userObj.balanceUnits !== undefined) this.balanceUnits = String(userObj.balanceUnits);
			if (userObj.freeTier && typeof userObj.freeTier === 'object') {
				this.freeTier = userObj.freeTier as BdgoFreeTierInfo;
			}
		}

		const next: BdgoSession = { ...tokens, pubkey: pubkey.toLowerCase() };
		this.saveSession(next);
		return next;
	}

	/** Auto-connect silently on startup / drawer open when mode === 'bdgo' and user has Nostr key. */
	async autoConnect(force = false): Promise<boolean> {
		if (!browser) return false;
		const ai = settings.value.ai;
		if (!ai.enabled || ai.mode !== 'bdgo') return false;

		// Never spam network requests if user has no Nostr signing key
		if (!this.canSignNostr()) {
			this.status = 'auth-required';
			this.lastError =
				'Connect a Nostr identity (NIP-07, NIP-46, or unlocked nsec) in Settings → Account to use bdgo-ai-service.';
			return false;
		}

		// Prevent repeated auto-connect loops unless explicitly forced by user click
		if (!force && (this.status === 'connected' || this.status === 'offline' || this.status === 'error')) {
			return this.status === 'connected';
		}
		if (this.connectInFlight) return this.connectInFlight;

		this.connectInFlight = (async () => {
			const baseUrl = normalizeUrl(ai.bdgo.baseUrl);
			if (!baseUrl) {
				this.status = 'error';
				this.lastError = 'Invalid bdgo-ai-service URL';
				return false;
			}

			this.status = 'connecting';
			this.lastError = null;

			try {
				// 1. Lightweight /health probe
				const healthRes = await fetch(`${baseUrl}/health`, {
					method: 'GET',
					credentials: 'omit',
					cache: 'no-store'
				});
				if (!healthRes.ok) {
					this.status = 'offline';
					this.lastError = `Service health check returned HTTP ${healthRes.status}`;
					return false;
				}

				// 2. Nostr challenge/JWT session
				const sess = await this.ensureSession();

				// 3. Fetch available models & credit balance in parallel
				const [modelsRes, balRes] = await Promise.allSettled([
					fetch(`${baseUrl}/v1/ai/models`, {
						method: 'GET',
						headers: this.headers(sess.accessToken),
						credentials: 'omit',
						cache: 'no-store'
					}),
					fetch(`${baseUrl}/v1/billing/balance`, {
						method: 'GET',
						headers: this.headers(sess.accessToken),
						credentials: 'omit',
						cache: 'no-store'
					})
				]);

				if (modelsRes.status === 'fulfilled' && modelsRes.value.ok) {
					const data = (await modelsRes.value.json()) as { models?: BdgoModelInfo[] };
					if (Array.isArray(data?.models)) this.models = data.models;
				}
				if (balRes.status === 'fulfilled' && balRes.value.ok) {
					const b = (await balRes.value.json()) as Record<string, unknown>;
					const acct = (b.account as Record<string, unknown>) ?? b;
					const units = acct.balanceUnits ?? b.balanceUnits ?? b.balance;
					if (units !== undefined) this.balanceUnits = String(units);
					if (b.freeTier && typeof b.freeTier === 'object') {
						this.freeTier = b.freeTier as BdgoFreeTierInfo;
					}
					if (Array.isArray(b.ledger)) {
						this.ledger = b.ledger as BdgoLedgerEntry[];
					}
				}

				this.status = 'connected';
				this.lastError = null;
				return true;
			} catch (err) {
				const msg = err instanceof Error ? err.message : 'bdgo-ai-service unreachable';
				this.lastError = msg;
				this.status = msg.toLowerCase().includes('nostr') ? 'auth-required' : 'offline';
				return false;
			} finally {
				this.connectInFlight = null;
			}
		})();

		return this.connectInFlight;
	}

	disconnect() {
		this.saveSession(null);
		this.models = [];
		this.balanceUnits = null;
		this.freeTier = null;
		this.orders = [];
		this.ledger = [];
		this.status = 'disconnected';
		this.lastError = null;
	}

	openTopup() {
		this.topupOpen = true;
	}

	/** Refresh /v1/billing/balance (balanceUnits, freeTier, ledger). */
	async refreshBalance(): Promise<string | null> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/balance`, {
			method: 'GET',
			headers: this.headers(sess.accessToken),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) throw new Error(`Balance check failed (HTTP ${res.status})`);
		const b = (await res.json()) as Record<string, unknown>;
		const acct = (b.account as Record<string, unknown>) ?? b;
		const units = acct.balanceUnits ?? b.balanceUnits ?? b.balance;
		if (units !== undefined) this.balanceUnits = String(units);
		if (b.freeTier && typeof b.freeTier === 'object') {
			this.freeTier = b.freeTier as BdgoFreeTierInfo;
		}
		if (Array.isArray(b.ledger)) {
			this.ledger = b.ledger as BdgoLedgerEntry[];
		}
		return this.balanceUnits;
	}

	/** Fetch enabled payment rails & currencies from /v1/billing/payment-methods. */
	async fetchPaymentMethods(): Promise<BdgoPaymentMethods | null> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/payment-methods`, {
			method: 'GET',
			headers: this.headers(sess.accessToken),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) return this.paymentMethods;
		const data = (await res.json()) as { paymentMethods?: BdgoPaymentMethods };
		if (data.paymentMethods) this.paymentMethods = data.paymentMethods;
		return this.paymentMethods;
	}

	/** Fetch available credit packs, enabled payment methods & live FX rates from /v1/billing/packs. */
	async fetchPacks(): Promise<{
		packs: BdgoCreditPack[];
		paymentMethods: BdgoPaymentMethods | null;
		fx: BdgoFxRates | null;
	}> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/packs`, {
			method: 'GET',
			headers: this.headers(sess.accessToken),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) throw new Error(`Failed to load credit packs (HTTP ${res.status})`);
		const data = (await res.json()) as {
			packs?: BdgoCreditPack[];
			paymentMethods?: BdgoPaymentMethods;
			fx?: BdgoFxRates;
		};
		if (Array.isArray(data.packs)) this.packs = data.packs;
		if (data.paymentMethods) this.paymentMethods = data.paymentMethods;
		if (data.fx) this.fxRates = data.fx;
		return { packs: this.packs, paymentMethods: this.paymentMethods, fx: this.fxRates };
	}

	/** Create a Bitcoin Lightning top-up order (BOLT11 invoice). */
	async createLightningTopup(opts: {
		packId?: string;
		amountSats?: number;
	}): Promise<{ order: BdgoPaymentOrder; invoice: string; provider: string }> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/topup/lightning`, {
			method: 'POST',
			headers: this.headers(sess.accessToken, true),
			body: JSON.stringify(opts),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) {
			const txt = await res.text().catch(() => '');
			throw new Error(txt || `Lightning invoice failed (HTTP ${res.status})`);
		}
		const data = (await res.json()) as {
			order: BdgoPaymentOrder;
			invoice: string;
			provider: string;
		};
		return data;
	}

	/** Create a Bank QR (LAK LaoQR / THB PromptPay) top-up order. */
	async createBankQrTopup(opts: {
		currency: 'LAK' | 'THB';
		packId?: string;
		amountMinor?: number;
	}): Promise<{ order: BdgoPaymentOrder; qrString: string; provider: string }> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/topup/bank-qr`, {
			method: 'POST',
			headers: this.headers(sess.accessToken, true),
			body: JSON.stringify(opts),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) {
			const txt = await res.text().catch(() => '');
			throw new Error(txt || `Bank QR order failed (HTTP ${res.status})`);
		}
		const data = (await res.json()) as {
			order: BdgoPaymentOrder;
			qrString: string;
			provider: string;
		};
		return data;
	}

	/** Check live payment status for an order (also polls Lightning provider). */
	async checkOrder(orderId: string): Promise<BdgoPaymentOrder> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/orders/${encodeURIComponent(orderId)}`, {
			method: 'GET',
			headers: this.headers(sess.accessToken),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) throw new Error(`Order status check failed (HTTP ${res.status})`);
		const data = (await res.json()) as { order: BdgoPaymentOrder };
		if (data.order?.status === 'paid') {
			void this.refreshBalance();
		}
		return data.order;
	}

	/** Upload a bank transfer slip image (data:image/...) for instant verification. */
	async uploadOrderSlip(
		orderId: string,
		imageDataUrl: string
	): Promise<{ status: string; autoApproved: boolean; verification?: { reason?: string } }> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/orders/${encodeURIComponent(orderId)}/slip`, {
			method: 'POST',
			headers: this.headers(sess.accessToken, true),
			body: JSON.stringify({ imageDataUrl }),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) {
			const txt = await res.text().catch(() => '');
			throw new Error(txt || `Slip verification failed (HTTP ${res.status})`);
		}
		const data = (await res.json()) as {
			status: string;
			autoApproved: boolean;
			verification?: { reason?: string };
		};
		if (data.status === 'paid' || data.autoApproved) {
			void this.refreshBalance();
		}
		return data;
	}

	/** Fetch recent top-up payment orders. */
	async fetchOrders(): Promise<BdgoPaymentOrder[]> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const res = await fetch(`${baseUrl}/v1/billing/orders`, {
			method: 'GET',
			headers: this.headers(sess.accessToken),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) throw new Error(`Failed to load orders (HTTP ${res.status})`);
		const data = (await res.json()) as { orders?: BdgoPaymentOrder[] };
		if (Array.isArray(data.orders)) this.orders = data.orders;
		return this.orders;
	}

	/** Call /v1/ai/transcribe for Lao/Thai/English voice-to-text. */
	async transcribe(params: {
		audioBase64: string;
		mimeType: string;
		fileName?: string;
	}): Promise<string> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');
		const sess = await this.ensureSession();
		const lang = settings.value.locale.lang === 'lo' ? 'lo' : 'en';

		const res = await fetch(`${baseUrl}/v1/ai/transcribe`, {
			method: 'POST',
			headers: this.headers(sess.accessToken, true),
			body: JSON.stringify({
				audioBase64: params.audioBase64,
				mimeType: params.mimeType,
				fileName: params.fileName ?? 'voice.webm',
				lang
			}),
			credentials: 'omit',
			cache: 'no-store'
		});
		if (!res.ok) throw new Error(`Transcribe failed (HTTP ${res.status})`);
		const data = (await res.json()) as Record<string, unknown>;
		return String(data?.text ?? data?.transcript ?? '').trim();
	}

	/** Call /v1/ai/chat with live SSE token streaming (and JSON fallback). */
	async chat(params: {
		context: string;
		messages: BdgoChatMessage[];
		onDelta?: (delta: string, fullText: string) => void;
		signal?: AbortSignal;
	}): Promise<string> {
		const baseUrl = normalizeUrl(settings.value.ai.bdgo.baseUrl);
		if (!baseUrl) throw new Error('Invalid bdgo-ai-service URL');

		const sess = await this.ensureSession();
		const bdgo = settings.value.ai.bdgo;
		const lang = settings.value.locale.lang === 'lo' ? 'lo' : 'en';

		const res = await fetch(`${baseUrl}/v1/ai/chat`, {
			method: 'POST',
			headers: {
				...this.headers(sess.accessToken, true),
				Accept: 'text/event-stream, application/json'
			},
			body: JSON.stringify({
				tier: bdgo.tier,
				model: bdgo.modelOverride || undefined,
				lang,
				zeroRetention: bdgo.zeroRetention,
				context: params.context.slice(0, 8000),
				messages: params.messages
			}),
			credentials: 'omit',
			cache: 'no-store',
			signal: params.signal
		});

		if (res.status === 401) {
			this.saveSession(null);
			throw new Error('bdgo-ai-service session expired');
		}
		if (res.status === 402) {
			this.openTopup();
			throw new Error('Daily free requests used — add AI credits to continue (HTTP 402).');
		}
		if (!res.ok) {
			throw new Error(`bdgo-ai-service HTTP ${res.status}`);
		}

		// Sync free-tier response headers if present
		const ftLimit = res.headers.get('x-ai-free-tier-limit');
		const ftRem = res.headers.get('x-ai-free-tier-remaining');
		const ftReset = res.headers.get('x-ai-free-tier-resets-at');
		if (ftLimit !== null && ftRem !== null) {
			const limitNum = Number(ftLimit);
			const remNum = Number(ftRem);
			this.freeTier = {
				limit: Number.isFinite(limitNum) ? limitNum : undefined,
				remaining: Number.isFinite(remNum) ? remNum : undefined,
				used:
					Number.isFinite(limitNum) && Number.isFinite(remNum)
						? Math.max(0, limitNum - remNum)
						: undefined,
				resetsAt: ftReset ?? this.freeTier?.resetsAt
			};
		}

		this.status = 'connected';
		const ctype = (res.headers.get('content-type') ?? '').toLowerCase();

		if (ctype.includes('text/event-stream') && res.body) {
			const reader = res.body.getReader();
			const decoder = new TextDecoder();
			let buffer = '';
			let fullText = '';

			while (true) {
				if (params.signal?.aborted) {
					try {
						await reader.cancel();
					} catch {
						/* ignore cancellation failure */
					}
					throw new DOMException('Aborted', 'AbortError');
				}
				const { value, done } = await reader.read();
				if (done) break;
				buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

				let boundary = buffer.indexOf('\n\n');
				while (boundary !== -1) {
					const block = buffer.slice(0, boundary);
					buffer = buffer.slice(boundary + 2);
					let eventName = 'message';
					const dataLines: string[] = [];
					for (const line of block.split('\n')) {
						if (line.startsWith('event:')) eventName = line.slice(6).trim();
						else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
					}
					const rawData = dataLines.join('\n');
					if (rawData) {
						try {
							const parsed = JSON.parse(rawData) as Record<string, unknown>;
							if (eventName === 'delta') {
								const chunk =
									typeof parsed.text === 'string'
										? parsed.text
										: typeof parsed.delta === 'string'
											? parsed.delta
											: '';
								fullText += chunk;
								if (chunk) params.onDelta?.(chunk, fullText);
							} else if (eventName === 'usage') {
								if (parsed.balanceUnits !== undefined) {
									this.balanceUnits = String(parsed.balanceUnits);
								}
								if (parsed.freeTier && typeof parsed.freeTier === 'object') {
									this.freeTier = parsed.freeTier as BdgoFreeTierInfo;
								}
							} else if (eventName === 'error') {
								throw new Error(String(parsed.message ?? 'AI stream error'));
							}
						} catch (e) {
							if (eventName === 'error') throw e;
						}
					}
					boundary = buffer.indexOf('\n\n');
				}
			}

			void this.refreshBalance().catch(() => undefined);
			return fullText.trim() || 'Received response from GardenOS AI.';
		}

		const data = (await res.json()) as Record<string, unknown>;
		const choices = data?.choices as Array<{ message?: { content?: string } }> | undefined;
		const reply = String(
			data?.reply ??
				data?.content ??
				choices?.[0]?.message?.content ??
				'Received response from GardenOS AI.'
		);
		if (reply) params.onDelta?.(reply, reply);
		void this.refreshBalance().catch(() => undefined);
		return reply;
	}
}

export const bdgoAi = new BdgoAiClient();
