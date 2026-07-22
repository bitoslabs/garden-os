<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import ListToolbar from '$lib/components/list/ListToolbar.svelte';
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
	import type { FinanceRecord } from '$lib/types/garden';

	const lang = $derived(locale());
	const controls = createListControls<FinanceRecord>({
		items: () => garden.state.finance,
		search: (f, q) =>
			(f.description ?? '').toLowerCase().includes(q) ||
			f.category.toLowerCase().includes(q) ||
			f.type.includes(q),
		sortOptions: () => [
			{ key: 'date', label: t('common.date'), value: (f) => f.date },
			{ key: 'amount', label: 'Amount', value: (f) => f.amount },
			{ key: 'category', label: 'Category', value: (f) => f.category }
		],
		defaultSortKey: 'date',
		defaultSortDir: 'desc',
		defaultViewMode: 'table',
		storageKey: 'finance'
	});

	let open = $state(false);
	let form = $state({
		type: 'expense' as 'expense' | 'income',
		category: 'Inputs',
		amount: 0,
		currency: 'USD',
		description: '',
		date: new Date().toISOString().slice(0, 10)
	});
	function openCreate(type: 'expense' | 'income') {
		form = {
			type,
			category: type === 'income' ? 'Produce sale' : 'Inputs',
			amount: 0,
			currency: settings.state.locale.currency,
			description: '',
			date: new Date().toISOString().slice(0, 10)
		};
		open = true;
	}
	function save() {
		if (!form.amount) return;
		garden.addFinance({
			...form,
			description: form.description || undefined,
			date: new Date(form.date).toISOString()
		});
		ui.success(t('crud.created'));
		open = false;
	}
	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removeFinance(delTarget);
			ui.success(t('crud.deleted'));
		}
	}
</script>

<svelte:head><title>Finance · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('finance.title')}
		subtitle={t('finance.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
				onclick={() => openCreate('income')}
				><Icon name="arrow-down-left" size={12} />{t('finance.income')}</button
			>
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={() => openCreate('expense')}
				><Icon name="arrow-up-right" size={12} />{t('finance.expense')}</button
			>
		{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
		<GlassCard class="p-5" delay={0.05}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="arrow-down-left" size={14} class="text-positive" /><span
					class="text-muted text-xs tracking-wider uppercase">{t('finance.income')}</span
				>
			</div>
			<div class="display-font text-positive text-2xl font-bold">
				{currency(garden.totalIncome, settings.state.locale.currency, lang)}
			</div></GlassCard
		>
		<GlassCard class="p-5" delay={0.1}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="arrow-up-right" size={14} class="text-negative" /><span
					class="text-muted text-xs tracking-wider uppercase">{t('finance.expense')}</span
				>
			</div>
			<div class="display-font text-negative text-2xl font-bold">
				{currency(garden.totalExpense, settings.state.locale.currency, lang)}
			</div></GlassCard
		>
		<GlassCard class="p-5" delay={0.15}
			><div class="mb-1 flex items-center gap-2">
				<Icon name="scale" size={14} class="text-accent" /><span
					class="text-muted text-xs tracking-wider uppercase">{t('finance.net')}</span
				>
			</div>
			<div
				class="display-font text-2xl font-bold {garden.netProfit >= 0
					? 'text-positive'
					: 'text-negative'}"
			>
				{currency(garden.netProfit, settings.state.locale.currency, lang)}
			</div></GlassCard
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

	{#if controls.list.length}
		<GlassCard class="list-workspace overflow-hidden" delay={0.2}>
			{#if controls.viewMode === 'table'}<ListToolbar
					bind:search={controls.search}
					sortKey={controls.sortKey}
					sortDir={controls.sortDir}
					viewMode={controls.viewMode}
					sortItems={controls.sortItems}
					searchPlaceholder={t('common.search')}
					applySort={controls.applySort}
					setViewMode={controls.setViewMode}
					embedded
				/>{/if}
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead
						><tr class="text-muted border-app border-b text-xs tracking-wider uppercase">
							<th class="px-5 py-3 text-left font-semibold">{t('common.date')}</th>
							<th class="px-5 py-3 text-left font-semibold">{t('finance.description')}</th>
							<th class="px-5 py-3 text-left font-semibold">Category</th>
							<th class="px-5 py-3 text-right font-semibold">Amount</th>
							<th class="w-10 px-5 py-3"></th>
						</tr></thead
					>
					<tbody>
						{#each controls.list as f (f.id)}
							<tr class="border-app transaction-row border-b last:border-0">
								<td class="text-muted px-5 py-4"
									>{new Date(f.date).toLocaleDateString('en-US', {
										month: 'short',
										day: 'numeric',
										year: '2-digit'
									})}</td
								>
								<td class="px-5 py-4"
									><div class="flex items-center gap-3">
										<div
											class="flex h-9 w-9 items-center justify-center rounded-full {f.type ===
											'income'
												? 'bg-[rgba(74,222,128,0.12)]'
												: 'bg-[rgba(248,113,113,0.12)]'}"
										>
											<Icon
												name={f.type === 'income' ? 'arrow-down-left' : 'arrow-up-right'}
												size={14}
												class={f.type === 'income' ? 'text-positive' : 'text-negative'}
											/>
										</div>
										<div>
											<div class="font-semibold">{f.description ?? f.category}</div>
											{#if f.sourceType}<div class="text-muted-2 text-[11px] capitalize">
													via {f.sourceType}
												</div>{/if}
										</div>
									</div></td
								>
								<td class="text-muted px-5 py-4">{f.category}</td>
								<td
									class="px-5 py-4 text-right font-semibold {f.type === 'income'
										? 'text-positive'
										: 'text-negative'}"
									>{f.type === 'income' ? '+' : '−'}{currency(f.amount, f.currency, lang)}</td
								>
								<td class="px-5 py-4 text-right"
									><RowActions
										actions={[
											[
												{
													label: t('crud.delete'),
													icon: 'trash-2',
													danger: true,
													onSelect: () => {
														delTarget = f.id;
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
				icon="banknote"
				title={controls.search ? t('crud.noResults') : t('finance.emptyTitle')}
				description={controls.search ? '' : t('finance.emptyDesc')}
			></EmptyState></GlassCard
		>
	{/if}

	<Modal bind:open title={form.type === 'income' ? t('finance.income') : t('finance.expense')}>
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('finance.category')}</span
					><select bind:value={form.category} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['Produce sale', 'Inputs', 'Labor', 'Equipment', 'Seed', 'Other'] as c (c)}<option
								value={c}>{c}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase"
						>{t('finance.amountLabel', { currency: form.currency })}</span
					><input
						bind:value={form.amount}
						type="number"
						step="0.01"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span><input
					bind:value={form.date}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/></label
			>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('finance.description')}</span
				><input
					bind:value={form.description}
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
