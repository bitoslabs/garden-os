<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import ListToolbar from '$lib/components/list/ListToolbar.svelte';
	import Pagination from '$lib/components/list/Pagination.svelte';
	import SortableTh from '$lib/components/list/SortableTh.svelte';
	import RowActions from '$lib/components/list/RowActions.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GrowthTimeline from '$lib/components/charts/GrowthTimeline.svelte';
	import ActivityLog from '$lib/components/charts/ActivityLog.svelte';
	import PlantingLivePreview from '$lib/components/simulator/PlantingLivePreview.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { date as fmtDate, relTime, number } from '$lib/utils/format';
	import { t, locale } from '$lib/utils/i18n.svelte';
	import { goto } from '$app/navigation';
	import type { Planting, GrowthStage, ActivityType, PlantingActivity } from '$lib/types/garden';
	import type { RowAction } from '$lib/components/list/RowActions.svelte';

	const STAGES: GrowthStage[] = [
		'planned',
		'seeded',
		'germinating',
		'seedling',
		'vegetative',
		'flowering',
		'fruiting',
		'ready',
		'harvested'
	];
	const stageColor: Record<GrowthStage, string> = {
		planned: 'text-muted-2',
		seeded: 'text-info',
		germinating: 'text-info',
		seedling: 'text-info',
		vegetative: 'text-accent',
		flowering: 'text-warning',
		fruiting: 'text-warning',
		ready: 'text-positive',
		harvested: 'text-muted'
	};
	// ---- status filter (applied before the shared list controls) ----
	let filter = $state<'active' | 'ready' | 'all'>('active');
	const filterItems = [
		{ value: 'active', label: t('plantings.tabActive') },
		{ value: 'ready', label: t('plantings.tabReady') },
		{ value: 'all', label: t('plantings.tabAll') }
	] as const;
	const tabFiltered = $derived(
		filter === 'ready'
			? garden.state.plantings.filter((p) => p.stage === 'ready')
			: filter === 'active'
				? garden.state.plantings.filter((p) => p.stage !== 'harvested')
				: garden.state.plantings
	);

	/** latest activity per planting (for the "last care" column) */
	const lastCareByPlanting = $derived.by<Record<string, PlantingActivity | undefined>>(() => {
		const latest: Record<string, PlantingActivity | undefined> = {};
		for (const activity of garden.state.activities) {
			if (!latest[activity.plantingId] || activity.date > latest[activity.plantingId]!.date) {
				latest[activity.plantingId] = activity;
			}
		}
		return latest;
	});

	// ---- shared list controls: search + multi-field sort + grid/table ----
	const controls = createListControls<Planting>({
		items: () => tabFiltered,
		search: (p, q) =>
			(garden.cropById[p.cropId]?.name ?? '').toLowerCase().includes(q) ||
			(garden.plotById[p.plotId]?.name ?? '').toLowerCase().includes(q),
		sortOptions: () => [
			{
				key: 'crop',
				label: t('plantings.crop'),
				value: (p) => garden.cropById[p.cropId]?.name ?? ''
			},
			{
				key: 'plot',
				label: t('plantings.plot'),
				value: (p) => garden.plotById[p.plotId]?.name ?? ''
			},
			{ key: 'stage', label: t('plantings.stage'), value: (p) => STAGES.indexOf(p.stage) },
			{ key: 'progress', label: t('plantings.progress'), value: (p) => p.progress },
			{ key: 'planted', label: t('plantings.planted'), value: (p) => p.plantedAt }
		],
		defaultSortKey: 'planted',
		defaultSortDir: 'desc',
		defaultViewMode: 'grid',
		storageKey: 'plantings'
	});

	function nextStage(p: Planting): GrowthStage | null {
		const i = STAGES.indexOf(p.stage);
		const next = i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1] : null;
		// Harvesting needs a quantity, unit, and quality grade, so the quick
		// stage control stops at Ready. Saving the harvest record marks it done.
		return next === 'harvested' ? null : next;
	}
	function advance(p: Planting) {
		const next = nextStage(p);
		if (!next) return;
		garden.setPlantingStage(p.id, next);
		ui.info(t('plantings.stageUpdated', { stage: t(`enums.stage.${next}`) }));
	}

	// ---- add / edit ----
	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		plotId: '',
		cropId: '',
		method: 'seed' as Planting['method'],
		stage: 'seeded' as GrowthStage,
		quantity: 50,
		unit: 'piece' as Planting['unit'],
		date: new Date().toISOString().slice(0, 10)
	});

	function openCreate() {
		editingId = null;
		form = {
			plotId: garden.state.plots[0]?.id ?? '',
			cropId: garden.state.crops[0]?.id ?? '',
			method: 'seed',
			stage: 'seeded',
			quantity: 50,
			unit: 'piece',
			date: new Date().toISOString().slice(0, 10)
		};
		open = true;
	}
	function openEdit(p: Planting) {
		editingId = p.id;
		form = {
			plotId: p.plotId,
			cropId: p.cropId,
			method: p.method,
			stage: p.stage,
			quantity: p.quantity,
			unit: p.unit,
			date: p.plantedAt.slice(0, 10)
		};
		open = true;
	}
	function save() {
		if (!form.plotId || !form.cropId) return;
		const plantedAt = form.date
			? new Date(`${form.date}T12:00:00`).toISOString()
			: new Date().toISOString();
		const payload = {
			plotId: form.plotId,
			cropId: form.cropId,
			method: form.method,
			stage: form.stage,
			quantity: form.quantity,
			unit: form.unit,
			plantedAt
		};
		if (editingId) {
			garden.updatePlanting(editingId, payload);
			ui.success(t('crud.saved'));
		} else {
			garden.addPlanting(payload);
			ui.success(t('crud.created'));
		}
		open = false;
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removePlanting(delTarget);
			ui.success(t('crud.deleted'));
		}
	}

	// ---- detail modal ----
	let detailOpen = $state(false);
	let detailId = $state<string | null>(null);
	const detailPlanting = $derived(garden.state.plantings.find((p) => p.id === detailId) ?? null);
	const detailHarvests = $derived(
		detailPlanting ? garden.state.harvests.filter((h) => h.plantingId === detailPlanting.id) : []
	);
	function openDetail(p: Planting) {
		detailId = p.id;
		detailOpen = true;
	}

	// ---- activity (care) log ----
	let actOpen = $state(false);
	function addDaysIso(baseDate: string, days: number): string {
		const d = new Date(baseDate || new Date().toISOString().slice(0, 10));
		d.setDate(d.getDate() + days);
		return d.toISOString().slice(0, 10);
	}
	let actForm = $state({
		plantingId: '',
		type: 'watering' as ActivityType,
		date: new Date().toISOString().slice(0, 10),
		note: '',
		inputId: '',
		inputQty: 0,
		scheduleFollowUp: false,
		followUpDate: addDaysIso(new Date().toISOString().slice(0, 10), 3)
	});
	const usesInput = $derived(actForm.type === 'fertilizing' || actForm.type === 'pest_treatment');
	function openActivity(p?: Planting) {
		const today = new Date().toISOString().slice(0, 10);
		actForm = {
			plantingId: p?.id ?? detailPlanting?.id ?? '',
			type: 'watering',
			date: today,
			note: '',
			inputId: '',
			inputQty: 0,
			scheduleFollowUp: false,
			followUpDate: addDaysIso(today, 3)
		};
		actOpen = true;
	}
	function activityToTaskCategory(
		type: ActivityType
	): 'planting' | 'irrigation' | 'pest' | 'other' {
		if (type === 'watering') return 'irrigation';
		if (type === 'pest_treatment') return 'pest';
		if (type === 'fertilizing' || type === 'weeding' || type === 'pruning') return 'planting';
		return 'other';
	}
	function saveActivity() {
		if (!actForm.plantingId) return;
		const item = actForm.inputId
			? garden.state.inventory.find((i) => i.id === actForm.inputId)
			: undefined;
		garden.addActivity({
			plantingId: actForm.plantingId,
			type: actForm.type,
			date: new Date(actForm.date).toISOString(),
			note: actForm.note || undefined,
			inputId: usesInput && actForm.inputId ? actForm.inputId : undefined,
			inputQty: usesInput && actForm.inputId && actForm.inputQty > 0 ? actForm.inputQty : undefined,
			inputUnit: usesInput && item ? item.unit : undefined
		});
		if (actForm.scheduleFollowUp && actForm.followUpDate) {
			const planting = garden.state.plantings.find((p) => p.id === actForm.plantingId);
			const crop = planting ? garden.cropById[planting.cropId] : undefined;
			const typeLabel = t('enums.activityType.' + actForm.type);
			garden.addTask({
				title: crop ? `${crop.name} · ${typeLabel}` : typeLabel,
				description: actForm.note || undefined,
				status: 'todo',
				priority: 'medium',
				category: activityToTaskCategory(actForm.type),
				plotId: planting?.plotId,
				dueAt: new Date(actForm.followUpDate).toISOString()
			});
		}
		actOpen = false;
		ui.success(t('crud.created'));
	}

	function rowActions(p: Planting) {
		const items: RowAction[] = [
			{ label: t('plantings.viewDetails'), icon: 'eye', onSelect: () => openDetail(p) },
			{ label: t('plantings.logActivity'), icon: 'droplets', onSelect: () => openActivity(p) },
			{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(p) }
		];
		if (p.stage !== 'ready' && p.stage !== 'harvested') {
			items.push({
				label: t('plantings.advance'),
				icon: 'chevron-right',
				onSelect: () => advance(p)
			});
		}
		if (p.stage === 'ready') {
			items.push({
				label: t('plantings.harvest'),
				icon: 'shopping-basket',
				onSelect: () => goto(`/harvest?planting=${p.id}`)
			});
		}
		items.push({
			label: t('crud.delete'),
			icon: 'trash-2',
			danger: true,
			onSelect: () => {
				delTarget = p.id;
				delOpen = true;
			}
		});
		return [items];
	}
</script>

<svelte:head><title>{t('plantings.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.cultivation')}
		title={t('plantings.title')}
		subtitle={t('plantings.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}><Icon name="plus" size={12} />{t('plantings.add')}</button
			>
		{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('common.total')}</div>
			<AnimatedMetric value={garden.state.plantings.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('plantings.active')}</div>
			<AnimatedMetric value={garden.activePlantings.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('plantings.ready')}</div>
			<AnimatedMetric value={garden.state.plantings.filter((p) => p.stage === 'ready').length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.2}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('plantings.avgProgress')}
			</div>
			<AnimatedMetric value={garden.seasonProgress} suffix="%" />
		</GlassCard>
	</div>

	{#if controls.viewMode === 'grid' || !controls.list.length}
		<ListToolbar
			bind:search={controls.search}
			sortKey={controls.sortKey}
			sortDir={controls.sortDir}
			viewMode={controls.viewMode}
			sortItems={controls.sortItems}
			searchPlaceholder={t('common.search')}
			applySort={controls.applySort}
			setViewMode={controls.setViewMode}
			delay={0.25}
			class="mb-4"
		>
			<div class="border-app bg-surface flex shrink-0 items-center gap-1 rounded-lg border p-1">
				{#each filterItems as item (item.value)}
					<button
						class="rounded-md px-3 py-1.5 text-xs font-medium transition {filter === item.value
							? 'bg-surface-2 text-fg'
							: 'text-muted'}"
						onclick={() => (filter = item.value)}>{item.label}</button
					>
				{/each}
			</div>
		</ListToolbar>
	{/if}

	{#if controls.list.length && controls.viewMode === 'grid'}
		<!-- GRID VIEW -->
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each controls.pagedList as p (p.id)}
				{@const crop = garden.cropById[p.cropId]}
				{@const plot = garden.plotById[p.plotId]}
				{@const care = lastCareByPlanting[p.id]}
				<GlassCard hover class="p-5 {p.stage === 'ready' ? 'border-[var(--accent)]' : ''}">
					<div class="mb-3 flex items-start justify-between">
						<div class="flex items-center gap-2.5">
							<div class="bg-surface-2 flex h-11 w-11 items-center justify-center rounded-xl">
								<Icon name="sprout" size={16} class="text-accent" />
							</div>
							<div>
								<h3 class="text-lg font-semibold">{crop?.name ?? '—'}</h3>
								<div class="text-muted text-xs">
									{plot?.name ?? '—'} · {t('enums.method.' + p.method)} · {t('plantings.planted')}
									{relTime(p.plantedAt)}
								</div>
							</div>
						</div>
						<RowActions actions={rowActions(p)} />
					</div>

					<div class="mb-1.5 flex items-center justify-between text-xs">
						<span class="font-semibold {stageColor[p.stage]}">{t('enums.stage.' + p.stage)}</span>
						<span class="text-muted">{p.progress}%</span>
					</div>
					<div class="bg-surface-2 mb-3 h-2 overflow-hidden rounded-full">
						<div class="progress-fill" style={`width: ${p.progress}%`}></div>
					</div>

					<div class="text-muted mb-3 flex items-center gap-1.5 text-[11px]">
						<Icon name="heart-pulse" size={11} class="text-accent" />
						<span>{t('plantings.lastCare')}:</span>
						{#if care}
							<span class="text-fg"
								>{t('enums.activityType.' + care.type)} · {relTime(care.date)}</span
							>
						{:else}
							<span>{t('plantings.noCare')}</span>
						{/if}
					</div>

					{#if p.expectedHarvest}
						<div class="text-muted mb-3 text-[11px]">~{fmtDate(p.expectedHarvest)}</div>
					{/if}

					<div class="flex items-center gap-2 pt-1">
						{#if p.stage !== 'harvested'}
							<button
								class="btn-accent flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
								onclick={() => openActivity(p)}
								><Icon name="plus" size={10} />{t('plantings.logActivity')}</button
							>
						{/if}
						{#if p.stage !== 'harvested' && p.stage !== 'ready'}
							<button
								class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
								onclick={() => advance(p)}
								><Icon name="chevron-right" size={10} />{t('plantings.advance')}</button
							>
						{/if}
						{#if p.stage === 'ready'}
							<button
								class="btn-accent flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
								onclick={() => goto(`/harvest?planting=${p.id}`)}
								><Icon name="shopping-basket" size={10} />{t('plantings.harvest')}</button
							>
						{/if}
					</div>
				</GlassCard>
			{/each}
		</div>
	{:else if controls.list.length}
		<!-- TABLE VIEW -->
		<GlassCard class="list-workspace overflow-hidden" delay={0.25}>
			<ListToolbar
				bind:search={controls.search}
				sortKey={controls.sortKey}
				sortDir={controls.sortDir}
				viewMode={controls.viewMode}
				sortItems={controls.sortItems}
				searchPlaceholder={t('common.search')}
				applySort={controls.applySort}
				setViewMode={controls.setViewMode}
				embedded
			>
				<div class="border-app bg-surface flex shrink-0 items-center gap-1 rounded-lg border p-1">
					{#each filterItems as item (item.value)}
						<button
							class="rounded-md px-3 py-1.5 text-xs font-medium transition {filter === item.value
								? 'bg-surface-2 text-fg'
								: 'text-muted'}"
							onclick={() => (filter = item.value)}>{item.label}</button
						>
					{/each}
				</div>
			</ListToolbar>
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="text-muted border-app border-b text-xs tracking-wider uppercase">
							<SortableTh
								column="crop"
								active={controls.sortKey === 'crop'}
								direction={controls.sortDir}
								applySort={controls.applySort}>{t('plantings.crop')}</SortableTh
							>
							<SortableTh
								column="plot"
								active={controls.sortKey === 'plot'}
								direction={controls.sortDir}
								applySort={controls.applySort}>{t('plantings.plot')}</SortableTh
							>
							<SortableTh
								column="stage"
								active={controls.sortKey === 'stage'}
								direction={controls.sortDir}
								applySort={controls.applySort}>{t('plantings.stage')}</SortableTh
							>
							<SortableTh
								column="progress"
								active={controls.sortKey === 'progress'}
								direction={controls.sortDir}
								align="right"
								applySort={controls.applySort}>{t('plantings.progress')}</SortableTh
							>
							<SortableTh
								column="planted"
								active={controls.sortKey === 'planted'}
								direction={controls.sortDir}
								applySort={controls.applySort}>{t('plantings.planted')}</SortableTh
							>
							<th class="px-5 py-3 text-left font-semibold">{t('plantings.lastCare')}</th>
							<th class="w-10 px-5 py-3"></th>
						</tr>
					</thead>
					<tbody>
						{#each controls.pagedList as p (p.id)}
							{@const care = lastCareByPlanting[p.id]}
							<tr
								class="border-app transaction-row border-b last:border-0 {p.stage === 'ready'
									? 'border-l-2 border-l-[var(--accent)]'
									: ''}"
							>
								<td class="px-5 py-4">
									<div class="flex items-center gap-3">
										<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-lg">
											<Icon name="sprout" size={14} class="text-accent" />
										</div>
										<div>
											<div class="font-semibold">{garden.cropById[p.cropId]?.name ?? '—'}</div>
											<div class="text-muted text-xs">{t('enums.method.' + p.method)}</div>
										</div>
									</div>
								</td>
								<td class="text-muted px-5 py-4">{garden.plotById[p.plotId]?.name ?? '—'}</td>
								<td class="px-5 py-4">
									<div class="flex flex-wrap items-center gap-2">
										<span class="font-medium whitespace-nowrap {stageColor[p.stage]}"
											>{t('enums.stage.' + p.stage)}</span
										>
										{#if p.stage !== 'harvested' && p.stage !== 'ready'}
											<button
												type="button"
												class="text-accent inline-flex items-center gap-0.5 text-[11px] font-semibold whitespace-nowrap hover:underline"
												onclick={() => advance(p)}
											>
												{t('plantings.next')}
												<Icon name="chevron-right" size={10} />
											</button>
										{:else if p.stage === 'ready'}
											<button
												class="text-accent inline-flex items-center gap-0.5 text-[11px] font-semibold whitespace-nowrap hover:underline"
												onclick={() => goto(`/harvest?planting=${p.id}`)}
											>
												<Icon name="shopping-basket" size={10} />{t('plantings.harvest')}
											</button>
										{/if}
									</div>
								</td>
								<td class="px-5 py-4 text-right">
									<div class="flex items-center justify-end gap-2">
										<span class="text-muted w-8 text-right text-xs">{p.progress}%</span>
										<div class="bg-surface-2 h-1.5 w-20 overflow-hidden rounded-full">
											<div class="progress-fill" style={`width: ${p.progress}%`}></div>
										</div>
									</div>
								</td>
								<td class="text-muted px-5 py-4 whitespace-nowrap">{relTime(p.plantedAt)}</td>
								<td class="px-5 py-4">
									{#if care}
										<div class="text-xs whitespace-nowrap">
											<div class="text-fg">{t('enums.activityType.' + care.type)}</div>
											<div class="text-muted text-[11px]">{relTime(care.date)}</div>
										</div>
									{:else}
										<span class="text-muted-2 text-xs">{t('plantings.noCare')}</span>
									{/if}
								</td>
								<td class="px-5 py-4 text-right whitespace-nowrap">
									<div class="inline-flex items-center justify-end gap-1.5">
										{#if p.stage !== 'harvested'}
											<button
												class="btn-accent inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
												onclick={() => openActivity(p)}
												><Icon name="plus" size={10} />{t('plantings.logActivity')}</button
											>
										{/if}
										<button
											class="text-muted hover:bg-surface-2 hover:text-accent inline-flex h-8 w-8 items-center justify-center rounded-full transition"
											title={t('plantings.viewDetails')}
											onclick={() => openDetail(p)}><Icon name="eye" size={14} /></button
										>
										<RowActions actions={rowActions(p)} />
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</GlassCard>
	{:else}
		<GlassCard delay={0.3}>
			<EmptyState
				icon="sprout"
				title={controls.search ? t('crud.noResults') : t('plantings.emptyTitle')}
				description={controls.search ? '' : t('plantings.emptyDesc')}
			>
				{#if !controls.search}
					<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={openCreate}
						>{t('plantings.add')}</button
					>
				{/if}
			</EmptyState>
		</GlassCard>
	{/if}

	<!-- add / edit modal -->
	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('plantings.addTitle')}>
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.crop')}</span>
				<select bind:value={form.cropId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
					{#each garden.state.crops as c (c.id)}
						<option value={c.id}>{c.name}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.plot')}</span>
				<select bind:value={form.plotId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
					{#each garden.state.plots as pl (pl.id)}
						<option value={pl.id}>{pl.name}</option>
					{/each}
				</select>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.method')}</span>
					<select
						bind:value={form.method}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['seed', 'seedling', 'cutting'] as m (m)}
							<option value={m}>{t('enums.method.' + m)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase"
						>{t('plantings.initialStage')}</span
					>
					<select
						bind:value={form.stage}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each STAGES as s (s)}
							<option value={s}>{t('enums.stage.' + s)}</option>
						{/each}
					</select>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.plantedDate')}</span
				>
				<input
					bind:value={form.date}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
				<span class="text-muted-2 mt-1 block text-[11px]">{t('plantings.plantedDateOptional')}</span
				>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.quantity')}</span>
					<input
						bind:value={form.quantity}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span>
					<select bind:value={form.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						{#each ['piece', 'kg', 'g', 'bunch'] as u (u)}
							<option value={u}>{t('enums.unit.' + u)}</option>
						{/each}
					</select>
				</label>
			</div>
		</div>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
					>{t('common.cancel')}</button
				>
				<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={save}
					>{t('common.save')}</button
				>
			</div>
		{/snippet}
	</Modal>

	<ConfirmModal bind:open={delOpen} onConfirm={doDelete} />

	<!-- detail modal: summary + growth timeline + related harvests + activity log -->
	<Modal bind:open={detailOpen} title={t('plantings.timeline')} maxWidth="max-w-xl">
		{#if detailPlanting}
			<div class="space-y-5">
				<!-- summary -->
				<div class="flex items-start gap-3">
					<div class="bg-surface-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
						<Icon name="sprout" size={16} class="text-accent" />
					</div>
					<div class="min-w-0 flex-1">
						<h3 class="text-lg font-semibold">
							{garden.cropById[detailPlanting.cropId]?.name ?? '—'}
						</h3>
						<div class="text-muted text-xs">
							{garden.plotById[detailPlanting.plotId]?.name} · {t(
								'enums.method.' + detailPlanting.method
							)} · {t('plantings.planted')}
							{relTime(detailPlanting.plantedAt)}
						</div>
					</div>
					<span
						class="rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap {stageColor[
							detailPlanting.stage
						]}">{t('enums.stage.' + detailPlanting.stage)}</span
					>
				</div>

				<!-- progress -->
				<div>
					<div class="mb-1.5 flex items-center justify-between text-xs">
						<span class="text-muted">{t('plantings.progress')}</span>
						<span class="text-accent font-semibold">{detailPlanting.progress}%</span>
					</div>
					<div class="bg-surface-2 h-2 overflow-hidden rounded-full">
						<div class="progress-fill" style={`width: ${detailPlanting.progress}%`}></div>
					</div>
				</div>

				<!-- live simulator preview (Day 1 -> Today -> Harvest) -->
				<PlantingLivePreview
					planting={detailPlanting}
					crop={garden.cropById[detailPlanting.cropId]}
					plot={garden.plotById[detailPlanting.plotId]}
					activities={garden.state.activities.filter((a) => a.plantingId === detailPlanting.id)}
				/>

				<!-- growth timeline -->
				<GrowthTimeline
					history={detailPlanting.stageHistory}
					current={detailPlanting.stage}
					plantedAt={detailPlanting.plantedAt}
					expectedHarvest={detailPlanting.expectedHarvest}
				/>

				<!-- related harvests -->
				{#if detailHarvests.length}
					<div>
						<div class="text-muted mb-2 text-xs tracking-wider uppercase">
							{t('plantings.relatedHarvests')}
						</div>
						<div class="space-y-2">
							{#each detailHarvests as h (h.id)}
								<div class="bg-surface-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm">
									<span class="text-muted flex-1">{fmtDate(h.harvestedAt)}</span>
									<span class="text-positive font-semibold whitespace-nowrap">
										+{number(h.quantity, locale(), { maximumFractionDigits: 1 })}
										{t('enums.unit.' + h.unit)}
									</span>
									<span
										class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {h.quality === 'A'
											? 'text-positive'
											: h.quality === 'B'
												? 'text-info'
												: 'text-muted'}">{h.quality}</span
									>
								</div>
							{/each}
						</div>
					</div>
				{/if}

				<!-- activity / care log -->
				<div>
					<div class="mb-2 flex items-center justify-between">
						<div class="text-muted text-xs tracking-wider uppercase">
							{t('plantings.activityLog')}
						</div>
						<button
							class="text-accent flex items-center gap-1 text-[11px] font-semibold hover:underline"
							onclick={() => openActivity()}
							><Icon name="plus" size={10} />{t('plantings.logActivity')}</button
						>
					</div>
					<ActivityLog plantingId={detailPlanting.id} />
				</div>
			</div>
		{/if}
		{#snippet footer()}
			<div class="flex w-full items-center justify-between gap-2">
				{#if detailPlanting && detailPlanting.stage !== 'harvested' && detailPlanting.stage !== 'ready'}
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm"
						onclick={() => advance(detailPlanting)}
						><Icon name="chevron-right" size={12} />{t('plantings.advance')}</button
					>
				{:else if detailPlanting && detailPlanting.stage === 'ready'}
					<button
						class="btn-accent flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={() => goto(`/harvest?planting=${detailPlanting.id}`)}
						><Icon name="shopping-basket" size={12} />{t('plantings.harvest')}</button
					>
				{:else}
					<div></div>
				{/if}
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (detailOpen = false)}
					>{t('common.close')}</button
				>
			</div>
		{/snippet}
	</Modal>

	<!-- activity (care) log modal -->
	<Modal bind:open={actOpen} title={t('plantings.logActivity')}>
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.title')}</span>
				<select
					bind:value={actForm.plantingId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				>
					{#each garden.activePlantings as p (p.id)}
						<option value={p.id}
							>{garden.cropById[p.cropId]?.name ?? '—'} · {garden.plotById[p.plotId]?.name ?? ''} · {t(
								'enums.stage.' + p.stage
							)}</option
						>
					{/each}
				</select>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.type')}</span>
					<select bind:value={actForm.type} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						{#each ['watering', 'fertilizing', 'pest_treatment', 'weeding', 'pruning', 'observation', 'other'] as x (x)}
							<option value={x}>{t('enums.activityType.' + x)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
					<input
						bind:value={actForm.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('common.notes')}</span>
				<textarea
					bind:value={actForm.note}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea>
			</label>
			{#if usesInput}
				<div class="grid grid-cols-2 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('plantings.inputUsed')}</span
						>
						<select
							bind:value={actForm.inputId}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>
							{#each garden.state.inventory as i (i.id)}
								<option value={i.id}>{i.name} ({i.stock} {t('enums.unit.' + i.unit)})</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.qtyUsed')}</span
						>
						<input
							bind:value={actForm.inputQty}
							type="number"
							step="0.1"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
				</div>
			{/if}
			{#if usesInput && actForm.inputId}
				<p class="text-muted flex items-center gap-1 text-[11px]">
					<Icon name="info" size={10} />{t('plantings.activityHint')}
				</p>
			{/if}

			<!-- Optional follow-up reminder task -->
			<div class="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
				<label class="flex cursor-pointer items-center justify-between gap-2">
					<span class="flex items-center gap-2 text-xs font-semibold text-[var(--fg)]">
						<Icon name="calendar-plus" size={14} class="text-accent" />
						{t('plantings.scheduleFollowUp')}
					</span>
					<input
						type="checkbox"
						bind:checked={actForm.scheduleFollowUp}
						class="h-4 w-4 accent-[var(--accent)]"
					/>
				</label>
				{#if actForm.scheduleFollowUp}
					<div class="mt-3 flex flex-wrap items-center gap-2">
						{#each [3, 7, 14] as d (d)}
							<button
								type="button"
								onclick={() => (actForm.followUpDate = addDaysIso(actForm.date, d))}
								class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition {actForm.followUpDate ===
								addDaysIso(actForm.date, d)
									? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
									: 'border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--fg)]'}"
							>
								+{d}d
							</button>
						{/each}
						<input
							type="date"
							bind:value={actForm.followUpDate}
							class="input-glass ml-auto rounded-lg px-2.5 py-1 text-xs"
						/>
					</div>
				{/if}
			</div>
		</div>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (actOpen = false)}
					>{t('common.cancel')}</button
				>
				<button
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
					disabled={!actForm.plantingId}
					onclick={saveActivity}>{t('common.save')}</button
				>
			</div>
		{/snippet}
	</Modal>
</div>
