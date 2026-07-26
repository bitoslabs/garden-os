<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	const chartLabels = $derived(garden.financeTrend.map((m) => m.label));
	const chartIncome = $derived(garden.financeTrend.map((m) => m.income));
	const chartExpense = $derived(garden.financeTrend.map((m) => m.expense));
</script>

<svelte:head><title>Reports · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('reports.title')}
		subtitle={t('reports.subtitle')}
	/>

	<div class="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-5" delay={0.05}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('dashboard.kpiProfit')}
			</div>
			<AnimatedMetric
				value={garden.netProfit}
				prefix={settings.state.locale.currency === 'USD' ? '$' : ''}
			/></GlassCard
		>
		<GlassCard class="p-5" delay={0.1}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('dashboard.kpiHarvest')}
			</div>
			<AnimatedMetric value={garden.seasonHarvestKg} suffix=" kg" decimals={1} /></GlassCard
		>
		<GlassCard class="p-5" delay={0.15}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">Plantings</div>
			<AnimatedMetric value={garden.state.plantings.length} /></GlassCard
		>
		<GlassCard class="p-5" delay={0.2}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">Avg progress</div>
			<AnimatedMetric value={garden.seasonProgress} suffix="%" /></GlassCard
		>
	</div>

	<GlassCard class="p-6" delay={0.25}>
		<div class="mb-6 flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="mb-1 text-base font-semibold">Cashflow overview</h2>
				<p class="text-muted text-xs">Income vs spending across the season</p>
			</div>
			<div class="flex items-center gap-6">
				<div class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[var(--accent)]"></span><span
						class="text-muted text-xs">{t('finance.income')}</span
					>
				</div>
				<div class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[var(--negative)]"></span><span
						class="text-muted text-xs">{t('finance.expense')}</span
					>
				</div>
			</div>
		</div>
		{#if garden.state.finance.length}
			<AreaChart income={chartIncome} expense={chartExpense} labels={chartLabels} height={300} />
		{:else}
			<p class="text-muted-2 py-16 text-center text-sm">{t('common.noData')}</p>
		{/if}
	</GlassCard>
</div>
