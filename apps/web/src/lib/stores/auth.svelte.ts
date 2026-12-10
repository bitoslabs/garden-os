/**
 * Canonical auth/session store for GardenOS web.
 *
 * Mirrors the cross-platform contract in `garden-contract::AuthSnapshot` and the
 * login options offered by the bnos-svelte client:
 *
 *  - NIP-07 browser extension
 *  - local `nsec` / hex private key
 *  - read-only `npub`
 *  - NIP-46 remote signer (bunker URL or `nostrconnect://`)
 *  - create-account (generate → back up → sign in)
 *
 * The persisted identity lives in `settings.state.identity`; this store owns the
 * non-serializable NIP-46 signer lifecycle and the derived auth snapshot.
 */
import { browser } from '$app/environment';
import { finalizeEvent, type EventTemplate } from 'nostr-tools/pure';
import { getConversationKey, v2 as nip44v2 } from 'nostr-tools/nip44';
import type { Event } from 'nostr-tools/core';
import { SimplePool } from 'nostr-tools/pool';
import type { AuthSnapshot } from '$lib/core/generated/AuthSnapshot';
import type { LoginMethod } from '$lib/core/generated/LoginMethod';
import { generateKeyPair, encodeNpub } from '$lib/utils/nostr';
import {
	connectWithBunker,
	connectWithNostrConnect,
	restoreNip46Signer,
	type Nip46Connection,
	type Nip46Signer
} from '$lib/utils/nip46';
import { settings, type Identity } from './settings.svelte';

const NIP46_STORAGE_KEY = 'gardenos:nip46';
const KNOWN_DEVICE_KEY = 'gardenos:known-device';

function hexToBytes(hex: string): Uint8Array {
	const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
	const out = new Uint8Array(clean.length / 2);
	for (let i = 0; i < out.length; i++) {
		out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
	}
	return out;
}

function markKnownDevice() {
	if (browser) localStorage.setItem(KNOWN_DEVICE_KEY, '1');
}
function clearKnownDevice() {
	if (browser) localStorage.removeItem(KNOWN_DEVICE_KEY);
}
function wasKnownDevice() {
	return browser && localStorage.getItem(KNOWN_DEVICE_KEY) === '1';
}

interface LoginResult {
	ok: boolean;
	error?: string;
}

class AuthStore {
	/** True when this device signed in before but the identity is gone. */
	sessionLost = $state(false);
	/** True while a remote-signer handshake is in flight. */
	loading = $state(false);
	/** True when the NIP-46 signer no longer accepts requests. */
	remoteSignerLost = $state(false);
	/** True once persisted auth was inspected on startup. */
	hydrated = $state(false);

	private nip46Signer: Nip46Signer | null = null;
	private nip46Connection: Nip46Connection | null = null;
	private pool: SimplePool | null = null;

	private getPool(): SimplePool {
		if (!this.pool) this.pool = new SimplePool();
		return this.pool;
	}

	get loginMethod(): LoginMethod {
		return settings.state.identity.method;
	}

	/** Derived cross-platform auth snapshot (matches the Rust contract). */
	get snapshot(): AuthSnapshot {
		const id = settings.state.identity;
		const npub = settings.npub;
		switch (id.method) {
			case 'nsec':
				return id.pubkey
					? {
							loginMethod: 'nsec',
							pubkeyHex: id.pubkey,
							npub,
							readOnly: false,
							canSign: true
						}
					: emptySnapshot();
			case 'nip07':
				return id.pubkey
					? {
							loginMethod: 'nip07',
							pubkeyHex: id.pubkey,
							npub,
							readOnly: false,
							canSign: true
						}
					: emptySnapshot();
			case 'nip46':
				return id.pubkey
					? {
							loginMethod: 'nip46',
							pubkeyHex: id.pubkey,
							npub,
							readOnly: false,
							canSign: true
						}
					: emptySnapshot();
			case 'npub':
				return id.pubkey
					? {
							loginMethod: 'npub',
							pubkeyHex: id.pubkey,
							npub,
							readOnly: true,
							canSign: false
						}
					: emptySnapshot();
			default:
				return emptySnapshot();
		}
	}

	get isAuthenticated(): boolean {
		return !!settings.state.identity.pubkey && settings.state.identity.method !== 'none';
	}

	get pubkey(): string | null {
		return settings.state.identity.pubkey ?? null;
	}

	get npub(): string {
		return settings.npub;
	}

	get canSign(): boolean {
		return this.snapshot.canSign;
	}

	get readOnly(): boolean {
		return this.snapshot.readOnly;
	}

	/** Restore a persisted NIP-46 signer and detect an evicted session. */
	load() {
		if (!browser || this.hydrated) return;
		this.hydrated = true;
		if (this.isAuthenticated) {
			markKnownDevice();
			this.sessionLost = false;
		} else {
			this.sessionLost = wasKnownDevice();
		}
		if (settings.state.identity.method === 'nip46') this.restoreNip46();
	}

	private clearNip46() {
		void this.nip46Signer?.close().catch(() => {});
		this.nip46Signer = null;
		this.nip46Connection = null;
		this.remoteSignerLost = false;
		if (browser) localStorage.removeItem(NIP46_STORAGE_KEY);
	}

	private restoreNip46() {
		if (!browser || this.nip46Signer) return;
		try {
			const raw = localStorage.getItem(NIP46_STORAGE_KEY);
			if (!raw) throw new Error('Missing NIP-46 connection');
			const connection = JSON.parse(raw) as Nip46Connection;
			this.nip46Connection = connection;
			this.nip46Signer = restoreNip46Signer(connection, {
				pool: this.getPool(),
				onAuth: (url) => console.info('[nip46] signer approval required:', url)
			});
		} catch {
			this.clearNip46();
		}
	}

	async loginWithNsec(input: string): Promise<LoginResult> {
		const res = await settings.loginWithNsec(input);
		if (res.ok) {
			this.clearNip46();
			markKnownDevice();
		}
		return res;
	}

	async loginWithNpub(input: string): Promise<LoginResult> {
		const res = await settings.loginWithNpub(input);
		if (res.ok) {
			this.clearNip46();
			markKnownDevice();
		}
		return res;
	}

	async loginWithExtension(): Promise<LoginResult> {
		const res = await settings.loginWithExtension();
		if (res.ok) {
			this.clearNip46();
			markKnownDevice();
		}
		return res;
	}

	/** Generate a fresh keypair without signing in (backup-first flow). */
	generateAccount(): { pubkey: string; npub: string; nsec: string } {
		const kp = generateKeyPair();
		return { pubkey: kp.pubkey, npub: kp.npub, nsec: kp.nsec };
	}

	async loginWithBunker(input: string, onAuth?: (url: string) => void): Promise<LoginResult> {
		this.loading = true;
		try {
			const signer = await connectWithBunker(input, { pool: this.getPool(), onAuth });
			this.adoptNip46(signer);
			return { ok: true };
		} catch (e) {
			return { ok: false, error: e instanceof Error ? e.message : 'Remote signer failed' };
		} finally {
			this.loading = false;
		}
	}

	async loginWithNostrConnect(input: {
		onUri: (uri: string) => void;
		signal?: AbortSignal;
		onAuth?: (url: string) => void;
	}): Promise<LoginResult> {
		this.loading = true;
		try {
			const relays = settings.state.relays.filter((r) => r.enabled).map((r) => r.url);
			const signer = await connectWithNostrConnect({
				relays,
				onUri: input.onUri,
				signal: input.signal,
				options: { pool: this.getPool(), onAuth: input.onAuth }
			});
			this.adoptNip46(signer);
			return { ok: true };
		} catch (e) {
			if (!input.signal?.aborted) {
				return { ok: false, error: e instanceof Error ? e.message : 'Signer app failed' };
			}
			return { ok: false, error: 'Cancelled' };
		} finally {
			this.loading = false;
		}
	}

	private adoptNip46(signer: Nip46Signer) {
		void this.nip46Signer?.close().catch(() => {});
		this.nip46Signer = signer;
		this.nip46Connection = signer.connection;
		this.remoteSignerLost = false;
		if (browser) {
			localStorage.setItem(NIP46_STORAGE_KEY, JSON.stringify(signer.connection));
		}
		const pubkey = signer.connection.userPubkey.toLowerCase();
		const identity: Identity = {
			method: 'nip46',
			pubkey,
			npub: encodeNpub(pubkey)
		};
		settings.setIdentity(identity);
		markKnownDevice();
	}

	async signEvent(template: EventTemplate): Promise<Event> {
		const id = settings.state.identity;
		if (id.method === 'nip46') {
			if (!this.nip46Signer) this.restoreNip46();
			if (!this.nip46Signer) throw new Error('No remote signer connected');
			try {
				return await this.nip46Signer.signEvent(template);
			} catch (e) {
				this.remoteSignerLost = true;
				throw e;
			}
		}
		if (id.method === 'nsec' && id.secretKey) {
			const unsigned = {
				...template,
				pubkey: id.pubkey!,
				created_at: Math.floor(Date.now() / 1000)
			};
			return finalizeEvent(unsigned, hexToBytes(id.secretKey)) as Event;
		}
		const ext = typeof window !== 'undefined' ? ((window as any).nostr as any) : null;
		if (id.method === 'nip07' && ext?.signEvent) {
			return await ext.signEvent({ ...template, pubkey: id.pubkey! });
		}
		throw new Error('No signer available');
	}

	async nip44Encrypt(peerHex: string, plaintext: string): Promise<string> {
		const id = settings.state.identity;
		if (id.method === 'nip46' && this.nip46Signer) {
			return this.nip46Signer.nip44Encrypt(peerHex, plaintext);
		}
		if (id.method === 'nsec' && id.secretKey) {
			const sk = hexToBytes(id.secretKey);
			return nip44v2.encrypt(plaintext, getConversationKey(sk, peerHex));
		}
		const ext = (window as any).nostr;
		if (id.method === 'nip07' && ext?.nip44?.encrypt) {
			return ext.nip44.encrypt(peerHex, plaintext);
		}
		throw new Error('NIP-44 encryption unavailable for this login method');
	}

	async nip44Decrypt(peerHex: string, ciphertext: string): Promise<string> {
		const id = settings.state.identity;
		if (id.method === 'nip46' && this.nip46Signer) {
			return this.nip46Signer.nip44Decrypt(peerHex, ciphertext);
		}
		if (id.method === 'nsec' && id.secretKey) {
			const sk = hexToBytes(id.secretKey);
			return nip44v2.decrypt(ciphertext, getConversationKey(sk, peerHex));
		}
		const ext = (window as any).nostr;
		if (id.method === 'nip07' && ext?.nip44?.decrypt) {
			return ext.nip44.decrypt(peerHex, ciphertext);
		}
		throw new Error('NIP-44 decryption unavailable for this login method');
	}

	/** Full sign-out — closes the remote signer and clears the identity. */
	logout() {
		this.clearNip46();
		clearKnownDevice();
		this.sessionLost = false;
		this.remoteSignerLost = false;
		settings.logout();
	}

	dismissSessionLost() {
		this.sessionLost = false;
	}
}

function emptySnapshot(): AuthSnapshot {
	return {
		loginMethod: 'none',
		pubkeyHex: null,
		npub: null,
		readOnly: true,
		canSign: false
	};
}

export const auth = new AuthStore();
export type { LoginMethod };
