<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import StatCard from '$lib/components/ui/StatCard.svelte';
	import ProgressRing from '$lib/components/ui/ProgressRing.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import QuickLogModal from '$lib/components/overlays/QuickLogModal.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { t, locale } from '$lib/utils/i18n.svelte';
	import { currency, compactCurrency, number, todayLabel } from '$lib/utils/format';

	let quickLogOpen = $state(false);
	const lang = $derived(locale());

	const greetingKey = $derived.by(() => {
		const h = new Date().getHours();
		return h < 12
			? 'dashboard.greetingMorning'
			: h < 18
				? 'dashboard.greetingAfternoon'
				: 'dashboard.greetingEvening';
	});

	const activeCount = $derived(garden.activePlantings.length);
	const pendingCount = $derived(garden.pendingTasks.length);

	const sparkMonths = $derived.by(() => {
		const now = new Date();
		return Array.from({ length: 8 }, (_, index) => {
			const date = new Date(now.getFullYear(), now.getMonth() - (7 - index), 1);
			return { year: date.getFullYear(), month: date.getMonth() };
		});
	});

	function inMonth(iso: string | undefined, month: { year: number; month: number }) {
		if (!iso) return false;
		const date = new Date(iso);
		return date.getFullYear() === month.year && date.getMonth() === month.month;
	}

	const plantingsSpark = $derived(
		sparkMonths.map(
			(month) => garden.state.plantings.filter((p) => inMonth(p.plantedAt, month)).length
		)
	);
	const harvestSpark = $derived(
		sparkMonths.map((month) =>
			garden.state.harvests
				.filter((h) => h.unit === 'kg' && inMonth(h.harvestedAt, month))
				.reduce((sum, h) => sum + h.quantity, 0)
		)
	);
	const tasksSpark = $derived(
		sparkMonths.map(
			(month) =>
				garden.state.tasks.filter((task) => task.status !== 'done' && inMonth(task.dueAt, month))
					.length
		)
	);
	const profitSpark = $derived(garden.financeTrend.map((month) => month.income - month.expense));

	const chartLabels = $derived(garden.financeTrend.map((m) => m.label));
	const chartIncome = $derived(garden.financeTrend.map((m) => m.income));
	const chartExpense = $derived(garden.financeTrend.map((m) => m.expense));

	let period = $state<'week' | 'month' | 'year'>('month');
	const periods = [
		{ key: 'week', label: 'Week' },
		{ key: 'month', label: 'Month' },
		{ key: 'year', label: 'Year' }
	] as const;

	const plotCards = $derived(
		garden.state.plots.map((p) => {
			const planting = garden.state.plantings.find(
				(pl) => pl.plotId === p.id && pl.stage !== 'harvested'
			);
			const crop = planting ? garden.cropById[planting.cropId] : undefined;
			return {
				id: p.id,
				name: p.name,
				type: p.type,
				cropName: crop?.name ?? 'Fallow',
				progress: planting?.progress ?? 0,
				stage: planting?.stage,
				featured: p.type === 'greenhouse' || p.type === 'field'
			};
		})
	);

	const firstName = $derived(settings.state.identity.name?.trim()?.split(' ')[0] || 'farmer');
	const hasFinance = $derived(garden.state.finance.length > 0);
</script>

<svelte:head><title>Dashboard · GardenOS</title></svelte:head>

<div class="space-y-6">
	<!-- Guest banner -->
	{#if !settings.isLoggedIn}
		<GlassCard
			class="fade-up flex flex-wrap items-center gap-4 p-5"
			style="background: linear-gradient(135deg, var(--accent-dim), transparent)"
		>
			<div
				class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]"
			>
				<Icon name="key-round" size={18} class="text-[var(--bg)]" />
			</div>
			<div class="min-w-[200px] flex-1">
				<div class="font-semibold">You're viewing in local mode</div>
				<div class="text-muted mt-0.5 text-sm">
					Create a Nostr identity to own your data and sync across devices &amp; relays.
				</div>
			</div>
			<div class="flex items-center gap-2">
				<a href="/login" class="btn-ghost rounded-lg px-4 py-2 text-sm font-medium">Sign in</a>
				<a
					href="/register"
					class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
				>
					<Icon name="user-plus" size={12} />Create identity
				</a>
			</div>
		</GlassCard>
	{/if}

	<!-- Greeting -->
	<div class="fade-up flex flex-wrap items-end justify-between gap-4">
		<div>
			<div class="mb-2 flex items-center gap-2">
				<span class="pulse-dot h-2 w-2 rounded-full bg-[var(--accent)]"></span>
				<span class="text-muted text-xs font-medium tracking-wider uppercase"
					>{todayLabel(lang)}</span
				>
			</div>
			<h1 class="display-font text-3xl font-bold tracking-tight">
				{t(greetingKey)}, <span class="text-accent">{firstName}</span>
			</h1>
			<p class="text-muted mt-1.5 text-sm">
				{#if garden.farm.name}{t('dashboard.subtitle', { farm: garden.farm.name })}{:else}{t(
						'dashboard.emptySubtitle'
					)}{/if}
			</p>
		</div>
		<div class="flex items-center gap-2">
			<button
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
				onclick={() => (quickLogOpen = true)}
			>
				<Icon name="zap" size={12} /><span>{t('dashboard.quickLog')}</span>
			</button>
			<a
				href="/plantings"
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
			>
				<Icon name="plus" size={12} /><span>{t('dashboard.addPlanting')}</span>
			</a>
		</div>
	</div>

	<!-- KPI cards -->
	<div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
		<StatCard
			label={t('dashboard.kpiActivePlantings')}
			value={activeCount}
			icon="sprout"
			spark={plantingsSpark}
			delay={0.05}
		/>
		<StatCard
			label={t('dashboard.kpiHarvest')}
			value={garden.seasonHarvestKg}
			suffix=" kg"
			decimals={1}
			icon="shopping-basket"
			spark={harvestSpark}
			sparkColor="var(--positive)"
			delay={0.1}
		/>
		<StatCard
			label={t('dashboard.kpiTasks')}
			value={pendingCount}
			icon="list-checks"
			spark={tasksSpark}
			sparkColor="var(--warning)"
			delay={0.15}
		/>
		<StatCard
			label={t('dashboard.kpiProfit')}
			value={garden.netProfit}
			currency
			decimals={2}
			icon="banknote"
			spark={profitSpark}
			delay={0.2}
		/>
	</div>

	<!-- Farm holdings -->
	<div class="fade-up">
		<div class="mb-3 flex items-center justify-between">
			<h2 class="text-muted text-xs font-semibold tracking-wider uppercase">
				{t('dashboard.holdings')}
			</h2>
		</div>
		<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
			<a href="/inventory" class="block">
				<GlassCard hover delay={0.05} class="h-full p-4">
					<div class="mb-1 flex items-center gap-2">
						<Icon name="boxes" size={14} class="text-accent" />
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('dashboard.inventoryValue')}</span
						>
					</div>
					<div
						class="display-font overflow-hidden text-xl font-bold text-ellipsis whitespace-nowrap tabular-nums"
						title={currency(garden.inventoryValue, settings.state.locale.currency, lang)}
					>
						{compactCurrency(garden.inventoryValue, settings.state.locale.currency, lang)}
					</div>
				</GlassCard>
			</a>
			<a href="/assets" class="block">
				<GlassCard hover delay={0.1} class="h-full p-4">
					<div class="mb-1 flex items-center gap-2">
						<Icon name="tractor" size={14} class="text-accent" />
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('dashboard.assetValue')}</span
						>
					</div>
					<div
						class="display-font overflow-hidden text-xl font-bold text-ellipsis whitespace-nowrap tabular-nums"
						title={currency(garden.assetValue, settings.state.locale.currency, lang)}
					>
						{compactCurrency(garden.assetValue, settings.state.locale.currency, lang)}
					</div>
				</GlassCard>
			</a>
			<a href="/inventory" class="block">
				<GlassCard hover delay={0.15} class="h-full p-4">
					<div class="mb-1 flex items-center gap-2">
						<Icon name="package-x" size={14} class="text-warning" />
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('dashboard.lowStock')}</span
						>
					</div>
					<div
						class="display-font text-xl font-bold"
						class:text-warning={garden.lowStockItems.length > 0}
					>
						{garden.lowStockItems.length}
					</div>
				</GlassCard>
			</a>
			<a href="/assets" class="block">
				<GlassCard hover delay={0.2} class="h-full p-4">
					<div class="mb-1 flex items-center gap-2">
						<Icon name="wrench" size={14} class="text-warning" />
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('dashboard.maintenanceDue')}</span
						>
					</div>
					<div
						class="display-font text-xl font-bold"
						class:text-warning={garden.maintenanceDue.length > 0}
					>
						{garden.maintenanceDue.length}
					</div>
				</GlassCard>
			</a>
		</div>
	</div>

	<!-- Main grid -->
	<div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
		<!-- Left column -->
		<div class="space-y-6 lg:col-span-2">
			<!-- Trend chart -->
			<GlassCard class="p-6" delay={0.25}>
				<div class="mb-6 flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="mb-1 text-base font-semibold">{t('dashboard.incomeVsSpending')}</h2>
						<p class="text-muted text-xs">Farm cashflow over the last 8 months</p>
					</div>
					<div class="bg-surface border-app flex items-center gap-1 rounded-lg border p-1">
						{#each periods as p (p.key)}
							<button
								class="rounded-md px-3 py-1.5 text-xs font-medium transition {period === p.key
									? 'bg-surface-2 text-fg'
									: 'text-muted'}"
								onclick={() => (period = p.key)}>{p.label}</button
							>
						{/each}
					</div>
				</div>
				{#if hasFinance}
					<div class="mb-4 flex flex-wrap items-center gap-6">
						<div class="flex items-center gap-2">
							<span class="h-2.5 w-2.5 rounded-full bg-[var(--accent)]"></span>
							<span class="text-muted text-xs">Income</span>
						</div>
						<div class="flex items-center gap-2">
							<span class="h-2.5 w-2.5 rounded-full bg-[var(--negative)]"></span>
							<span class="text-muted text-xs">Spending</span>
						</div>
						<div class="ml-auto flex items-baseline gap-2">
							<span class="display-font text-2xl font-bold"
								>{currency(garden.netProfit, settings.state.locale.currency, lang)}</span
							>
						</div>
					</div>
					<AreaChart income={chartIncome} expense={chartExpense} labels={chartLabels} />
				{:else}
					<p class="text-muted-2 py-16 text-center text-sm">{t('common.noData')}</p>
				{/if}
			</GlassCard>

			<!-- Plots -->
			<GlassCard class="p-6" delay={0.3}>
				<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 class="mb-1 text-base font-semibold">{t('dashboard.activePlots')}</h2>
						<p class="text-muted text-xs">{garden.state.plots.length} spaces under cultivation</p>
					</div>
					<a
						href="/land"
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
					>
						<Icon name="plus" size={10} /><span>Add Space</span>
					</a>
				</div>
				{#if plotCards.length}
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						{#each plotCards as card (card.id)}
							<a
								href="/land"
								class="wallet-card border-app rounded-xl border p-4 {card.featured
									? 'featured'
									: 'glass'}"
							>
								<div class="mb-3 flex items-center justify-between">
									<div class="flex items-center gap-2.5">
										<div
											class="flex h-9 w-9 items-center justify-center rounded-full {card.featured
												? 'bg-[var(--accent-dim)]'
												: 'bg-surface-2'}"
										>
											<Icon name="map-pin" size={14} class={card.featured ? 'text-accent' : ''} />
										</div>
										<div>
											<div class="text-sm font-semibold capitalize">{card.name}</div>
											<div class="text-muted text-[10px]">{t('enums.landType.' + card.type)}</div>
										</div>
									</div>
									<Icon name="ellipsis-vertical" size={12} class="text-muted-2" />
								</div>
								<div class="display-font mb-1 text-2xl font-bold capitalize">{card.cropName}</div>
								<div class="mb-2 flex items-center justify-between text-[11px]">
									<span class="text-muted">{card.stage ? t('enums.stage.' + card.stage) : '—'}</span
									>
									<span class="text-accent font-semibold">{card.progress}%</span>
								</div>
								<div class="bg-surface-2 h-1.5 overflow-hidden rounded-full">
									<div class="progress-fill" style={`width: ${card.progress}%`}></div>
								</div>
							</a>
						{/each}
					</div>
				{:else}
					<EmptyState icon="map-pin" title={t('land.emptyTitle')} description={t('land.emptyDesc')}>
						<a href="/land" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
							>{t('land.add')}</a
						>
					</EmptyState>
				{/if}
			</GlassCard>
		</div>

		<!-- Right column -->
		<div class="space-y-6">
			<!-- Season progress -->
			<GlassCard class="p-6" delay={0.35}>
				<div class="mb-5 flex items-center justify-between">
					<div>
						<h2 class="mb-1 text-base font-semibold">{t('dashboard.seasonPlan')}</h2>
						<p class="text-muted text-xs">Growing cycle progress</p>
					</div>
					<a
						href="/plantings"
						class="btn-ghost flex h-8 w-8 items-center justify-center rounded-lg"
						aria-label="Open"
					>
						<Icon name="arrow-up-right" size={12} />
					</a>
				</div>
				<div class="mb-5 flex items-center justify-center">
					<ProgressRing value={garden.seasonProgress} label={t('dashboard.grown')} />
				</div>
				<div class="space-y-3">
					<div class="flex items-center justify-between text-sm">
						<span class="text-muted">{t('dashboard.kpiActivePlantings')}</span>
						<span class="display-font font-semibold">{activeCount}</span>
					</div>
					<div class="flex items-center justify-between text-sm">
						<span class="text-muted">{t('dashboard.readyToHarvest')}</span>
						<span class="display-font text-accent font-semibold"
							>{garden.state.plantings.filter((p) => p.stage === 'ready').length}</span
						>
					</div>
					<div class="flex items-center justify-between text-sm">
						<span class="text-muted">{t('dashboard.totalIncome')}</span>
						<span class="display-font font-semibold"
							>{currency(garden.totalIncome, settings.state.locale.currency, lang)}</span
						>
					</div>
					<div class="border-app flex items-center justify-between border-t pt-3 text-sm">
						<span class="text-muted">{t('dashboard.season')}</span>
						<span class="font-semibold">2025 · Wet</span>
					</div>
				</div>
				<a
					href="/harvest"
					class="btn-accent mt-5 flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold"
				>
					<Icon name="shopping-basket" size={12} />{t('dashboard.recordHarvest')}
				</a>
			</GlassCard>

			<!-- Recent activity -->
			<GlassCard class="p-6" delay={0.4}>
				<div class="mb-4 flex items-center justify-between">
					<div>
						<h2 class="mb-1 text-base font-semibold">{t('dashboard.recentActivity')}</h2>
						<p class="text-muted text-xs">Latest farm events</p>
					</div>
				</div>
				{#if garden.activity.length}
					<div class="space-y-1">
						{#each garden.activity as item (item.id)}
							<div class="transaction-row flex items-center gap-3 rounded-lg p-2.5">
								<div
									class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full {item.positive ===
									false
										? 'bg-[rgba(248,113,113,0.12)]'
										: 'bg-surface-2'}"
								>
									<Icon
										name={item.icon}
										size={14}
										class={item.positive === false ? 'text-negative' : 'text-accent'}
									/>
								</div>
								<div class="min-w-0 flex-1">
									<div class="truncate text-sm font-semibold">{item.title}</div>
									<div class="text-muted truncate text-[11px]">{item.detail}</div>
								</div>
								{#if item.amount !== undefined}
									<div class="text-right">
										<div
											class="text-sm font-semibold {item.positive === false
												? 'text-negative'
												: 'text-positive'}"
										>
											{item.positive === false ? '-' : '+'}{number(item.amount, lang)}
											{item.amountUnit}
										</div>
									</div>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-muted-2 py-6 text-center text-sm">{t('common.noData')}</p>
				{/if}
			</GlassCard>
		</div>
	</div>
</div>

<QuickLogModal bind:open={quickLogOpen} />
