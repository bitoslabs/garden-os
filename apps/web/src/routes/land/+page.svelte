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
	import BedPlannerPanel from '$lib/components/planning/BedPlannerPanel.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { number } from '$lib/utils/format';
	import { t } from '$lib/utils/i18n.svelte';
	import type { Plot, SpaceType } from '$lib/types/garden';

	const typeIcon: Record<SpaceType, string> = {
		field: 'wheat',
		plot: 'square-dashed',
		bed: 'grid-2x2',
		greenhouse: 'home',
		container: 'box'
	};

	let activeSection = $state<'list' | 'planner'>('list');

	const totalArea = $derived(
		garden.state.plots.reduce((s, p) => s + (p.areaUnit === 'ha' ? p.area * 10000 : p.area), 0)
	);

	function plantingFor(plotId: string) {
		return garden.state.plantings.find((p) => p.plotId === plotId && p.stage !== 'harvested');
	}

	const controls = createListControls<Plot>({
		items: () => garden.state.plots,
		search: (p, q) =>
			p.name.toLowerCase().includes(q) ||
			(p.type || '').includes(q) ||
			(p.zone || '').toLowerCase().includes(q),
		sortOptions: () => [
			{ key: 'name', label: t('common.name'), value: (p) => p.name },
			{ key: 'type', label: t('common.type'), value: (p) => p.type },
			{
				key: 'area',
				label: t('land.area'),
				value: (p) => (p.areaUnit === 'ha' ? p.area * 10000 : p.area)
			},
			{ key: 'zone', label: t('land.zone'), value: (p) => p.zone ?? '' }
		],
		defaultSortKey: 'name',
		defaultViewMode: 'grid',
		storageKey: 'land'
	});

	// form
	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		name: '',
		type: 'bed' as SpaceType,
		area: 10,
		areaUnit: 'm²' as 'm²' | 'ha',
		soilType: 'Loam',
		sunExposure: 'full' as Plot['sunExposure'],
		zone: 'Garden'
	});

	function openCreate() {
		editingId = null;
		form = {
			name: '',
			type: 'bed',
			area: 10,
			areaUnit: 'm²',
			soilType: 'Loam',
			sunExposure: 'full',
			zone: 'Garden'
		};
		open = true;
	}
	function openEdit(p: Plot) {
		editingId = p.id;
		form = {
			name: p.name,
			type: p.type,
			area: p.area,
			areaUnit: p.areaUnit,
			soilType: p.soilType || 'Loam',
			sunExposure: p.sunExposure || 'full',
			zone: p.zone || 'Garden'
		};
		open = true;
	}
	function save() {
		if (!form.name.trim()) return;
		if (editingId) {
			garden.updatePlot(editingId, { ...form });
			ui.success(t('crud.saved'));
		} else {
			garden.addPlot({ ...form });
			ui.success(t('crud.created'));
		}
		open = false;
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function askDelete(id: string) {
		delTarget = id;
		delOpen = true;
	}
	function doDelete() {
		if (delTarget) {
			garden.removePlot(delTarget);
			ui.success(t('crud.deleted'));
		}
	}
</script>

<svelte:head><title>Land · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.cultivation')}
		title={t('land.title')}
		subtitle={t('land.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}
			>
				<Icon name="plus" size={12} /><span>{t('land.add')}</span>
			</button>
		{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-3 gap-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('land.totalSpaces')}</div>
			<AnimatedMetric value={garden.state.plots.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('land.cultivatedArea')}</div>
			<AnimatedMetric value={totalArea} suffix=" m²" decimals={0} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('land.activeCrops')}</div>
			<AnimatedMetric value={garden.state.plots.filter((p) => p.activeCropId).length} />
		</GlassCard>
	</div>

	<div class="mb-5 flex flex-wrap items-center gap-2">
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeSection ===
			'list'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeSection = 'list')}
		>
			<Icon name="list" size={15} />
			<span>Plot List</span>
		</button>
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeSection ===
			'planner'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeSection = 'planner')}
		>
			<Icon name="grid-2x2" size={15} />
			<span>2D Bed &amp; Succession Planner</span>
		</button>
	</div>

	{#if activeSection === 'planner'}
		<BedPlannerPanel />
	{:else}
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
			delay={0.2}
			class="mb-4"
		/>
	{/if}

	{#if controls.list.length && controls.viewMode === 'grid'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each controls.pagedList as plot, index (plot.id)}
				<GlassCard
					hover
					class="relative p-5"
					style={`--motion-delay: ${Math.min(0.55, 0.3 + index * 0.05)}s`}
				>
					<div class="mb-4 flex items-start justify-between">
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name={typeIcon[plot.type]} size={16} class="text-accent" />
						</div>
						<RowActions
							actions={[
								[
									{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(plot) },
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => askDelete(plot.id)
									}
								]
							]}
						/>
					</div>
					<h3 class="mb-1 text-lg font-semibold">{plot.name}</h3>
					<div class="text-muted mb-4 text-xs">
						{number(plot.area)}
						{plot.areaUnit} · {plot.soilType}
					</div>
					{#if plantingFor(plot.id)}
						<div class="mb-1 flex items-center justify-between text-sm">
							<span class="text-muted">{garden.cropById[plantingFor(plot.id)!.cropId]?.name}</span>
							<span class="text-accent font-semibold"
								>{t('enums.stage.' + plantingFor(plot.id)!.stage)}</span
							>
						</div>
						<div class="bg-surface-2 h-1.5 overflow-hidden rounded-full">
							<div class="progress-fill" style={`width: ${plantingFor(plot.id)!.progress}%`}></div>
						</div>
					{:else}
						<div class="text-muted-2 text-sm italic">{t('land.fallow')}</div>
					{/if}
					{#if plot.zone}
						<div class="border-app text-muted mt-4 flex items-center gap-2 border-t pt-4 text-xs">
							<Icon name="map-pin" size={10} />
							{plot.zone}
						</div>
					{/if}
				</GlassCard>
			{/each}
		</div>
	{:else if controls.list.length}
		<GlassCard class="list-workspace overflow-hidden" delay={0.2}>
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
			/>
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="text-muted border-app border-b text-xs tracking-wider uppercase">
							<SortableTh
								column="name"
								active={controls.sortKey === 'name'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.name')}</SortableTh
							>
							<SortableTh
								column="type"
								active={controls.sortKey === 'type'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.type')}</SortableTh
							>
							<SortableTh
								column="area"
								active={controls.sortKey === 'area'}
								direction={controls.sortDir}
								align="right"
								applySort={controls.applySort}>{t('land.area')}</SortableTh
							>
							<SortableTh
								column="zone"
								active={controls.sortKey === 'zone'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('land.zone')}</SortableTh
							>
							<th class="px-5 py-3 text-left font-semibold">{t('land.soilType')}</th>
							<th class="px-5 py-3 text-left font-semibold">{t('land.activeCrops')}</th>
							<th class="w-10 px-5 py-3"></th>
						</tr>
					</thead>
					<tbody>
						{#each controls.pagedList as plot (plot.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="px-5 py-4">
									<div class="flex items-center gap-3">
										<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-lg">
											<Icon name={typeIcon[plot.type]} size={14} class="text-accent" />
										</div>
										<span class="font-semibold">{plot.name}</span>
									</div>
								</td>
								<td class="text-muted px-5 py-4">{t('enums.landType.' + plot.type)}</td>
								<td class="px-5 py-4 text-right">{number(plot.area)} {plot.areaUnit}</td>
								<td class="text-muted px-5 py-4">{plot.zone || '—'}</td>
								<td class="text-muted px-5 py-4">{plot.soilType || '—'}</td>
								<td class="px-5 py-4">
									{#if plantingFor(plot.id)}
										<div class="font-medium">
											{garden.cropById[plantingFor(plot.id)!.cropId]?.name}
										</div>
										<div class="text-accent text-[11px]">
											{t('enums.stage.' + plantingFor(plot.id)!.stage)} · {plantingFor(plot.id)!
												.progress}%
										</div>
									{:else}
										<span class="text-muted-2 italic">{t('land.fallow')}</span>
									{/if}
								</td>
								<td class="px-5 py-4 text-right">
									<RowActions
										actions={[
											[
												{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(plot) },
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => askDelete(plot.id)
												}
											]
										]}
									/>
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
				icon="map-pin"
				title={controls.search ? t('crud.noResults') : t('land.emptyTitle')}
				description={controls.search ? '' : t('land.emptyDesc')}
			>
				{#if !controls.search}
					<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={openCreate}
						>{t('land.add')}</button
					>
				{/if}
			</EmptyState>
		</GlassCard>
	{/if}

	{#if controls.list.length}
		<Pagination {controls} />
	{/if}
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('land.add')}>
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('common.name')}</span>
				<input bind:value={form.name} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.type')}</span>
					<select bind:value={form.type} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						{#each ['field', 'plot', 'bed', 'greenhouse', 'container'] as ty (ty)}
							<option value={ty}>{t('enums.landType.' + ty)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('land.sun')}</span>
					<select
						bind:value={form.sunExposure}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="full">{t('land.fullSun')}</option>
						<option value="partial">{t('land.partialShade')}</option>
						<option value="shade">{t('land.shade')}</option>
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('land.area')}</span>
					<input
						bind:value={form.area}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span>
					<select bind:value={form.areaUnit} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						<option value="m²">m²</option>
						<option value="ha">ha</option>
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('land.soilType')}</span>
					<input
						bind:value={form.soilType}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('land.zone')}</span>
					<input bind:value={form.zone} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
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
</div>
