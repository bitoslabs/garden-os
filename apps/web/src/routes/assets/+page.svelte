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
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { currency } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import type { FarmAsset, AssetCategory, AssetStatus, AssetCondition } from '$lib/types/garden';

	const catIcon: Record<AssetCategory, string> = {
		equipment: 'wrench',
		vehicle: 'truck',
		building: 'building-2',
		tool: 'hammer',
		irrigation: 'droplets',
		other: 'package'
	};
	const statusColor: Record<AssetStatus, string> = {
		active: 'text-positive',
		maintenance: 'text-warning',
		retired: 'text-muted-2',
		lost: 'text-negative'
	};
	const lang = $derived(locale());

	const controls = createListControls<FarmAsset>({
		items: () => garden.state.assets,
		search: (a, q) =>
			a.name.toLowerCase().includes(q) || a.category.includes(q) || a.status.includes(q),
		sortOptions: () => [
			{ key: 'name', label: t('common.name'), value: (a) => a.name },
			{ key: 'category', label: t('common.type'), value: (a) => a.category },
			{ key: 'status', label: t('common.status'), value: (a) => a.status },
			{
				key: 'value',
				label: t('common.value'),
				value: (a) => a.currentValue ?? a.purchaseCost ?? 0
			}
		],
		defaultSortKey: 'name',
		defaultViewMode: 'grid',
		storageKey: 'assets'
	});

	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		name: '',
		category: 'equipment' as AssetCategory,
		status: 'active' as AssetStatus,
		condition: 'good' as AssetCondition,
		purchaseCost: 0,
		currentValue: 0,
		currency: 'USD',
		location: '',
		notes: ''
	});
	function openCreate() {
		editingId = null;
		form = {
			name: '',
			category: 'equipment',
			status: 'active',
			condition: 'good',
			purchaseCost: 0,
			currentValue: 0,
			currency: settings.state.locale.currency,
			location: '',
			notes: ''
		};
		open = true;
	}
	function openEdit(a: FarmAsset) {
		editingId = a.id;
		form = {
			name: a.name,
			category: a.category,
			status: a.status,
			condition: a.condition,
			purchaseCost: a.purchaseCost ?? 0,
			currentValue: a.currentValue ?? 0,
			currency: a.currency,
			location: a.location ?? '',
			notes: a.notes ?? ''
		};
		open = true;
	}
	function save() {
		if (!form.name.trim()) return;
		const payload = {
			...form,
			purchaseCost: form.purchaseCost || undefined,
			currentValue: form.currentValue || undefined,
			location: form.location || undefined,
			notes: form.notes || undefined
		};
		if (editingId) {
			garden.updateAsset(editingId, payload);
			ui.success(t('crud.saved'));
		} else {
			garden.addAsset(payload);
			ui.success(t('crud.created'));
		}
		open = false;
	}
	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removeAsset(delTarget);
			ui.success(t('crud.deleted'));
		}
	}
</script>

<svelte:head><title>{t('assets.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.operations')}
		title={t('assets.title')}
		subtitle={t('assets.subtitle')}
	>
		{#snippet actions()}<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}><Icon name="plus" size={12} />{t('assets.add')}</button
			>{/snippet}
	</PageHeader>

	<div class="mb-10 grid grid-cols-2 gap-5 md:grid-cols-4">
		<GlassCard class="p-5" delay={0.05}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('assets.total')}</div>
			<AnimatedMetric value={garden.state.assets.length} /></GlassCard
		>
		<GlassCard class="p-5" delay={0.1}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('assets.value')}</div>
			<div class="display-font text-2xl font-bold tabular-nums">
				{currency(garden.assetValue, settings.state.locale.currency, lang)}
			</div></GlassCard
		>
		<GlassCard class="p-5" delay={0.15}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('assets.active')}</div>
			<AnimatedMetric
				value={garden.state.assets.filter((a) => a.status === 'active').length}
			/></GlassCard
		>
		<GlassCard class="p-5" delay={0.2}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('assets.maintenance')}</div>
			<AnimatedMetric value={garden.assetsInMaintenance.length} /></GlassCard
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
			{#each controls.pagedList as a (a.id)}
				<GlassCard hover class="p-5"
					><div class="mb-4 flex items-start justify-between">
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name={catIcon[a.category] ?? 'package'} size={16} class="text-accent" />
						</div>
						<RowActions
							actions={[
								[
									{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(a) },
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => {
											delTarget = a.id;
											delOpen = true;
										}
									}
								]
							]}
						/>
					</div>
					<h3 class="mb-0.5 text-lg font-semibold">{a.name}</h3>
					<div class="mb-4 flex flex-wrap items-center gap-2">
						<span class="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-[11px] capitalize"
							>{t('enums.assetCat.' + a.category)}</span
						><span
							class="bg-surface-2 rounded-md px-2 py-0.5 text-[11px] capitalize {statusColor[
								a.status
							]}">{t('enums.assetStatus.' + a.status)}</span
						>
					</div>
					<div
						class="text-muted border-app flex items-center justify-between border-t pt-3 text-xs"
					>
						<span class="capitalize">{t('enums.assetCondition.' + a.condition)}</span><span
							class="text-accent font-semibold"
							>{currency(a.currentValue ?? a.purchaseCost ?? 0, a.currency, lang)}</span
						>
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
							<SortableTh
								column="name"
								active={controls.sortKey === 'name'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.name')}</SortableTh
							>
							<SortableTh
								column="category"
								active={controls.sortKey === 'category'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.type')}</SortableTh
							>
							<SortableTh
								column="status"
								active={controls.sortKey === 'status'}
								direction={controls.sortDir}
								align="left"
								applySort={controls.applySort}>{t('common.status')}</SortableTh
							>
							<SortableTh
								column="value"
								active={controls.sortKey === 'value'}
								direction={controls.sortDir}
								align="right"
								applySort={controls.applySort}>{t('common.value')}</SortableTh
							>
							<th class="w-10 px-5 py-3"></th>
						</tr></thead
					>
					<tbody>
						{#each controls.pagedList as a (a.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="px-5 py-4"
									><div class="flex items-center gap-3">
										<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-lg">
											<Icon name={catIcon[a.category] ?? 'package'} size={14} class="text-accent" />
										</div>
										<span class="font-semibold">{a.name}</span>
									</div></td
								>
								<td class="text-muted px-5 py-4 capitalize">{t('enums.assetCat.' + a.category)}</td>
								<td class="px-5 py-4 capitalize {statusColor[a.status]}"
									>{t('enums.assetStatus.' + a.status)}</td
								>
								<td class="px-5 py-4 text-right font-semibold"
									>{currency(a.currentValue ?? a.purchaseCost ?? 0, a.currency, lang)}</td
								>
								<td class="px-5 py-4 text-right"
									><RowActions
										actions={[
											[
												{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(a) },
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => {
														delTarget = a.id;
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
				icon="tractor"
				title={controls.search ? t('crud.noResults') : t('assets.emptyTitle')}
				description={controls.search ? '' : t('assets.emptyDesc')}
				>{#if !controls.search}<button
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCreate}>{t('assets.add')}</button
					>{/if}</EmptyState
			></GlassCard
		>
	{/if}

	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('assets.add')}>
		<div class="space-y-4">
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.name')}</span><input
					bind:value={form.name}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/></label
			>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.type')}</span
					><select
						bind:value={form.category}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>{#each ['equipment', 'vehicle', 'building', 'tool', 'irrigation', 'other'] as c (c)}<option
								value={c}>{t('enums.assetCat.' + c)}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.status')}</span
					><select
						bind:value={form.status}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>{#each ['active', 'maintenance', 'retired', 'lost'] as s (s)}<option value={s}
								>{t('enums.assetStatus.' + s)}</option
							>{/each}</select
					></label
				>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('assets.cost')}</span><input
						bind:value={form.purchaseCost}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase"
						>{t('assets.currentValue')}</span
					><input
						bind:value={form.currentValue}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.location')}</span
				><input
					bind:value={form.location}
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
