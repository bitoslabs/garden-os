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
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { currency, relTime } from '$lib/utils/format';
	import { locale, t, financeCategoryLabel } from '$lib/utils/i18n.svelte';
	import type { FinanceRecord } from '$lib/types/garden';

	const lang = $derived(locale());

	// ---- category metadata ----
	const catMeta: Record<string, { icon: string; color: string }> = {
		sale: { icon: 'shopping-basket', color: 'var(--positive)' },
		inputs: { icon: 'flask-conical', color: 'var(--info)' },
		labor: { icon: 'users', color: 'var(--warning)' },
		equipment: { icon: 'wrench', color: 'var(--muted)' },
		seed: { icon: 'sprout', color: 'var(--accent)' },
		livestock: { icon: 'paw-print', color: 'var(--muted)' },
		livestockSale: { icon: 'hand-coins', color: 'var(--positive)' },
		other: { icon: 'circle-dot', color: 'var(--muted-2)' }
	};
	function catIcon(cat: string) {
		return (catMeta[cat] ?? catMeta.other).icon;
	}
	function catColor(cat: string) {
		return (catMeta[cat] ?? catMeta.other).color;
	}

	// ---- period filter (affects stats + list + breakdown) ----
	let period = $state<'all' | 'month' | '3m'>('all');
	const periods = $derived([
		{ k: 'all', l: t('finance.periodAll') },
		{ k: 'month', l: t('finance.periodMonth') },
		{ k: '3m', l: t('finance.period3m') }
	] as const);
	function cutoffMs() {
		const now = Date.now();
		if (period === 'month') {
			const d = new Date();
			return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
		}
		if (period === '3m') return now - 90 * 86_400_000;
		return 0;
	}
	const periodFinance = $derived(
		garden.state.finance.filter((f) => new Date(f.date).getTime() >= cutoffMs())
	);
	const pIncome = $derived(
		periodFinance.filter((f) => f.type === 'income').reduce((s, f) => s + f.amount, 0)
	);
	const pExpense = $derived(
		periodFinance.filter((f) => f.type === 'expense').reduce((s, f) => s + f.amount, 0)
	);
	const pNet = $derived(pIncome - pExpense);
	const pMargin = $derived(pIncome ? Math.round((pNet / pIncome) * 100) : 0);

	// ---- type filter (applied before shared list controls) ----
	let typeFilter = $state<'all' | 'income' | 'expense'>('all');
	const typeFilterItems = $derived([
		{ k: 'all', l: t('common.all') },
		{ k: 'income', l: t('finance.income') },
		{ k: 'expense', l: t('finance.expense') }
	] as const);
	const typeFiltered = $derived(
		typeFilter === 'all' ? periodFinance : periodFinance.filter((f) => f.type === typeFilter)
	);

	const controls = createListControls<FinanceRecord>({
		items: () => typeFiltered,
		search: (f, q) =>
			(f.description ?? '').toLowerCase().includes(q) ||
			f.category.toLowerCase().includes(q) ||
			financeCategoryLabel(f.category).toLowerCase().includes(q),
		sortOptions: () => [
			{ key: 'date', label: t('common.date'), value: (f) => f.date },
			{ key: 'amount', label: t('finance.amount'), value: (f) => f.amount },
			{ key: 'category', label: t('finance.category'), value: (f) => f.category }
		],
		defaultSortKey: 'date',
		defaultSortDir: 'desc',
		defaultViewMode: 'table',
		storageKey: 'finance'
	});

	// ---- category breakdown (expenses in period) ----
	const byCategory = $derived.by(() => {
		const map: Record<string, number> = {};
		for (const f of periodFinance)
			if (f.type === 'expense') map[f.category] = (map[f.category] || 0) + f.amount;
		const total = Object.values(map).reduce((s, v) => s + v, 0) || 1;
		return Object.entries(map)
			.map(([cat, amt]) => ({ cat, amt, pct: Math.round((amt / total) * 100) }))
			.sort((a, b) => b.amt - a.amt);
	});

	// ---- trend chart (full-history) ----
	const chartLabels = $derived(garden.financeTrend.map((m) => m.label));
	const chartIncome = $derived(garden.financeTrend.map((m) => m.income));
	const chartExpense = $derived(garden.financeTrend.map((m) => m.expense));

	// ---- add / edit ----
	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		type: 'expense' as 'expense' | 'income',
		category: 'inputs',
		amount: 0,
		currency: 'USD',
		description: '',
		plotId: '',
		cropId: '',
		plantingId: '',
		date: new Date().toISOString().slice(0, 10)
	});
	function openCreate(type: 'expense' | 'income' = 'expense') {
		editingId = null;
		form = {
			type,
			category: type === 'income' ? 'sale' : 'inputs',
			amount: 0,
			currency: settings.state.locale.currency,
			description: '',
			plotId: '',
			cropId: '',
			plantingId: '',
			date: new Date().toISOString().slice(0, 10)
		};
		open = true;
	}
	function openEdit(f: FinanceRecord) {
		editingId = f.id;
		form = {
			type: f.type,
			category: f.category,
			amount: f.amount,
			currency: f.currency || settings.state.locale.currency,
			description: f.description ?? '',
			plotId: f.plotId ?? '',
			cropId: f.cropId ?? '',
			plantingId: f.plantingId ?? '',
			date: f.date.slice(0, 10)
		};
		open = true;
	}
	function save() {
		if (!form.amount || !form.category) return;
		const payload = {
			type: form.type,
			category: form.category,
			amount: form.amount,
			description: form.description || undefined,
			currency: form.currency,
			plotId: form.plotId || undefined,
			cropId: form.cropId || undefined,
			plantingId: form.plantingId || undefined,
			date: new Date(form.date).toISOString()
		};
		if (editingId) {
			garden.updateFinance(editingId, payload);
			ui.success(t('crud.saved'));
		} else {
			garden.addFinance(payload);
			ui.success(t('crud.created'));
		}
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

	const plantingItems = $derived(
		garden.state.plantings
			.filter((p) => !form.cropId || p.cropId === form.cropId)
			.map((p) => ({
				id: p.id,
				crop: garden.cropById[p.cropId]?.name ?? '—',
				plot: garden.plotById[p.plotId]?.name ?? ''
			}))
	);

	function rowActions(f: FinanceRecord) {
		return [
			[
				{ label: t('crud.edit'), icon: 'pencil', onSelect: () => openEdit(f) },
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
		];
	}
</script>

<svelte:head><title>{t('finance.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('finance.title')}
		subtitle={t('finance.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={() => openCreate()}><Icon name="plus" size={12} />{t('finance.add')}</button
			>
		{/snippet}
	</PageHeader>

	<!-- period selector -->
	<div class="border-app bg-surface mb-5 flex w-fit items-center gap-1 rounded-lg border p-1">
		{#each periods as p (p.k)}
			<button
				class="rounded-md px-3 py-1.5 text-xs font-medium transition {period === p.k
					? 'bg-surface-2 text-fg'
					: 'text-muted'}"
				onclick={() => (period = p.k)}>{p.l}</button
			>
		{/each}
	</div>

	<!-- stat cards -->
	<div class="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
		<GlassCard class="p-5" delay={0.05}>
			<div class="mb-2 flex items-center gap-1.5">
				<Icon name="arrow-down-left" size={14} class="text-positive" />
				<span class="text-muted text-xs font-semibold tracking-wider uppercase"
					>{t('finance.income')}</span
				>
			</div>
			<AnimatedMetric value={pIncome} class="text-positive text-3xl" />
		</GlassCard>
		<GlassCard class="p-5" delay={0.1}>
			<div class="mb-2 flex items-center gap-1.5">
				<Icon name="arrow-up-right" size={14} class="text-negative" />
				<span class="text-muted text-xs font-semibold tracking-wider uppercase"
					>{t('finance.expense')}</span
				>
			</div>
			<AnimatedMetric value={pExpense} class="text-negative text-3xl" />
		</GlassCard>
		<GlassCard class="p-5" delay={0.15}>
			<div class="mb-2 flex items-center gap-1.5">
				<Icon name="trending-up" size={14} class="text-accent" />
				<span class="text-muted text-xs font-semibold tracking-wider uppercase"
					>{t('finance.net', { n: pMargin })}</span
				>
			</div>
			<AnimatedMetric
				value={pNet}
				class={pNet >= 0 ? 'text-accent text-3xl' : 'text-negative text-3xl'}
			/>
		</GlassCard>
	</div>

	<!-- trend chart -->
	{#if chartLabels.length}
		<GlassCard class="mb-6 p-6" delay={0.2}>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
				<h2 class="font-semibold">{t('dashboard.incomeVsSpending')}</h2>
				<div class="flex items-center gap-4">
					<span class="text-muted flex items-center gap-1.5 text-xs">
						<span class="h-2.5 w-2.5 rounded-full bg-[var(--accent)]"></span>{t(
							'finance.income'
						)}</span
					>
					<span class="text-muted flex items-center gap-1.5 text-xs">
						<span class="h-2.5 w-2.5 rounded-full bg-[var(--negative)]"></span>{t(
							'finance.expense'
						)}</span
					>
				</div>
			</div>
			<AreaChart income={chartIncome} expense={chartExpense} labels={chartLabels} height={220} />
		</GlassCard>
	{/if}

	<!-- list + breakdown -->
	<div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
		<!-- transactions -->
		<div class="lg:col-span-2">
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
						{#each typeFilterItems as f (f.k)}
							<button
								class="rounded-md px-3 py-1 text-xs font-medium transition {typeFilter === f.k
									? 'bg-surface-2 text-fg'
									: 'text-muted'}"
								onclick={() => (typeFilter = f.k)}>{f.l}</button
							>
						{/each}
					</div>
				</ListToolbar>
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
					>
						<div
							class="border-app bg-surface flex shrink-0 items-center gap-1 rounded-lg border p-1"
						>
							{#each typeFilterItems as f (f.k)}
								<button
									class="rounded-md px-3 py-1 text-xs font-medium transition {typeFilter === f.k
										? 'bg-surface-2 text-fg'
										: 'text-muted'}"
									onclick={() => (typeFilter = f.k)}>{f.l}</button
								>
							{/each}
						</div>
					</ListToolbar>
					<div class="overflow-x-auto">
						<table class="w-full text-sm">
							<thead>
								<tr class="text-muted border-app border-b text-xs tracking-wider uppercase">
									<SortableTh
										column="date"
										active={controls.sortKey === 'date'}
										direction={controls.sortDir}
										align="left"
										applySort={controls.applySort}>{t('common.date')}</SortableTh
									>
									<th class="px-5 py-3 text-left font-semibold">{t('finance.description')}</th>
									<SortableTh
										column="category"
										active={controls.sortKey === 'category'}
										direction={controls.sortDir}
										align="left"
										applySort={controls.applySort}>{t('finance.category')}</SortableTh
									>
									<SortableTh
										column="amount"
										active={controls.sortKey === 'amount'}
										direction={controls.sortDir}
										align="right"
										applySort={controls.applySort}>{t('finance.amount')}</SortableTh
									>
									<th class="w-10 px-5 py-3"></th>
								</tr>
							</thead>
							<tbody>
								{#each controls.pagedList as f (f.id)}
									<tr class="border-app transaction-row border-b last:border-0">
										<td class="text-muted px-5 py-4 whitespace-nowrap">{relTime(f.date, lang)}</td>
										<td class="px-5 py-4">
											<div class="flex items-center gap-3">
												<div
													class="flex h-9 w-9 items-center justify-center rounded-full"
													style={`background: color-mix(in srgb, ${catColor(f.category)} 14%, transparent)`}
												>
													<Icon
														name={catIcon(f.category)}
														size={14}
														style={`color: ${catColor(f.category)}`}
													/>
												</div>
												<div>
													<div class="font-semibold">
														{f.description ?? financeCategoryLabel(f.category)}
													</div>
													{#if f.plotId}
														<div class="text-muted-2 text-[11px]">
															{garden.plotById[f.plotId]?.name ?? ''}
														</div>
													{:else if f.sourceType}
														<div class="text-muted-2 text-[11px] capitalize">
															{t('finance.via')}
															{f.sourceType}
														</div>
													{/if}
												</div>
											</div>
										</td>
										<td class="text-muted px-5 py-4">{financeCategoryLabel(f.category)}</td>
										<td
											class="px-5 py-4 text-right font-semibold whitespace-nowrap {f.type ===
											'income'
												? 'text-positive'
												: 'text-negative'}"
										>
											{f.type === 'income' ? '+' : '−'}{currency(f.amount, f.currency, lang)}
										</td>
										<td class="px-5 py-4 text-right">
											<RowActions actions={rowActions(f)} />
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</GlassCard>
			{:else if controls.list.length}
				<!-- grid view -->
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					{#each controls.pagedList as f (f.id)}
						<GlassCard hover class="p-5">
							<div class="mb-3 flex items-start justify-between">
								<div
									class="flex h-10 w-10 items-center justify-center rounded-xl"
									style={`background: color-mix(in srgb, ${catColor(f.category)} 14%, transparent)`}
								>
									<Icon
										name={catIcon(f.category)}
										size={16}
										style={`color: ${catColor(f.category)}`}
									/>
								</div>
								<RowActions actions={rowActions(f)} />
							</div>
							<h3 class="text-lg font-semibold">
								{f.description ?? financeCategoryLabel(f.category)}
							</h3>
							<div class="text-muted mb-3 text-xs">
								{financeCategoryLabel(f.category)} · {relTime(f.date, lang)}
							</div>
							<div
								class="border-app flex items-center justify-between border-t pt-3 {f.type ===
								'income'
									? 'text-positive'
									: 'text-negative'}"
							>
								<span class="text-xs uppercase">{f.type}</span>
								<span class="display-font text-xl font-bold">
									{f.type === 'income' ? '+' : '−'}{currency(f.amount, f.currency, lang)}
								</span>
							</div>
						</GlassCard>
					{/each}
				</div>
			{:else}
				<GlassCard delay={0.3}>
					<EmptyState
						icon="banknote"
						title={controls.search ? t('crud.noResults') : t('finance.emptyTitle')}
						description={controls.search ? '' : t('finance.emptyDesc')}
					>
						{#if !controls.search}
							<button
								class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
								onclick={() => openCreate()}>{t('finance.add')}</button
							>
						{/if}
					</EmptyState>
				</GlassCard>
			{/if}
		</div>

		<!-- by category -->
		<GlassCard class="p-6" delay={0.3}>
			<div class="mb-4 flex items-center gap-2">
				<Icon name="chart-pie" size={16} class="text-accent" />
				<h2 class="font-semibold">{t('finance.byCategory')}</h2>
			</div>
			{#if byCategory.length}
				<div class="space-y-4">
					{#each byCategory as c (c.cat)}
						<div>
							<div class="mb-1.5 flex items-center justify-between text-sm">
								<span class="flex items-center gap-2 truncate">
									<Icon name={catIcon(c.cat)} size={12} style={`color: ${catColor(c.cat)}`} />
									{financeCategoryLabel(c.cat)}
								</span>
								<span class="font-semibold whitespace-nowrap">
									{currency(c.amt, settings.state.locale.currency, lang)}
								</span>
							</div>
							<div class="bg-surface-2 h-2 overflow-hidden rounded-full">
								<div
									class="h-full rounded-full transition-all duration-700"
									style={`width: ${c.pct}%; background: ${catColor(c.cat)}`}
								></div>
							</div>
							<div class="text-muted-2 mt-0.5 text-right text-[10px]">{c.pct}%</div>
						</div>
					{/each}
				</div>
			{:else}
				<p class="text-muted-2 py-6 text-center text-sm">{t('finance.noExpense')}</p>
			{/if}
		</GlassCard>
	</div>

	<!-- add / edit modal -->
	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('finance.addTitle')}>
		<div class="space-y-4">
			<!-- type toggle -->
			<div class="grid grid-cols-2 gap-3">
				<button
					type="button"
					class="flex items-center justify-center gap-2 rounded-xl border-2 p-3 text-sm font-semibold transition {form.type ===
					'expense'
						? 'text-negative border-[var(--negative)]'
						: 'border-app text-muted'}"
					onclick={() => (form.type = 'expense')}
				>
					<Icon name="arrow-up-right" size={14} />{t('finance.expense')}
				</button>
				<button
					type="button"
					class="flex items-center justify-center gap-2 rounded-xl border-2 p-3 text-sm font-semibold transition {form.type ===
					'income'
						? 'text-positive border-[var(--positive)]'
						: 'border-app text-muted'}"
					onclick={() => (form.type = 'income')}
				>
					<Icon name="arrow-down-left" size={14} />{t('finance.income')}
				</button>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('finance.category')}</span>
					<select bind:value={form.category} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						{#each ['sale', 'inputs', 'labor', 'equipment', 'seed', 'other'] as c (c)}
							<option value={c}>{t('finance.cats.' + c)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase"
						>{t('finance.amountLabel', { currency: form.currency })}</span
					>
					<input
						bind:value={form.amount}
						type="number"
						step="0.01"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
				<input
					bind:value={form.date}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('finance.description')}</span>
				<input
					bind:value={form.description}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('finance.plotOpt')}</span>
					<select bind:value={form.plotId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						<option value="">—</option>
						{#each garden.state.plots as pl (pl.id)}
							<option value={pl.id}>{pl.name}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.crop')}</span>
					<select bind:value={form.cropId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						<option value="">—</option>
						{#each garden.state.crops as c (c.id)}
							<option value={c.id}>{c.name}</option>
						{/each}
					</select>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.title')}</span>
				<select bind:value={form.plantingId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
					<option value="">—</option>
					{#each plantingItems as p (p.id)}
						<option value={p.id}>{p.crop} · {p.plot}</option>
					{/each}
				</select>
			</label>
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
