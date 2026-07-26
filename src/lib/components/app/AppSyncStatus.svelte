<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { nostr } from '$lib/stores/nostr.svelte';

	const state = $derived.by(() => {
		if (settings.state.sync.offlineMode)
			return { label: 'Offline', dot: 'var(--muted-2)', icon: 'wifi-off', spin: false };
		if (nostr.outboxCount > 0)
			return {
				label: `Queued ${nostr.outboxCount}`,
				dot: 'var(--warning)',
				icon: 'cloud-upload',
				spin: false
			};
		if (nostr.status.pending > 0)
			return { label: 'Syncing', dot: 'var(--warning)', icon: 'refresh-cw', spin: true };
		if (!settings.state.identity.pubkey)
			return { label: 'Local only', dot: 'var(--muted-2)', icon: 'cloud-off', spin: false };
		if (nostr.status.failed > 0 && nostr.status.published === 0)
			return { label: 'Sync error', dot: 'var(--negative)', icon: 'triangle-alert', spin: false };
		return { label: 'Synced', dot: 'var(--positive)', icon: 'check', spin: false };
	});

	const tip = $derived(
		`Published: ${nostr.status.published} · Queued: ${nostr.outboxCount} · Failed: ${nostr.status.failed}` +
			(settings.state.sync.offlineMode ? ' · Offline mode' : '')
	);
</script>

<button
	class="btn-ghost relative flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium"
	title={tip}
	onclick={() => nostr.outboxCount > 0 && nostr.flushOutbox()}
>
	<Icon name={state.icon} size={12} class={state.spin ? 'animate-spin' : ''} />
	<span
		class="h-2 w-2 rounded-full {nostr.outboxCount > 0 ? 'pulse-dot' : ''}"
		style={`background: ${state.dot}`}
	></span>
	<span class="hidden lg:inline">{state.label}</span>
</button>
