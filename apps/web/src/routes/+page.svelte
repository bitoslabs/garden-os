<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { agronomy, DEFAULT_COORDS } from '$lib/stores/agronomy.svelte';
	import ProgressRing from '$lib/components/ui/ProgressRing.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import QuickLogModal from '$lib/components/overlays/QuickLogModal.svelte';
	import WeatherStrip from '$lib/components/dashboard/WeatherStrip.svelte';
	import SegmentedCropCard from '$lib/components/dashboard/SegmentedCropCard.svelte';
	import UpcomingTasksSchedule from '$lib/components/tasks/UpcomingTasksSchedule.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { aiAssistant } from '$lib/stores/ai-assistant.svelte';
	import { t, locale } from '$lib/utils/i18n.svelte';
	import { currency, compactCurrency, number, todayLabel } from '$lib/utils/format';

	let quickLogOpen = $state(false);
	let quickLogDueDate = $state('');
	function openQuickLog(dueDate?: string) {
		quickLogDueDate = typeof dueDate === 'string' ? dueDate : '';
		quickLogOpen = true;
	}
	let period = $state<'week' | 'month' | 'year'>('month');
	let bannerDismissed = $state(false);
	let activitySearch = $state('');
	let activityFilter = $state<'all' | 'positive' | 'expense'>('all');

	function openAiPlanner() {
		aiAssistant.toggleDrawer(true);
	}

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
	const readyCount = $derived(garden.state.plantings.filter((p) => p.stage === 'ready').length);
	const alertCount = $derived(garden.lowStockItems.length + garden.maintenanceDue.length);

	const chartLabels = $derived(garden.financeTrend.map((m) => m.label));
	const chartIncome = $derived(garden.financeTrend.map((m) => m.income));
	const chartExpense = $derived(garden.financeTrend.map((m) => m.expense));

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
				cropName: crop?.name ?? 'Fallow',
				species: crop?.species ?? '',
				family: crop?.family ?? '',
				progress: planting?.progress ?? 0,
				stage: planting?.stage
			};
		})
	);

	const filteredActivity = $derived.by(() => {
		const q = activitySearch.trim().toLowerCase();
		return garden.activity.filter((item) => {
			if (activityFilter === 'positive' && item.positive === false) return false;
			if (activityFilter === 'expense' && item.positive !== false) return false;
			if (!q) return true;
			return item.title.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q);
		});
	});

	const firstName = $derived(settings.state.identity.name?.trim()?.split(' ')[0] || 'farmer');
	const hasFinance = $derived(garden.state.finance.length > 0);

	const weatherCoords = $derived({
		lat: typeof garden.state.farm.lat === 'number' ? garden.state.farm.lat : DEFAULT_COORDS.lat,
		lng: typeof garden.state.farm.lng === 'number' ? garden.state.farm.lng : DEFAULT_COORDS.lng,
		label: garden.farm.location?.trim() || DEFAULT_COORDS.label
	});
	const liveWeather = $derived(agronomy.weather?.current ?? null);
	const weatherEnabled = $derived(settings.state.weather.showOnDashboard);

	onMount(() => {
		if (weatherEnabled) agronomy.fetchWeather(weatherCoords.lat, weatherCoords.lng, false);
	});

	$effect(() => {
		if (!browser || !weatherEnabled) return;
		const minutes = Math.max(1, settings.state.weather.refreshMinutes);
		const id = setInterval(() => {
			agronomy.fetchWeather(weatherCoords.lat, weatherCoords.lng, true);
		}, minutes * 60_000);
		return () => clearInterval(id);
	});
</script>

<svelte:head><title>Dashboard · GardenOS</title></svelte:head>

<div class="space-y-5 pb-8 sm:space-y-6">
	<!-- Local mode banner (dismissible) -->
	{#if !settings.isLoggedIn && !bannerDismissed}
		<div
			class="bento-card fade-up flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5"
		>
			<div
				class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)]"
			>
				<Icon name="key-round" size={16} />
			</div>
			<div class="min-w-[200px] flex-1">
				<div class="text-sm font-semibold">You're viewing in local mode</div>
				<div class="text-muted text-xs">
					Create a Nostr identity to own your data and sync across devices &amp; relays.
				</div>
			</div>
			<div class="flex w-full items-center gap-2 sm:w-auto">
				<a
					href="/login"
					class="btn-ghost flex-1 rounded-full px-3.5 py-1.5 text-center text-xs font-semibold sm:flex-none"
				>
					Sign in
				</a>
				<a
					href="/register"
					class="btn-accent flex flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold sm:flex-none"
				>
					<Icon name="user-plus" size={13} />Create identity
				</a>
				<button
					type="button"
					aria-label="Dismiss local mode notice"
					onclick={() => (bannerDismissed = true)}
					class="text-muted hover:text-fg rounded-full p-1.5 transition hover:bg-[var(--surface-2)]"
				>
					<Icon name="x" size={14} />
				</button>
			</div>
		</div>
	{/if}

	<!-- Greeting & responsive action pills -->
	<div class="fade-up flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<div class="mb-1.5 flex items-center gap-2">
				<span class="pulse-dot h-2 w-2 rounded-full bg-[var(--accent)]"></span>
				<span class="text-muted text-xs font-medium tracking-wider uppercase">
					{todayLabel(lang)}
				</span>
			</div>
			<h1 class="display-font text-2xl font-bold tracking-tight sm:text-3xl">
				{t(greetingKey)}, <span class="text-accent">{firstName}</span>
			</h1>
			<p class="text-muted mt-1 text-sm">
				{#if garden.farm.name}
					{t('dashboard.subtitle', { farm: garden.farm.name })}
				{:else}
					{t('dashboard.emptySubtitle')}
				{/if}
			</p>
		</div>

		<div class="grid grid-cols-3 gap-2 sm:flex sm:items-center">
			<a
				href="/simulator"
				class="btn-ghost flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold sm:text-sm"
			>
				<Icon name="flask-conical" size={14} class="text-accent" />
				<span class="truncate">{t('nav.simulator')}</span>
			</a>
			<button
				type="button"
				class="btn-ghost flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold sm:text-sm"
				onclick={openAiPlanner}
			>
				<Icon name="sparkles" size={14} class="text-accent" />
				<span class="truncate">{t('ai.askAi')}</span>
			</button>
			<a
				href="/plantings"
				class="btn-accent flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold sm:text-sm"
			>
				<Icon name="plus" size={14} />
				<span class="truncate">{t('dashboard.addPlanting')}</span>
			</a>
		</div>
	</div>

	<!-- Environment / Weather Pill Strip -->
	{#if weatherEnabled}
		<WeatherStrip
			tempC={liveWeather?.temperatureC ?? null}
			humidityPct={liveWeather?.humidityPct ?? null}
			windKmh={liveWeather?.windSpeedKmh ?? null}
			precipMm={liveWeather?.precipitationMm ?? null}
			weatherCode={liveWeather?.weatherCode ?? null}
			location={weatherCoords.label}
			loading={agronomy.weatherLoading}
			offline={agronomy.weatherOffline}
			source={agronomy.weatherSource}
		/>
	{/if}

	<!-- TOP ASYMMETRIC BENTO ROW (12 cols on xl, stacked cleanly on mobile) -->
	<div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
		<!-- Col 1–4: Primary Farm Balance & Holdings Bento Card -->
		<div class="bento-card flex flex-col justify-between p-5 xl:col-span-4">
			<div>
				<div class="flex items-center justify-between">
					<span class="text-muted text-xs font-medium">{t('dashboard.kpiProfit')}</span>
					<span
						class="rounded-full bg-[var(--accent-dim)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]"
					>
						{settings.state.locale.currency}
					</span>
				</div>
				<div class="display-font mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
					{currency(garden.netProfit, settings.state.locale.currency, lang)}
				</div>
				<div class="mt-1.5 flex items-center gap-2 text-xs">
					<span
						class="rounded-full bg-[var(--positive)]/15 px-2 py-0.5 font-semibold text-[var(--positive)]"
					>
						{t('dashboard.totalIncome')}: {compactCurrency(
							garden.totalIncome,
							settings.state.locale.currency,
							lang
						)}
					</span>
				</div>

				<!-- Dual pill CTAs -->
				<div class="mt-4 grid grid-cols-2 gap-2.5">
					<a
						href="/harvest"
						class="btn-accent flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold"
					>
						<Icon name="shopping-basket" size={14} />
						<span>{t('dashboard.recordHarvest')}</span>
					</a>
					<button
						type="button"
						class="btn-ghost flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold"
						onclick={() => openQuickLog()}
					>
						<Icon name="zap" size={14} />
						<span>{t('dashboard.quickLog')}</span>
					</button>
				</div>
			</div>

			<!-- 3 Mini Holdings Sub-cards -->
			<div class="mt-5 border-t border-[var(--border)] pt-4">
				<div
					class="text-muted mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase"
				>
					<span>{t('dashboard.holdings')}</span>
					<span>{garden.state.plots.length} {t('nav.land')}</span>
				</div>
				<div class="grid grid-cols-3 gap-2">
					<a
						href="/inventory"
						class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 transition hover:border-[var(--accent)]/50"
					>
						<div class="text-muted truncate text-[10px]">{t('dashboard.inventoryValue')}</div>
						<div class="display-font mt-1 truncate text-sm font-bold tabular-nums">
							{compactCurrency(garden.inventoryValue, settings.state.locale.currency, lang)}
						</div>
					</a>
					<a
						href="/assets"
						class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 transition hover:border-[var(--accent)]/50"
					>
						<div class="text-muted truncate text-[10px]">{t('dashboard.assetValue')}</div>
						<div class="display-font mt-1 truncate text-sm font-bold tabular-nums">
							{compactCurrency(garden.assetValue, settings.state.locale.currency, lang)}
						</div>
					</a>
					<a
						href="/orchards"
						class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 transition hover:border-[var(--accent)]/50"
					>
						<div class="text-muted truncate text-[10px]">{t('nav.orchards')}</div>
						<div class="display-font mt-1 truncate text-sm font-bold tabular-nums">
							{garden.state.orchardTrees.length} 🌳
						</div>
					</a>
				</div>
			</div>
		</div>

		<!-- Col 5–8: 2×2 KPI Bento Cluster (1 Primary-Accent Hero + 3 Neutral Cards) -->
		<div class="grid grid-cols-2 gap-3.5 xl:col-span-4">
			<!-- Highlighted Hero KPI using active Primary Theme Color -->
			<a href="/harvest" class="bento-hero-accent flex flex-col justify-between p-4 sm:p-5">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-semibold opacity-90">{t('dashboard.kpiHarvest')}</span>
					<span class="flex h-8 w-8 items-center justify-center rounded-full bg-black/15">
						<Icon name="shopping-basket" size={15} />
					</span>
				</div>
				<div class="mt-4">
					<div class="display-font text-2xl font-bold tabular-nums sm:text-3xl">
						{number(garden.seasonHarvestKg, lang)} <span class="text-sm font-medium">kg</span>
					</div>
					<div class="mt-1 text-[11px] font-medium opacity-85">
						{readyCount}
						{t('dashboard.readyToHarvest')}
					</div>
				</div>
			</a>

			<!-- Active Plantings -->
			<a
				href="/plantings"
				class="bento-card flex flex-col justify-between p-4 hover:border-[var(--accent)]/50 sm:p-5"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-muted text-xs font-medium">{t('dashboard.kpiActivePlantings')}</span>
					<span
						class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-dim)] text-[var(--accent)]"
					>
						<Icon name="sprout" size={15} />
					</span>
				</div>
				<div class="mt-4">
					<div class="display-font text-2xl font-bold tabular-nums sm:text-3xl">{activeCount}</div>
					<div class="mt-1 text-[11px] font-medium text-[var(--accent)]">
						{garden.seasonProgress}% {t('dashboard.grown')}
					</div>
				</div>
			</a>

			<!-- Pending Tasks -->
			<a
				href="/tasks"
				class="bento-card flex flex-col justify-between p-4 hover:border-[var(--accent)]/50 sm:p-5"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-muted text-xs font-medium">{t('dashboard.kpiTasks')}</span>
					<span
						class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--warning)]"
					>
						<Icon name="list-checks" size={15} />
					</span>
				</div>
				<div class="mt-4">
					<div class="display-font text-2xl font-bold tabular-nums sm:text-3xl">{pendingCount}</div>
					<div class="text-muted mt-1 text-[11px]">{t('nav.tasks')}</div>
				</div>
			</a>

			<!-- Alerts (Low stock + Maintenance) -->
			<a
				href="/inventory"
				class="bento-card flex flex-col justify-between p-4 hover:border-[var(--accent)]/50 sm:p-5"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-muted text-xs font-medium">{t('dashboard.lowStock')}</span>
					<span
						class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--warning)]"
					>
						<Icon name="package-x" size={15} />
					</span>
				</div>
				<div class="mt-4">
					<div
						class="display-font text-2xl font-bold tabular-nums sm:text-3xl"
						class:text-warning={alertCount > 0}
					>
						{alertCount}
					</div>
					<div class="text-muted mt-1 truncate text-[11px]">
						{garden.lowStockItems.length} stock · {garden.maintenanceDue.length} maint.
					</div>
				</div>
			</a>
		</div>

		<!-- Col 9–12: Income vs Spending Cashflow Chart -->
		<div class="bento-card flex flex-col justify-between p-5 xl:col-span-4">
			<div class="mb-4 flex flex-wrap items-start justify-between gap-2">
				<div>
					<h2 class="text-sm font-semibold sm:text-base">{t('dashboard.incomeVsSpending')}</h2>
					<p class="text-muted text-xs">Cashflow trend (8 months)</p>
				</div>
				<div
					class="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5"
				>
					{#each periods as p (p.key)}
						<button
							type="button"
							class="rounded-full px-2.5 py-1 text-[11px] font-semibold transition {period === p.key
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'text-muted hover:text-[var(--fg)]'}"
							onclick={() => (period = p.key)}
						>
							{p.label}
						</button>
					{/each}
				</div>
			</div>

			{#if hasFinance}
				<div class="mb-3 flex items-center gap-4 text-xs">
					<span class="flex items-center gap-1.5 text-[var(--muted)]">
						<span class="h-2.5 w-2.5 rounded-full bg-[var(--accent)]"></span>Income
					</span>
					<span class="flex items-center gap-1.5 text-[var(--muted)]">
						<span class="h-2.5 w-2.5 rounded-full bg-[var(--negative)]"></span>Spending
					</span>
				</div>
				<AreaChart income={chartIncome} expense={chartExpense} labels={chartLabels} />
			{:else}
				<div class="flex flex-1 flex-col items-center justify-center gap-2.5 py-10 text-center">
					<div class="icon-box flex h-10 w-10 items-center justify-center rounded-2xl">
						<Icon name="trending-up" size={18} class="text-accent" />
					</div>
					<p class="text-muted text-xs">{t('common.noData')}</p>
					<a
						href="/finance"
						class="btn-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
					>
						<Icon name="plus" size={12} />Record Entry
					</a>
				</div>
			{/if}
		</div>
	</div>

	<!-- MIDDLE ROW: Active Crops & Plots (7-Segment Pill Growth Cards — Swipeable on Mobile) -->
	<section class="space-y-3">
		<div class="flex items-center justify-between gap-2">
			<div>
				<h2 class="text-base font-semibold">{t('dashboard.activePlots')}</h2>
				<p class="text-muted text-xs">{garden.state.plots.length} spaces under cultivation</p>
			</div>
			<a
				href="/land"
				class="btn-ghost flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
			>
				<Icon name="plus" size={12} /><span>{t('land.add')}</span>
			</a>
		</div>

		{#if plotCards.length}
			<div
				class="no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4"
			>
				{#each plotCards as card (card.id)}
					<SegmentedCropCard
						href="/plantings"
						plotName={card.name}
						cropName={card.cropName}
						species={card.species}
						family={card.family}
						progress={card.progress}
						stage={card.stage}
					/>
				{/each}
			</div>
		{:else}
			<div class="bento-card p-6">
				<EmptyState icon="map-pin" title={t('land.emptyTitle')} description={t('land.emptyDesc')}>
					<a href="/land" class="btn-accent rounded-full px-4 py-2 text-sm font-semibold">
						{t('land.add')}
					</a>
				</EmptyState>
			</div>
		{/if}
	</section>

	<!-- UPCOMING TASKS WEEKLY SCHEDULE (shown when tasks exist or tasks module is enabled) -->
	{#if settings.isFeatureEnabled('tasks') || garden.state.tasks.length > 0}
		<UpcomingTasksSchedule
			tasks={garden.state.tasks}
			compact={true}
			onAddTask={(dueDate) => openQuickLog(dueDate)}
			onSelectTask={() => goto('/tasks')}
		/>
	{/if}

	<!-- BOTTOM BENTO ROW: Season Progress Bar (Left) + Searchable Recent Activities (Right) -->
	<div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
		<!-- Season Plan & Hatched Progress Limit Card -->
		<div class="bento-card flex flex-col justify-between p-5 lg:col-span-4">
			<div>
				<div class="flex items-center justify-between">
					<div>
						<h2 class="text-base font-semibold">{t('dashboard.seasonPlan')}</h2>
						<p class="text-muted text-xs">Growing cycle progress</p>
					</div>
					<a
						href="/simulator"
						class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] transition hover:border-[var(--accent)]"
						aria-label="Open Simulator"
					>
						<Icon name="arrow-up-right" size={14} />
					</a>
				</div>

				<!-- Hatched modern progress bar -->
				<div class="mt-4">
					<div class="hatched-track h-3.5 w-full overflow-hidden rounded-full">
						<div
							class="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
							style="width: {garden.seasonProgress}%"
						></div>
					</div>
					<div class="mt-2 flex items-center justify-between text-xs">
						<span class="font-semibold text-[var(--fg)]">
							{garden.seasonProgress}% {t('dashboard.grown')}
						</span>
						<span class="text-muted">{activeCount} {t('dashboard.kpiActivePlantings')}</span>
					</div>
				</div>

				<div class="my-5 flex items-center justify-center">
					<ProgressRing value={garden.seasonProgress} label={t('dashboard.grown')} />
				</div>
			</div>

			<a
				href="/simulator"
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold sm:text-sm"
			>
				<Icon name="flask-conical" size={14} />
				<span>{t('nav.simulator')}</span>
			</a>
		</div>

		<!-- Searchable Recent Farm Activities Table / List -->
		<div class="bento-card p-5 lg:col-span-8">
			<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="text-base font-semibold">{t('dashboard.recentActivity')}</h2>
					<p class="text-muted text-xs">Latest farm events</p>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<div class="relative flex-1 sm:w-48 sm:flex-none">
						<Icon
							name="search"
							size={13}
							class="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
						/>
						<input
							type="search"
							bind:value={activitySearch}
							placeholder={t('common.search')}
							class="w-full rounded-full border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pr-3 pl-8 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
						/>
					</div>
					<div
						class="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px]"
					>
						{#each ['all', 'positive', 'expense'] as const as f (f)}
							<button
								type="button"
								class="rounded-full px-2.5 py-1 font-semibold capitalize transition {activityFilter ===
								f
									? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
									: 'text-muted hover:text-[var(--fg)]'}"
								onclick={() => (activityFilter = f)}
							>
								{f}
							</button>
						{/each}
					</div>
				</div>
			</div>

			{#if filteredActivity.length}
				<div class="divide-y divide-[var(--border)]">
					{#each filteredActivity.slice(0, 7) as item (item.id)}
						<div class="flex items-center gap-3 py-3 transition hover:bg-[var(--surface)]">
							<div
								class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl {item.positive ===
								false
									? 'bg-[var(--negative)]/15 text-[var(--negative)]'
									: 'bg-[var(--accent-dim)] text-[var(--accent)]'}"
							>
								<Icon name={item.icon} size={15} />
							</div>
							<div class="min-w-0 flex-1">
								<div class="truncate text-sm font-semibold text-[var(--fg)]">{item.title}</div>
								<div class="text-muted truncate text-xs">{item.detail}</div>
							</div>
							{#if item.amount !== undefined}
								<div class="shrink-0 text-right">
									<div
										class="font-mono text-sm font-semibold tabular-nums {item.positive === false
											? 'text-[var(--negative)]'
											: 'text-[var(--positive)]'}"
									>
										{item.positive === false ? '-' : '+'}{number(item.amount, lang)}
										<span class="text-xs font-normal">{item.amountUnit}</span>
									</div>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{:else}
				<div class="flex flex-1 flex-col items-center justify-center gap-2.5 py-10 text-center">
					<div class="icon-box flex h-10 w-10 items-center justify-center rounded-2xl">
						<Icon name="trending-up" size={18} class="text-accent" />
					</div>
					<p class="text-muted text-xs">{t('common.noData')}</p>
					<a
						href="/finance"
						class="btn-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
					>
						<Icon name="plus" size={12} />Record Entry
					</a>
				</div>
			{/if}
		</div>
	</div>
</div>

<QuickLogModal bind:open={quickLogOpen} initialDueDate={quickLogDueDate} />
