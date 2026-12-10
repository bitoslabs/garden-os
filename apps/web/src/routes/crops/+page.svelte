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
	import { t } from '$lib/utils/i18n.svelte';
	import type { CropVariety } from '$lib/types/garden';

	const familyColor: Record<string, string> = {
		Solanaceae: 'text-negative',
		Poaceae: 'text-positive',
		Asteraceae: 'text-warning',
		Lamiaceae: 'text-info',
		Cucurbitaceae: 'text-accent'
	};

	const controls = createListControls<CropVariety>({
		items: () => garden.state.crops,
		search: (c, q) =>
			c.name.toLowerCase().includes(q) ||
			c.family.toLowerCase().includes(q) ||
			c.species.toLowerCase().includes(q),
		sortOptions: () => [
			{ key: 'name', label: t('common.name'), value: (c) => c.name },
			{ key: 'family', label: t('crops.family'), value: (c) => c.family },
			{ key: 'days', label: t('crops.daysToMaturity'), value: (c) => c.daysToMaturity }
		],
		defaultSortKey: 'name',
		defaultViewMode: 'grid',
		storageKey: 'crops'
	});

	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		name: '',
		species: '',
		family: '',
		daysToMaturity: 60,
		spacingCm: 30,
		season: ['wet'] as ('wet' | 'dry')[],
		notes: ''
	});

	function openCreate() {
		editingId = null;
		form = {
			name: '',
			species: '',
			family: '',
			daysToMaturity: 60,
			spacingCm: 30,
			season: ['wet'],
			notes: ''
		};
		open = true;
	}
	function openEdit(c: CropVariety) {
		editingId = c.id;
		form = {
			name: c.name,
			species: c.species,
			family: c.family,
			daysToMaturity: c.daysToMaturity,
			spacingCm: c.spacingCm,
			season: [...c.season],
			notes: c.notes ?? ''
		};
		open = true;
	}
	function save() {
		if (!form.name.trim()) return;
		if (editingId) {
			garden.updateCrop(editingId, { ...form });
			ui.success(t('crud.saved'));
		} else {
			garden.addCrop({ ...form });
			ui.success(t('crud.created'));
		}
		open = false;
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removeCrop(delTarget);
			ui.success(t('crud.deleted'));
		}
	}

	function plantingCount(cropId: string) {
		return garden.state.plantings.filter((p) => p.cropId === cropId).length;
	}
</script>

<svelte:head><title>{t('crops.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.cultivation')}
		title={t('crops.title')}
		subtitle={t('crops.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}
			>
				<Icon name="plus" size={12} />{t('crops.add')}
			</button>
		{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-3 gap-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('crops.varieties')}</div>
			<AnimatedMetric value={garden.state.crops.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('crops.families')}</div>
			<AnimatedMetric value={new Set(garden.state.crops.map((c) => c.family)).size} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('crops.inCultivation')}</div>
			<AnimatedMetric value={garden.state.crops.filter((c) => plantingCount(c.id) > 0).length} />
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
			delay={0.2}
			class="mb-4"
		/>
	{/if}

	{#if controls.list.length && controls.viewMode === 'grid'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each controls.pagedList as crop (crop.id)}
				<GlassCard hover class="p-5">
					<div class="mb-4 flex items-start justify-between">
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name="wheat" size={16} class="text-accent" />
						</div>
						<RowActions
							actions={[
								[
									{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(crop) },
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => {
											delTarget = crop.id;
											delOpen = true;
										}
									}
								]
							]}
						/>
					</div>
					<h3 class="mb-0.5 text-lg font-semibold">{crop.name}</h3>
					<div class="text-muted mb-3 text-xs italic">{crop.species || '—'}</div>
					<div class="mb-4 flex flex-wrap items-center gap-2">
						<span
							class="bg-surface-2 rounded-md px-2 py-0.5 text-[11px] {familyColor[crop.family] ??
								''}">{crop.family || '—'}</span
						>
						<span class="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-[11px]"
							>{crop.daysToMaturity}{t('crops.days')}</span
						>
						{#each crop.season as s (s)}<span
								class="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-[11px] capitalize"
								>{t('enums.season.' + s)}</span
							>{/each}
					</div>
					<div
						class="text-muted border-app flex items-center justify-between border-t pt-3 text-xs"
					>
						<span>{t('crops.cmSpacing', { n: crop.spacingCm })}</span>
						<span class="text-accent">{plantingCount(crop.id)} {t('crops.plantings')}</span>
					</div>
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
								column="name"
								active={controls.sortKey === 'name'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.name')}</SortableTh
							>
							<SortableTh
								column="family"
								active={controls.sortKey === 'family'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('crops.family')}</SortableTh
							>
							<SortableTh
								column="days"
								active={controls.sortKey === 'days'}
								direction={controls.sortDir}
								align="right"
								applySort={controls.applySort}>{t('crops.days')}</SortableTh
							>
							<th class="px-5 py-3 text-left font-semibold">{t('crops.season')}</th>
							<th class="w-10 px-5 py-3"></th>
						</tr></thead
					>
					<tbody>
						{#each controls.pagedList as crop (crop.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="px-5 py-4"
									><div class="font-semibold">{crop.name}</div>
									<div class="text-muted text-[11px] italic">{crop.species || '—'}</div></td
								>
								<td class="px-5 py-4 {familyColor[crop.family] ?? 'text-muted'}"
									>{crop.family || '—'}</td
								>
								<td class="px-5 py-4 text-right">{crop.daysToMaturity}</td>
								<td class="text-muted px-5 py-4 capitalize"
									>{crop.season.map((s) => t('enums.season.' + s)).join(', ')}</td
								>
								<td class="px-5 py-4 text-right"
									><RowActions
										actions={[
											[
												{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(crop) },
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => {
														delTarget = crop.id;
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
				icon="wheat"
				title={controls.search ? t('crud.noResults') : t('crops.emptyTitle')}
				description={controls.search ? '' : t('crops.emptyDesc')}
			>
				{#if !controls.search}<button
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCreate}>{t('crops.add')}</button
					>{/if}
			</EmptyState></GlassCard
		>
	{/if}

	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('crops.add')}>
		<div class="space-y-4">
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.name')}</span><input
					bind:value={form.name}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/></label
			>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('crops.species')}</span
					><input
						bind:value={form.species}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('crops.family')}</span
					><input
						bind:value={form.family}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase"
						>{t('crops.daysToMaturity')}</span
					><input
						bind:value={form.daysToMaturity}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('crops.spacingCm')}</span
					><input
						bind:value={form.spacingCm}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('crops.seasons')}</span>
				<div class="mt-1 flex gap-2">
					<label class="flex items-center gap-2 text-sm"
						><input
							type="checkbox"
							checked={form.season.includes('wet')}
							onchange={(e) => {
								const c = e.currentTarget.checked;
								form.season = c
									? ([...new Set([...form.season, 'wet'])] as ('wet' | 'dry')[])
									: form.season.filter((s) => s !== 'wet');
							}}
							class="accent-[var(--accent)]"
						/>
						{t('enums.season.wet')}</label
					>
					<label class="flex items-center gap-2 text-sm"
						><input
							type="checkbox"
							checked={form.season.includes('dry')}
							onchange={(e) => {
								const c = e.currentTarget.checked;
								form.season = c
									? ([...new Set([...form.season, 'dry'])] as ('wet' | 'dry')[])
									: form.season.filter((s) => s !== 'dry');
							}}
							class="accent-[var(--accent)]"
						/>
						{t('enums.season.dry')}</label
					>
				</div>
			</label>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.notes')}</span
				><textarea
					bind:value={form.notes}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea></label
			>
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
