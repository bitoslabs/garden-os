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
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { date, number } from '$lib/utils/format';
	import { t } from '$lib/utils/i18n.svelte';
	import { page } from '$app/state';
	import type { Harvest, Unit } from '$lib/types/garden';

	const qualityColor: Record<string, string> = {
		A: 'text-positive',
		B: 'text-info',
		C: 'text-warning'
	};

	const controls = createListControls<Harvest>({
		items: () => garden.state.harvests,
		search: (h, q) => {
			const crop = garden.cropById[h.cropId];
			return (crop?.name ?? '').toLowerCase().includes(q) || h.quality.toLowerCase().includes(q);
		},
		sortOptions: () => [
			{ key: 'harvestedAt', label: t('common.date'), value: (h) => h.harvestedAt },
			{
				key: 'crop',
				label: t('plantings.crop'),
				value: (h) => garden.cropById[h.cropId]?.name ?? ''
			},
			{ key: 'quantity', label: t('common.quantity'), value: (h) => h.quantity }
		],
		defaultSortKey: 'harvestedAt',
		defaultSortDir: 'desc',
		defaultViewMode: 'table',
		storageKey: 'harvest'
	});

	let open = $state(false);
	let form = $state({
		plantingId: '',
		quantity: 1,
		unit: 'kg' as Unit,
		quality: 'A' as 'A' | 'B' | 'C'
	});

	function openCreate() {
		const ready = garden.state.plantings.find((p) => p.stage === 'ready');
		form = {
			plantingId: ready?.id ?? garden.state.plantings[0]?.id ?? '',
			quantity: 1,
			unit: 'kg',
			quality: 'A'
		};
		open = true;
	}

	// Deep-link from Plantings: ?planting=<id> pre-selects a ready planting + opens the modal
	let deepLinked = $state(false);
	$effect(() => {
		if (deepLinked) return;
		const id = page.url.searchParams.get('planting');
		if (
			typeof id === 'string' &&
			garden.state.plantings.some((p) => p.id === id && p.stage === 'ready')
		) {
			deepLinked = true;
			form = { plantingId: id, quantity: 1, unit: 'kg', quality: 'A' };
			open = true;
		}
	});
	function save() {
		const p = garden.state.plantings.find((x) => x.id === form.plantingId);
		if (!p) return;
		garden.addHarvest({
			plantingId: p.id,
			cropId: p.cropId,
			plotId: p.plotId,
			quantity: form.quantity,
			unit: form.unit,
			quality: form.quality,
			harvestedAt: new Date().toISOString()
		});
		garden.setPlantingStage(p.id, 'harvested');
		ui.success(t('crud.created'));
		open = false;
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removeHarvest(delTarget);
			ui.success(t('crud.deleted'));
		}
	}

	// Keep historically quick-advanced plantings selectable until a yield record
	// exists, even if their stage was already set to Harvested.
	const readyPlantings = $derived(
		garden.state.plantings.filter(
			(p) =>
				p.stage !== 'harvested' ||
				!garden.state.harvests.some((harvest) => harvest.plantingId === p.id)
		)
	);
</script>

<svelte:head><title>{t('harvest.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.cultivation')}
		title={t('harvest.title')}
		subtitle={t('harvest.subtitle')}
	>
		{#snippet actions()}<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}
				disabled={!garden.state.plantings.length}
				><Icon name="plus" size={12} />{t('harvest.record')}</button
			>{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-3 gap-4">
		<GlassCard class="p-4" delay={0.05}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('harvest.totalHarvests')}
			</div>
			<AnimatedMetric value={garden.state.harvests.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.1}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('harvest.seasonYield')}
			</div>
			<AnimatedMetric value={garden.seasonHarvestKg} suffix=" kg" decimals={1} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.15}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('harvest.ready')}</div>
			<AnimatedMetric value={readyPlantings.length} /></GlassCard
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
			delay={0.2}
			class="mb-4"
		/>
	{/if}

	{#if controls.list.length && controls.viewMode === 'grid'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each controls.pagedList as h (h.id)}
				<GlassCard hover class="p-5">
					<div class="mb-4 flex items-start justify-between">
						<div class="flex items-center gap-3">
							<div
								class="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-dim)]"
							>
								<Icon name="shopping-basket" size={16} class="text-accent" />
							</div>
							<div>
								<h3 class="font-semibold">{garden.cropById[h.cropId]?.name ?? '—'}</h3>
								<div class="text-muted text-[11px]">{garden.plotById[h.plotId]?.name ?? '—'}</div>
							</div>
						</div>
						<RowActions
							actions={[
								[
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => {
											delTarget = h.id;
											delOpen = true;
										}
									}
								]
							]}
						/>
					</div>
					<div class="mb-4 flex items-end justify-between">
						<div>
							<div class="text-muted mb-1 text-xs tracking-wider uppercase">
								{t('common.quantity')}
							</div>
							<div class="text-xl font-semibold">
								{number(h.quantity)}
								{t('enums.unit.' + h.unit)}
							</div>
						</div>
						<span
							class="bg-surface-2 rounded-md px-2 py-1 text-sm font-semibold {qualityColor[
								h.quality
							]}">{t('harvest.grade')} {h.quality}</span
						>
					</div>
					<div class="text-muted border-app border-t pt-3 text-xs">{date(h.harvestedAt)}</div>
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
					<thead
						><tr class="text-muted border-app border-b text-xs tracking-wider uppercase">
							<SortableTh
								column="crop"
								active={controls.sortKey === 'crop'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('plantings.crop')}</SortableTh
							>
							<th class="px-5 py-3 text-left font-semibold">{t('plantings.plot')}</th>
							<SortableTh
								column="quantity"
								active={controls.sortKey === 'quantity'}
								direction={controls.sortDir}
								align="right"
								applySort={controls.applySort}>{t('common.quantity')}</SortableTh
							>
							<th class="px-5 py-3 text-left font-semibold">{t('harvest.grade')}</th>
							<SortableTh
								column="harvestedAt"
								active={controls.sortKey === 'harvestedAt'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.date')}</SortableTh
							>
							<th class="w-10 px-5 py-3"></th>
						</tr></thead
					>
					<tbody>
						{#each controls.pagedList as h (h.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="px-5 py-4"
									><div class="flex items-center gap-3">
										<div
											class="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-dim)]"
										>
											<Icon name="shopping-basket" size={14} class="text-accent" />
										</div>
										<span class="font-semibold">{garden.cropById[h.cropId]?.name ?? '—'}</span>
									</div></td
								>
								<td class="text-muted px-5 py-4">{garden.plotById[h.plotId]?.name ?? '—'}</td>
								<td class="px-5 py-4 text-right font-semibold"
									>{number(h.quantity)} {t('enums.unit.' + h.unit)}</td
								>
								<td class="px-5 py-4 font-semibold {qualityColor[h.quality]}">{h.quality}</td>
								<td class="text-muted px-5 py-4">{date(h.harvestedAt)}</td>
								<td class="px-5 py-4 text-right"
									><RowActions
										actions={[
											[
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => {
														delTarget = h.id;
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
				icon="shopping-basket"
				title={controls.search ? t('crud.noResults') : t('harvest.emptyTitle')}
				description={controls.search ? '' : t('harvest.emptyDesc')}
			></EmptyState></GlassCard
		>
	{/if}

	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={t('harvest.record')}>
		<div class="space-y-4">
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase"
					>{t('harvest.readyPlanting')}</span
				><select bind:value={form.plantingId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>{#each readyPlantings as p (p.id)}<option value={p.id}
							>{garden.cropById[p.cropId]?.name ?? '—'} · {garden.plotById[p.plotId]?.name ??
								''}</option
						>{/each}</select
				></label
			>
			<div class="grid grid-cols-3 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.quantity')}</span
					><input
						bind:value={form.quantity}
						type="number"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span
					><select bind:value={form.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['kg', 'g', 'piece', 'bunch'] as u (u)}<option value={u}
								>{t('enums.unit.' + u)}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('harvest.grade')}</span
					><select bind:value={form.quality} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['A', 'B', 'C'] as q (q)}<option value={q}>{q}</option>{/each}</select
					></label
				>
			</div>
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
