import { browser } from '$app/environment';
import { garden } from '$lib/stores/garden.svelte';
import { settings } from '$lib/stores/settings.svelte';
import { auth } from '$lib/stores/auth.svelte';
import { nostr } from '$lib/stores/nostr.svelte';
import { loadSnapshotFor, saveSnapshotFor, loadCachedEvents } from '$lib/utils/db';
import { mergeEvents } from '$lib/utils/event-parsers';
import { emptyState } from '$lib/utils/emptyState';

let initialized = false;

/**
 * Client initialization — replaces the Nuxt plugins:
 *  - settings.client.ts: load persisted settings + apply appearance
 *  - sync.client.ts: hydrate garden state from IndexedDB + live Nostr sync
 *
 * Call once on app mount (see the root +layout.svelte).
 */
export async function initClient() {
	if (!browser || initialized) return;
	initialized = true;

	// 1. Load persisted settings first
	settings.loadFromStorage();

	// 2. Restore the auth session (including a persisted NIP-46 signer).
	auth.load();

	// 3. Appearance reactivity lives in the root Svelte layout. Runes cannot
	// run inside this plain TypeScript module.
	settings.applyAppearanceForMode();

	// 3. Hydrate garden state from IndexedDB (identity-scoped snapshot)
	const owner = settings.state.identity.pubkey || 'local';
	try {
		const snapshot = await loadSnapshotFor(owner);
		if (snapshot) garden.setState(snapshot);
		else {
			// fall back to cached events
			const events = await loadCachedEvents<any>(owner);
			if (events.length) {
				const base = emptyState();
				mergeEvents(
					base,
					events.sort((a, b) => a.created_at - b.created_at)
				);
				garden.setState(base);
			}
		}
	} catch {
		/* ignore */
	}

	// 5. Load the Nostr outbox
	await nostr.loadOutbox();

	// 6. Periodically persist the garden state to IndexedDB
	const flush = () => {
		const o = settings.state.identity.pubkey || 'local';
		saveSnapshotFor(o, JSON.parse(JSON.stringify(garden.state))).catch(() => {});
	};
	setInterval(flush, 15_000);
	window.addEventListener('beforeunload', flush);
	window.addEventListener('online', () => nostr.flushOutbox());
}
