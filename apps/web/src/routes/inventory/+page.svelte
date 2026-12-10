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
	import { currency, number } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import type { InventoryItem, InputCategory, Unit } from '$lib/types/garden';

	const catIcon: Record<InputCategory, string> = {
		seed: 'sprout',
		fertilizer: 'flask-conical',
		pesticide: 'spray-can',
		soil: 'layers',
		tool: 'wrench'
	};
	const lang = $derived(locale());

	const totalValue = $derived(
		garden.state.inventory.reduce((s, i) => s + i.stock * i.costPerUnit, 0)
	);

	const controls = createListControls<InventoryItem>({
		items: () => garden.state.inventory,
		search: (i, q) => i.name.toLowerCase().includes(q) || i.category.includes(q),
		sortOptions: () => [
			{ key: 'name', label: t('common.name'), value: (i) => i.name },
			{ key: 'category', label: t('common.type'), value: (i) => i.category },
			{ key: 'stock', label: t('inventory.stock'), value: (i) => i.stock }
		],
		defaultSortKey: 'name',
		defaultViewMode: 'table',
		storageKey: 'inventory'
	});

	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		name: '',
		category: 'fertilizer' as InputCategory,
		unit: 'kg' as Unit,
		stock: 0,
		reorderLevel: 5,
		costPerUnit: 0,
		currency: 'USD',
		notes: ''
	});

	function openCreate() {
		editingId = null;
		form = {
			name: '',
			category: 'fertilizer',
			unit: 'kg',
			stock: 0,
			reorderLevel: 5,
			costPerUnit: 0,
			currency: settings.state.locale.currency,
			notes: ''
		};
		open = true;
	}
	function openEdit(i: InventoryItem) {
		editingId = i.id;
		form = {
			name: i.name,
			category: i.category,
			unit: i.unit,
			stock: i.stock,
			reorderLevel: i.reorderLevel,
			costPerUnit: i.costPerUnit,
			currency: i.currency,
			notes: i.notes ?? ''
		};
		open = true;
	}
	function save() {
		if (!form.name.trim()) return;
		if (editingId) {
			garden.updateInventory(editingId, { ...form });
			ui.success(t('crud.saved'));
		} else {
			garden.addInventory({ ...form });
			ui.success(t('crud.created'));
		}
		open = false;
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removeInventory(delTarget);
			ui.success(t('crud.deleted'));
		}
	}
</script>

<svelte:head><title>{t('inventory.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.operations')}
		title={t('inventory.title')}
		subtitle={t('inventory.subtitle')}
	>
		{#snippet actions()}<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}><Icon name="plus" size={12} />{t('inventory.add')}</button
			>{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('inventory.items')}</div>
			<AnimatedMetric value={garden.state.inventory.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.1}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('inventory.totalValue')}
			</div>
			<div class="display-font text-2xl font-bold tabular-nums">
				{currency(totalValue, settings.state.locale.currency, lang)}
			</div></GlassCard
		>
		<GlassCard class="p-4" delay={0.15}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('inventory.lowStock')}</div>
			<AnimatedMetric value={garden.lowStockItems.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.2}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('inventory.categories')}
			</div>
			<AnimatedMetric
				value={new Set(garden.state.inventory.map((i) => i.category)).size}
			/></GlassCard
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

	{#if controls.list.length && controls.viewMode === 'table'}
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
								column="stock"
								active={controls.sortKey === 'stock'}
								direction={controls.sortDir}
								align="right"
								applySort={controls.applySort}>{t('inventory.stock')}</SortableTh
							>
							<th class="px-5 py-3 text-right font-semibold">{t('inventory.cost')}</th>
							<th class="px-5 py-3 text-right font-semibold">{t('inventory.value')}</th>
							<th class="w-10 px-5 py-3"></th>
						</tr></thead
					>
					<tbody>
						{#each controls.pagedList as item (item.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="px-5 py-4"
									><div class="flex items-center gap-3">
										<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-lg">
											<Icon name={catIcon[item.category] ?? 'box'} size={14} class="text-accent" />
										</div>
										<div>
											<div class="font-semibold">{item.name}</div>
											{#if item.stock <= item.reorderLevel}<div class="text-warning text-[11px]">
													{t('inventory.lowStock')}
												</div>{/if}
										</div>
									</div></td
								>
								<td class="text-muted px-5 py-4">{t('enums.inputCat.' + item.category)}</td>
								<td class="px-5 py-4 text-right"
									>{number(item.stock, lang)} {t('enums.unit.' + item.unit)}</td
								>
								<td class="text-muted px-5 py-4 text-right"
									>{currency(item.costPerUnit, item.currency, lang)}</td
								>
								<td class="px-5 py-4 text-right font-semibold"
									>{currency(item.stock * item.costPerUnit, item.currency, lang)}</td
								>
								<td class="px-5 py-4 text-right"
									><RowActions
										actions={[
											[
												{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(item) },
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => {
														delTarget = item.id;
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
	{:else if controls.list.length}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each controls.pagedList as item (item.id)}
				<GlassCard hover class="p-5"
					><div class="mb-4 flex items-start justify-between">
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name={catIcon[item.category] ?? 'box'} size={16} class="text-accent" />
						</div>
						<RowActions
							actions={[
								[
									{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(item) },
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => {
											delTarget = item.id;
											delOpen = true;
										}
									}
								]
							]}
						/>
					</div>
					<h3 class="mb-1 text-lg font-semibold">{item.name}</h3>
					<div class="text-muted mb-4 text-xs">{t('enums.inputCat.' + item.category)}</div>
					<div class="mb-2 flex items-baseline justify-between">
						<span class="text-muted text-xs">{t('inventory.inStock')}</span><span
							class="display-font text-xl font-bold"
							>{number(item.stock, lang)}
							<span class="text-muted text-sm">{t('enums.unit.' + item.unit)}</span></span
						>
					</div>
					<div class="bg-surface-2 mb-2 h-1.5 overflow-hidden rounded-full">
						<div
							class="{item.stock <= item.reorderLevel
								? 'bg-[var(--warning)]'
								: 'bg-[var(--accent)]'} h-full"
							style={`width: ${Math.min(100, (item.stock / (item.reorderLevel * 4 || 1)) * 100)}%`}
						></div>
					</div>
					<div
						class="text-muted border-app flex items-center justify-between border-t pt-3 text-xs"
					>
						<span
							>{currency(item.costPerUnit, item.currency, lang)} / {t(
								'enums.unit.' + item.unit
							)}</span
						><span class="font-semibold"
							>{currency(item.stock * item.costPerUnit, item.currency, lang)}</span
						>
					</div>
				</GlassCard>
			{/each}
		</div>
	{:else}
		<GlassCard delay={0.3}
			><EmptyState
				icon="boxes"
				title={controls.search ? t('crud.noResults') : t('inventory.emptyTitle')}
				description={controls.search ? '' : t('inventory.emptyDesc')}
				>{#if !controls.search}<button
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCreate}>{t('inventory.add')}</button
					>{/if}</EmptyState
			></GlassCard
		>
	{/if}

	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('inventory.add')}>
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
					><select bind:value={form.category} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['seed', 'fertilizer', 'pesticide', 'soil', 'tool'] as c (c)}<option value={c}
								>{t('enums.inputCat.' + c)}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span
					><select bind:value={form.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['kg', 'g', 'piece', 'bunch', 'liter'] as u (u)}<option value={u}
								>{t('enums.unit.' + u)}</option
							>{/each}</select
					></label
				>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('inventory.stock')}</span
					><input
						bind:value={form.stock}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase"
						>{t('inventory.reorderLevel')}</span
					><input
						bind:value={form.reorderLevel}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase"
						>{t('inventory.cost')} / {t('enums.unit.' + form.unit)}</span
					><input
						bind:value={form.costPerUnit}
						type="number"
						step="0.01"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('inventory.currency')}</span
					><input
						bind:value={form.currency}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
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
