<script lang="ts">
	import { page } from '$app/state';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { shortenNpub } from '$lib/utils/nostr';

	const npub = $derived(page.params.npub ?? '');
	const npubShort = $derived(shortenNpub(npub, 12));
	const isSelf = $derived(settings.npub === npub);
</script>

<svelte:head><title>Profile · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow="Community"
		title={isSelf ? 'Your profile' : 'Public profile'}
		subtitle={npubShort}
	/>
	<GlassCard class="p-6" delay={0.05}>
		<div class="flex items-center gap-4">
			<div
				class="avatar-grad flex h-16 w-16 items-center justify-center rounded-full text-2xl font-bold text-[var(--bg)]"
			>
				{settings.state.identity.name?.[0]?.toUpperCase() ?? '?'}
			</div>
			<div>
				<h2 class="display-font text-xl font-bold">
					{settings.state.identity.name || 'Anonymous farmer'}
				</h2>
				<div class="text-muted mt-0.5 font-mono text-sm break-all">{npub}</div>
				{#if isSelf}<div class="text-accent mt-1 text-xs">This is you</div>{/if}
			</div>
		</div>
		{#if settings.state.identity.about}
			<p class="text-muted border-app mt-4 border-t pt-4 text-sm">
				{settings.state.identity.about}
			</p>
		{/if}
	</GlassCard>
</div>
