import { settings } from './settings.svelte';
import { auth } from './auth.svelte';
import type { EventTemplate } from '$lib/utils/event-builders';
import { idbGetAll, idbSet, idbDel, cacheEvent } from '$lib/utils/db';

let pool: any = null;
let flushPromise: Promise<number> | null = null;
async function getPool() {
	if (!pool) {
		const mod = await import('nostr-tools/pool');
		pool = new mod.SimplePool();
	}
	return pool;
}

function hexToBytes(hex: string): Uint8Array {
	const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
	const bytes = new Uint8Array(clean.length / 2);
	for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
	return bytes;
}

function isOnline(): boolean {
	return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function uuid() {
	return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export interface PublishResult {
	ok: boolean;
	queued?: boolean;
	reason?:
		| 'not-signed-in'
		| 'read-only'
		| 'locked'
		| 'offline-mode'
		| 'no-relays'
		| 'sign-failed'
		| 'publish-failed'
		| 'offline';
	eventId?: string;
}

interface OutboxItem {
	id: string;
	event: any;
	createdAt: number;
}

const GARDEN_SYNC_KINDS = [
	5, 32000, 32001, 32010, 32012, 32015, 32016, 32030, 32032, 32040, 32050, 32090, 32091, 32060,
	32061, 32062
];

class NostrStore {
	status = $state<{
		online: boolean;
		pending: number;
		published: number;
		failed: number;
		lastError?: string;
		lastEventAt?: number;
	}>({
		online: true,
		pending: 0,
		published: 0,
		failed: 0
	});
	log = $state<{ id: string; kind: number; at: number; result: 'ok' | 'queued' | 'fail' }[]>([]);
	outbox = $state<OutboxItem[]>([]);

	get canSign(): boolean {
		const id = settings.state.identity;
		return (
			(id.method === 'nsec' && !!id.secretKey) || id.method === 'nip07' || id.method === 'nip46'
		);
	}

	get outboxCount(): number {
		return this.outbox.length;
	}

	writeRelays() {
		return settings.state.relays.filter((r) => r.enabled && r.write).map((r) => r.url);
	}
	readRelays() {
		return settings.state.relays.filter((r) => r.enabled && r.read).map((r) => r.url);
	}

	private async signEvent(template: EventTemplate) {
		const id = settings.state.identity;
		if (id.method === 'nip46') {
			return await auth.signEvent({ ...template, pubkey: id.pubkey! } as any);
		}
		const pubkey = id.pubkey!;
		const unsigned = {
			kind: template.kind,
			pubkey,
			created_at: Math.floor(Date.now() / 1000),
			tags: template.tags,
			content: template.content,
			id: '',
			sig: ''
		};
		if (id.method === 'nsec' && id.secretKey) {
			const { finalizeEvent } = await import('nostr-tools/pure');
			return finalizeEvent(unsigned, hexToBytes(id.secretKey));
		}
		if (id.method === 'nip07' && typeof window !== 'undefined' && (window as any).nostr) {
			return await (window as any).nostr.signEvent(unsigned);
		}
		throw new Error('no-signing-key');
	}

	private pushLog(kind: number, result: 'ok' | 'queued' | 'fail', id = '') {
		this.log.unshift({ id: id || uuid(), kind, at: Date.now(), result });
		this.log = this.log.slice(0, 50);
	}

	async loadOutbox() {
		try {
			this.outbox = (await idbGetAll<OutboxItem>('outbox')) ?? [];
		} catch {
			this.outbox = [];
		}
		this.status.pending = this.outbox.length;
	}

	private async queueEvent(event: any) {
		const item: OutboxItem = { id: uuid(), event, createdAt: Date.now() };
		this.outbox = [...this.outbox, item];
		this.status.pending = this.outbox.length;
		try {
			await idbSet('outbox', item.id, item);
		} catch {
			/* ignore */
		}
	}

	private async dropQueued(id: string) {
		this.outbox = this.outbox.filter((i) => i.id !== id);
		this.status.pending = this.outbox.length;
		try {
			await idbDel('outbox', id);
		} catch {
			/* ignore */
		}
	}

	async publish(template: EventTemplate): Promise<PublishResult> {
		const s = settings.state;
		if (!s.identity.pubkey) return { ok: false, reason: 'not-signed-in' };
		if (!this.canSign) return { ok: false, reason: 'read-only' };
		if (s.identity.encrypted && !s.identity.secretKey) return { ok: false, reason: 'locked' };

		let signed: any;
		try {
			signed = await this.signEvent(template);
		} catch {
			this.status.failed++;
			this.status.lastError = 'sign failed';
			return { ok: false, reason: 'sign-failed' };
		}
		await cacheEvent(signed);

		if (s.sync.offlineMode) {
			await this.queueEvent(signed);
			this.pushLog(signed.kind, 'queued', signed.id);
			return { ok: true, queued: true, reason: 'offline-mode', eventId: signed.id };
		}
		if (!isOnline()) {
			await this.queueEvent(signed);
			this.pushLog(signed.kind, 'queued', signed.id);
			return { ok: true, queued: true, reason: 'offline', eventId: signed.id };
		}

		const relays = this.writeRelays();
		if (!relays.length) {
			await this.queueEvent(signed);
			this.pushLog(signed.kind, 'queued', signed.id);
			return { ok: true, queued: true, reason: 'no-relays', eventId: signed.id };
		}

		this.status.pending++;
		try {
			const p = await getPool();
			const results = await Promise.allSettled(p.publish(relays, signed));
			this.status.pending = Math.max(0, this.status.pending - 1);
			const okCount = results.filter((r) => r.status === 'fulfilled').length;
			if (okCount === 0) {
				await this.queueEvent(signed);
				this.status.failed++;
				this.pushLog(signed.kind, 'fail', signed.id);
				return { ok: false, queued: true, reason: 'publish-failed', eventId: signed.id };
			}
			this.status.published++;
			this.status.lastEventAt = Date.now();
			this.pushLog(signed.kind, 'ok', signed.id);
			return { ok: true, eventId: signed.id };
		} catch (e: any) {
			this.status.pending = Math.max(0, this.status.pending - 1);
			this.status.failed++;
			this.status.lastError = e?.message;
			await this.queueEvent(signed);
			return { ok: false, queued: true, reason: 'publish-failed', eventId: signed.id };
		}
	}

	publishQuiet(template: EventTemplate) {
		this.publish(template).catch(() => {});
	}

	async flushOutbox(): Promise<number> {
		if (flushPromise) return flushPromise;
		flushPromise = this.flushOutboxInternal();
		try {
			return await flushPromise;
		} finally {
			flushPromise = null;
		}
	}

	private async flushOutboxInternal(): Promise<number> {
		if (!this.canSign || settings.state.sync.offlineMode || !isOnline()) return 0;
		const relays = this.writeRelays();
		if (!relays.length) return 0;
		const p = await getPool();
		let flushed = 0;
		for (const item of [...this.outbox]) {
			try {
				const results = await Promise.allSettled(p.publish(relays, item.event));
				if (results.some((r) => r.status === 'fulfilled')) {
					await this.dropQueued(item.id);
					await cacheEvent(item.event);
					this.status.published++;
					this.status.lastEventAt = Date.now();
					flushed++;
				}
			} catch {
				/* keep queued */
			}
		}
		if (flushed) this.pushLog(0, 'ok', 'flush-' + flushed);
		return flushed;
	}

	async fetchEvents(filter: Record<string, any>, timeoutMs = 3000): Promise<any[]> {
		const relays = this.readRelays();
		if (!relays.length) return [];
		const p = await getPool();
		try {
			return await p.querySync(relays, filter, { timeout: timeoutMs });
		} catch {
			return [];
		}
	}

	async fetchProfile(pubkey: string) {
		const events = await this.fetchEvents({ kinds: [0], authors: [pubkey], limit: 1 });
		if (!events.length) return null;
		try {
			return JSON.parse(events[0].content);
		} catch {
			return null;
		}
	}

	async loadFromRelays(pubkey: string): Promise<any[]> {
		const events = await this.fetchEvents({
			authors: [pubkey],
			kinds: GARDEN_SYNC_KINDS,
			limit: 300
		});
		await Promise.all(events.map(cacheEvent));
		return events.sort((a, b) => a.created_at - b.created_at);
	}

	subscribeToAuthor(pubkey: string, onEvent: (e: any) => void): (() => void) | null {
		const relays = this.readRelays();
		if (!relays.length) return null;
		let sub: any = null;
		let cancelled = false;
		(async () => {
			const p = await getPool();
			sub = p.subscribeMany(
				relays,
				[{ authors: [pubkey], kinds: GARDEN_SYNC_KINDS, since: Math.floor(Date.now() / 1000) }],
				{ onevent: (e: any) => onEvent(e) }
			);
			if (cancelled) {
				try {
					sub?.close();
				} catch {
					/* ignore */
				}
			}
		})();
		return () => {
			cancelled = true;
			try {
				sub?.close();
			} catch {
				/* ignore */
			}
		};
	}

	deleteAddressable(kind: number, d: string): Promise<PublishResult> {
		const pubkey = settings.state.identity.pubkey;
		if (!pubkey) return Promise.resolve({ ok: false, reason: 'not-signed-in' });
		return this.publish({ kind: 5, content: '', tags: [['a', `${kind}:${pubkey}:${d}`]] });
	}

	deleteEvent(id: string): Promise<PublishResult> {
		const pubkey = settings.state.identity.pubkey;
		if (!pubkey) return Promise.resolve({ ok: false, reason: 'not-signed-in' });
		return this.publish({ kind: 5, content: '', tags: [['e', id]] });
	}
}

export const nostr = new NostrStore();
