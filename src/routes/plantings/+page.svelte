<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import ListToolbar from '$lib/components/list/ListToolbar.svelte';
	import RowActions from '$lib/components/list/RowActions.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { date, relTime } from '$lib/utils/format';
	import { t } from '$lib/utils/i18n.svelte';
	import type { Planting, GrowthStage } from '$lib/types/garden';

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
	const stageColor: Record<string, string> = {
		ready: 'text-accent',
		harvested: 'text-muted-2',
		fruiting: 'text-positive',
		flowering: 'text-info'
	};

	const controls = createListControls<Planting>({
		items: () => garden.state.plantings,
		search: (p, q) => {
			const crop = garden.cropById[p.cropId];
			const plot = garden.plotById[p.plotId];
			return (
				(crop?.name ?? '').toLowerCase().includes(q) ||
				(plot?.name ?? '').toLowerCase().includes(q) ||
				p.stage.includes(q)
			);
		},
		sortOptions: () => [
			{ key: 'plantedAt', label: t('plantings.planted'), value: (p) => p.plantedAt },
			{ key: 'stage', label: 'Stage', value: (p) => p.stage },
			{ key: 'crop', label: 'Crop', value: (p) => garden.cropById[p.cropId]?.name ?? '' }
		],
		defaultSortKey: 'plantedAt',
		defaultSortDir: 'desc',
		defaultViewMode: 'grid',
		storageKey: 'plantings'
	});

	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		plotId: '',
		cropId: '',
		method: 'seed' as Planting['method'],
		stage: 'seeded' as GrowthStage,
		quantity: 10,
		unit: 'piece' as Planting['unit'],
		plantedAt: new Date().toISOString().slice(0, 10),
		notes: ''
	});

	function openCreate() {
		editingId = null;
		form = {
			plotId: garden.state.plots[0]?.id ?? '',
			cropId: garden.state.crops[0]?.id ?? '',
			method: 'seed',
			stage: 'seeded',
			quantity: 10,
			unit: 'piece',
			plantedAt: new Date().toISOString().slice(0, 10),
			notes: ''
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
			plantedAt: p.plantedAt.slice(0, 10),
			notes: p.notes ?? ''
		};
		open = true;
	}
	function save() {
		if (!form.cropId) return;
		const payload = {
			...form,
			plantedAt: new Date(form.plantedAt).toISOString(),
			notes: form.notes || undefined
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
	function advanceStage(p: Planting) {
		const i = STAGES.indexOf(p.stage);
		if (i < STAGES.length - 1) garden.setPlantingStage(p.id, STAGES[i + 1]);
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removePlanting(delTarget);
			ui.success(t('crud.deleted'));
		}
	}
</script>

<svelte:head><title>Plantings · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.cultivation')}
		title={t('plantings.title')}
		subtitle={t('plantings.subtitle')}
	>
		{#snippet actions()}<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}><Icon name="plus" size={12} />{t('plantings.add')}</button
			>{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">Total</div>
			<AnimatedMetric value={garden.state.plantings.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.1}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('plantings.active')}</div>
			<AnimatedMetric value={garden.activePlantings.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.15}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('plantings.ready')}</div>
			<AnimatedMetric
				value={garden.state.plantings.filter((p) => p.stage === 'ready').length}
			/></GlassCard
		>
		<GlassCard class="p-4" delay={0.2}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">Avg progress</div>
			<AnimatedMetric value={garden.seasonProgress} suffix="%" /></GlassCard
		>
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
		/>
	{/if}

	{#if controls.list.length && controls.viewMode === 'grid'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each controls.list as p (p.id)}
				{@const crop = garden.cropById[p.cropId]}
				{@const plot = garden.plotById[p.plotId]}
				<GlassCard hover class="p-5">
					<div class="mb-3 flex items-start justify-between">
						<div class="flex items-center gap-2.5">
							<div
								class="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-dim)]"
							>
								<Icon name="sprout" size={16} class="text-accent" />
							</div>
							<div>
								<h3 class="font-semibold">{crop?.name ?? '—'}</h3>
								<div class="text-muted text-[11px]">{plot?.name ?? '—'}</div>
							</div>
						</div>
						<RowActions
							actions={[
								[
									{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(p) },
									{
										label: p.stage !== 'harvested' ? 'Advance stage' : '',
										icon: 'chevron-right',
										onSelect: () => advanceStage(p)
									},
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => {
											delTarget = p.id;
											delOpen = true;
										}
									}
								].filter((a) => a.label)
							]}
						/>
					</div>
					<div class="mb-1 flex items-center justify-between text-sm">
						<span class="text-muted capitalize {stageColor[p.stage] ?? ''}"
							>{t('enums.stage.' + p.stage)}</span
						><span class="text-accent font-semibold">{p.progress}%</span>
					</div>
					<div class="bg-surface-2 mb-3 h-2 overflow-hidden rounded-full">
						<div class="progress-fill" style={`width: ${p.progress}%`}></div>
					</div>
					<div
						class="text-muted border-app flex items-center justify-between border-t pt-3 text-xs"
					>
						<span>{p.quantity} {p.unit} · {p.method}</span><span>{relTime(p.plantedAt)}</span>
					</div>
				</GlassCard>
			{/each}
		</div>
	{:else if controls.list.length}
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
			/>
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead
						><tr class="text-muted border-app border-b text-xs tracking-wider uppercase">
							<th class="px-5 py-3 text-left font-semibold">Crop</th>
							<th class="px-5 py-3 text-left font-semibold">Plot</th>
							<th class="px-5 py-3 text-left font-semibold">Stage</th>
							<th class="px-5 py-3 text-right font-semibold">Progress</th>
							<th class="px-5 py-3 text-left font-semibold">Planted</th>
							<th class="w-10 px-5 py-3"></th>
						</tr></thead
					>
					<tbody>
						{#each controls.list as p (p.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="px-5 py-4 font-semibold">{garden.cropById[p.cropId]?.name ?? '—'}</td>
								<td class="text-muted px-5 py-4">{garden.plotById[p.plotId]?.name ?? '—'}</td>
								<td class="px-5 py-4 capitalize {stageColor[p.stage] ?? ''}"
									>{t('enums.stage.' + p.stage)}</td
								>
								<td class="text-accent px-5 py-4 text-right font-semibold">{p.progress}%</td>
								<td class="text-muted px-5 py-4">{date(p.plantedAt)}</td>
								<td class="px-5 py-4 text-right"
									><RowActions
										actions={[
											[
												{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(p) },
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => {
														delTarget = p.id;
														delOpen = true;
													}
												}
											]
										]}
									/></td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</GlassCard>
	{:else}
		<GlassCard delay={0.3}
			><EmptyState
				icon="sprout"
				title={controls.search ? t('crud.noResults') : t('plantings.emptyTitle')}
				description={controls.search ? '' : t('plantings.emptyDesc')}
				>{#if !controls.search}<button
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCreate}>{t('plantings.add')}</button
					>{/if}</EmptyState
			></GlassCard
		>
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('plantings.add')}>
		<div class="space-y-4">
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">Crop</span><select
					bind:value={form.cropId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>{#each garden.state.crops as c (c.id)}<option value={c.id}>{c.name}</option
						>{/each}</select
				></label
			>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">Plot</span><select
					bind:value={form.plotId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>{#each garden.state.plots as pl (pl.id)}<option value={pl.id}>{pl.name}</option
						>{/each}</select
				></label
			>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Method</span><select
						bind:value={form.method}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>{#each ['seed', 'seedling', 'cutting'] as m (m)}<option value={m}>{m}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Stage</span><select
						bind:value={form.stage}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>{#each STAGES as s (s)}<option value={s}>{s}</option>{/each}</select
					></label
				>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.quantity')}</span
					><input
						bind:value={form.quantity}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span
					><select bind:value={form.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['kg', 'g', 'piece', 'bunch'] as u (u)}<option value={u}>{u}</option
							>{/each}</select
					></label
				>
			</div>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('plantings.planted')}</span
				><input
					bind:value={form.plantedAt}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/></label
			>
		</div>
		{#snippet footer()}<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
					>{t('common.cancel')}</button
				><button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={save}
					>{t('common.save')}</button
				>
			</div>{/snippet}
	</Modal>

	<ConfirmModal bind:open={delOpen} onConfirm={doDelete} />
</div>
