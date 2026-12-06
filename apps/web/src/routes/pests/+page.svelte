<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	// Pest treatment activities from the planting care log
	const pestLogs = $derived(
		[...garden.state.activities]
			.filter((a) => a.type === 'pest_treatment')
			.sort((a, b) => b.date.localeCompare(a.date))
	);
</script>

<svelte:head><title>Pests &amp; Disease · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.environment')}
		title={t('pests.title')}
		subtitle={t('pests.subtitle')}
	/>

	<GlassCard class="p-6" delay={0.1}>
		<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="mb-1 text-base font-semibold">Recent treatments</h2>
				<p class="text-muted text-xs">Pest &amp; disease treatments logged against plantings</p>
			</div>
			<div class="text-muted flex items-center gap-2 text-xs">
				<span class="h-2 w-2 rounded-full bg-[var(--positive)]"></span>{pestLogs.length} records
			</div>
		</div>
		{#if pestLogs.length}
			<div class="space-y-1">
				{#each pestLogs as a (a.id)}
					<div class="transaction-row flex items-center gap-3 rounded-lg p-3">
						<div
							class="flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(248,113,113,0.12)]"
						>
							<Icon name="spray-can" size={14} class="text-negative" />
						</div>
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-semibold">
								{garden.cropById[
									garden.state.plantings.find((p) => p.id === a.plantingId)?.cropId ?? ''
								]?.name ?? 'Planting'}
							</div>
							<div class="text-muted truncate text-[11px]">{a.note ?? 'Treatment applied'}</div>
						</div>
						<span class="text-muted text-[11px]"
							>{new Date(a.date).toLocaleDateString('en-US', {
								month: 'short',
								day: 'numeric'
							})}</span
						>
					</div>
				{/each}
			</div>
		{:else}<EmptyState icon="bug" title={t('pests.emptyTitle')} description={t('pests.emptyDesc')}
			></EmptyState>{/if}
	</GlassCard>
</div>
