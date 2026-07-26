<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	// Watering activities from the planting care log
	const wateringLogs = $derived(
		[...garden.state.activities]
			.filter((a) => a.type === 'watering')
			.sort((a, b) => b.date.localeCompare(a.date))
	);
</script>

<svelte:head><title>Irrigation &amp; Weather · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.environment')}
		title={t('irrigation.title')}
		subtitle={t('irrigation.subtitle')}
	/>

	<div class="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="droplets" size={14} class="text-info" /><span
					class="text-muted text-xs tracking-wider uppercase">Watering logs</span
				>
			</div>
			<AnimatedMetric value={wateringLogs.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.1}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="cloud-sun" size={14} class="text-warning" /><span
					class="text-muted text-xs tracking-wider uppercase">Conditions</span
				>
			</div>
			<div class="display-font text-2xl font-bold">Sunny</div></GlassCard
		>
		<GlassCard class="p-4" delay={0.15}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="thermometer" size={14} class="text-positive" /><span
					class="text-muted text-xs tracking-wider uppercase">Temp</span
				>
			</div>
			<div class="display-font text-2xl font-bold">28°</div></GlassCard
		>
		<GlassCard class="p-4" delay={0.2}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="cloud-rain" size={14} class="text-info" /><span
					class="text-muted text-xs tracking-wider uppercase">Rain</span
				>
			</div>
			<div class="display-font text-2xl font-bold">10%</div></GlassCard
		>
	</div>

	<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
		<GlassCard class="p-6" delay={0.25}>
			<h2 class="mb-1 text-base font-semibold">Recent watering</h2>
			<p class="text-muted mb-4 text-xs">From planting activity logs</p>
			{#if wateringLogs.length}
				<div class="space-y-1">
					{#each wateringLogs.slice(0, 6) as a (a.id)}
						<div class="transaction-row flex items-center gap-3 rounded-lg p-2.5">
							<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-full">
								<Icon name="droplets" size={14} class="text-info" />
							</div>
							<div class="min-w-0 flex-1">
								<div class="truncate text-sm font-semibold">
									{garden.cropById[
										garden.state.plantings.find((p) => p.id === a.plantingId)?.cropId ?? ''
									]?.name ?? 'Planting'}
								</div>
								<div class="text-muted truncate text-[11px]">{a.note ?? 'Watered'}</div>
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
			{:else}<p class="text-muted-2 py-6 text-center text-sm">{t('common.noData')}</p>{/if}
		</GlassCard>
		<GlassCard class="p-6" delay={0.3}>
			<h2 class="mb-1 text-base font-semibold">Weather snapshot</h2>
			<p class="text-muted mb-4 text-xs">Local conditions (coming soon)</p>
			<EmptyState
				icon="cloud-sun"
				title="No weather data"
				description="Connect a weather source to see forecasts and historical conditions here."
			></EmptyState>
		</GlassCard>
	</div>
</div>
