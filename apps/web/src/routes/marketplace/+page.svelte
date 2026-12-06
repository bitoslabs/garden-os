<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { t } from '$lib/utils/i18n.svelte';
</script>

<svelte:head><title>Marketplace · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('marketplace.title')}
		subtitle={t('marketplace.subtitle')}
	/>
	<GlassCard delay={0.1}>
		<EmptyState
			icon="store"
			title={t('marketplace.emptyTitle')}
			description={t('marketplace.emptyDesc')}
		>
			<button class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
				><Icon name="plus" size={12} />{t('marketplace.createListing')}</button
			>
		</EmptyState>
	</GlassCard>
</div>
