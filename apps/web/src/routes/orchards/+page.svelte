<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import RowActions from '$lib/components/list/RowActions.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { date, number } from '$lib/utils/format';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import type { OrchardTree, TreeHarvest, TreeStatus } from '$lib/types/garden';

	const lang = $derived(locale());

	// Status badge styling — mirrors the priority/health badges used elsewhere.
	const statusStyle: Record<TreeStatus, { dot: string; badge: string }> = {
		active: { dot: 'bg-positive', badge: 'text-positive' },
		young: { dot: 'bg-info', badge: 'text-info' },
		sick: { dot: 'bg-warning', badge: 'text-warning' },
		unproductive: { dot: 'bg-muted-2', badge: 'text-muted' },
		removed: { dot: 'bg-negative', badge: 'text-negative' }
	};
	const TREE_STATUSES: TreeStatus[] = ['active', 'young', 'sick', 'unproductive', 'removed'];

	let selectedId = $state('');
	let setupOpen = $state(false);
	let addTreeOpen = $state(false);
	let entryOpen = $state(false);
	let editOrchardOpen = $state(false);
	let bulk = $state<Record<string, string>>({});
	let reportMonth = $state(new Date().toISOString().slice(0, 7));
	let bulkDate = $state(new Date().toISOString().slice(0, 10));
	let treeSearch = $state('');
	let setup = $state({
		name: '',
		species: '',
		plotId: '',
		treeCount: 100,
		prefix: 'T'
	});
	let treeForm = $state({ code: '', row: '', position: '', status: 'active' as TreeStatus });
	let editingTreeId = $state<string | null>(null);
	let orchardForm = $state({ name: '', species: '', plotId: '', notes: '' });
	let entry = $state({
		treeId: '',
		quantity: 1,
		date: new Date().toISOString().slice(0, 10),
		notes: ''
	});

	// Reusable confirmation dialog (orchard / tree / harvest deletions).
	let confirmState = $state<{
		open: boolean;
		title: string;
		message: string;
		onConfirm: () => void;
	}>({ open: false, title: '', message: '', onConfirm: () => {} });

	const selected = $derived(
		garden.state.orchards.find((orchard) => orchard.id === selectedId) ?? garden.state.orchards[0]
	);
	const trees = $derived(
		selected ? garden.state.orchardTrees.filter((tree) => tree.orchardId === selected.id) : []
	);
	const activeTrees = $derived(trees.filter((tree) => tree.status === 'active').length);
	const monthHarvests = $derived(
		selected
			? garden.state.treeHarvests.filter(
					(harvest) =>
						harvest.orchardId === selected.id && harvest.harvestedAt.slice(0, 7) === reportMonth
				)
			: []
	);
	const totalThisMonth = $derived(
		monthHarvests.reduce((sum, harvest) => sum + harvest.quantity, 0)
	);
	const recordedTrees = $derived(new Set(monthHarvests.map((harvest) => harvest.treeId)).size);
	const averageThisMonth = $derived(activeTrees ? totalThisMonth / activeTrees : 0);
	const harvestByTree = $derived(
		Object.fromEntries(
			trees.map((tree) => [
				tree.id,
				monthHarvests
					.filter((harvest) => harvest.treeId === tree.id)
					.reduce((sum, harvest) => sum + harvest.quantity, 0)
			])
		)
	);
	/** Unit label shared across the orchard's harvests (coconuts → "piece"). */
	const harvestUnit = $derived(monthHarvests[0]?.unit ?? 'piece');
	const unitLabel = $derived(t('enums.unit.' + harvestUnit));
	const recentHarvests = $derived(
		[...monthHarvests].sort((a, b) => b.harvestedAt.localeCompare(a.harvestedAt)).slice(0, 8)
	);
	const selectedPlot = $derived(selected?.plotId ? garden.plotById[selected.plotId] : undefined);
	const filteredTrees = $derived.by(() => {
		const q = treeSearch.trim().toLowerCase();
		if (!q) return trees;
		return trees.filter(
			(tree) =>
				tree.code.toLowerCase().includes(q) ||
				(tree.row ?? '').toLowerCase().includes(q) ||
				(tree.position ?? '').toLowerCase().includes(q) ||
				t('enums.treeStatus.' + tree.status)
					.toLowerCase()
					.includes(q)
		);
	});

	function openSetup() {
		setup = {
			name: '',
			species: '',
			plotId: garden.state.plots[0]?.id ?? '',
			treeCount: 100,
			prefix: 'T'
		};
		setupOpen = true;
	}
	function saveSetup() {
		if (!setup.name.trim()) return;
		const orchard = garden.addOrchard({
			name: setup.name.trim(),
			species: setup.species.trim() || t('orchards.setup.speciesPlaceholder'),
			plotId: setup.plotId || undefined
		});
		garden.addOrchardTrees(
			orchard.id,
			Math.max(0, Math.floor(setup.treeCount)),
			setup.prefix.trim() || 'T'
		);
		selectedId = orchard.id;
		setupOpen = false;
		ui.success(t('orchards.toast.created'));
	}

	function openEditOrchard() {
		if (!selected) return;
		orchardForm = {
			name: selected.name,
			species: selected.species,
			plotId: selected.plotId ?? '',
			notes: selected.notes ?? ''
		};
		editOrchardOpen = true;
	}
	function saveOrchard() {
		if (!selected || !orchardForm.name.trim()) return;
		garden.updateOrchard(selected.id, {
			name: orchardForm.name.trim(),
			species: orchardForm.species.trim() || t('orchards.setup.speciesPlaceholder'),
			plotId: orchardForm.plotId || undefined,
			notes: orchardForm.notes || undefined
		});
		editOrchardOpen = false;
		ui.success(t('orchards.edit.savedToast'));
	}
	function askDeleteOrchard() {
		if (!selected) return;
		const id = selected.id;
		const name = selected.name;
		confirmState = {
			open: true,
			title: t('orchards.confirm.title'),
			message: t('orchards.confirm.message', { name }),
			onConfirm: () => {
				garden.removeOrchard(id);
				selectedId = '';
				ui.success(t('orchards.toast.removed'));
			}
		};
	}

	function openAddTree() {
		editingTreeId = null;
		treeForm = { code: '', row: '', position: '', status: 'active' };
		addTreeOpen = true;
	}
	function openEditTree(tree: OrchardTree) {
		editingTreeId = tree.id;
		treeForm = {
			code: tree.code,
			row: tree.row ?? '',
			position: tree.position ?? '',
			status: tree.status
		};
		addTreeOpen = true;
	}
	function saveTree() {
		if (!selected || !treeForm.code.trim()) return;
		const code = treeForm.code.trim();
		if (
			trees.some(
				(tree) => tree.id !== editingTreeId && tree.code.toLowerCase() === code.toLowerCase()
			)
		) {
			ui.error(t('orchards.toast.dupCode'));
			return;
		}
		const payload = {
			code,
			row: treeForm.row || undefined,
			position: treeForm.position || undefined,
			status: treeForm.status
		};
		if (editingTreeId) {
			garden.updateOrchardTree(editingTreeId, payload);
			addTreeOpen = false;
			ui.success(t('orchards.tree.savedToast'));
		} else {
			garden.addOrchardTree({ orchardId: selected.id, ...payload });
			addTreeOpen = false;
			ui.success(t('orchards.toast.treeAdded'));
		}
	}
	function askDeleteTree(tree: OrchardTree) {
		confirmState = {
			open: true,
			title: t('orchards.tree.removeConfirmTitle'),
			message: t('orchards.tree.removeConfirm', { code: tree.code }),
			onConfirm: () => {
				garden.removeOrchardTree(tree.id);
				ui.success(t('orchards.tree.removedToast'));
			}
		};
	}

	function openEntry(tree?: OrchardTree) {
		entry = {
			treeId: tree?.id ?? trees[0]?.id ?? '',
			quantity: 1,
			date: bulkDate,
			notes: ''
		};
		entryOpen = true;
	}
	function saveEntry() {
		if (!selected || !entry.treeId || !Number.isFinite(entry.quantity) || entry.quantity < 0)
			return;
		garden.addTreeHarvest({
			treeId: entry.treeId,
			orchardId: selected.id,
			quantity: entry.quantity,
			unit: harvestUnit,
			harvestedAt: new Date(entry.date).toISOString(),
			notes: entry.notes || undefined
		});
		entryOpen = false;
		ui.success(t('orchards.toast.harvestSaved'));
	}
	function saveBulk() {
		if (!selected) return;
		if (!bulkDate || !bulkDate.startsWith(reportMonth)) {
			ui.error(t('orchards.toast.badDate'));
			return;
		}
		const harvestIso = new Date(bulkDate).toISOString();
		const records = trees.flatMap((tree) => {
			const quantity = Number(bulk[tree.id]);
			return Number.isFinite(quantity) && quantity >= 0 && bulk[tree.id] !== ''
				? [
						{
							treeId: tree.id,
							orchardId: selected.id,
							quantity,
							unit: harvestUnit,
							harvestedAt: harvestIso
						}
					]
				: [];
		});
		if (!records.length) return;
		garden.addTreeHarvests(records);
		bulk = {};
		ui.success(t('orchards.toast.bulkSaved', { n: records.length }));
	}
	function setReportMonth() {
		if (!bulkDate.startsWith(reportMonth)) bulkDate = `${reportMonth}-01`;
	}

	function askDeleteHarvest(harvest: TreeHarvest) {
		confirmState = {
			open: true,
			title: t('orchards.recent.removeConfirmTitle'),
			message: t('orchards.recent.removeConfirm'),
			onConfirm: () => {
				garden.removeTreeHarvest(harvest.id);
				ui.success(t('orchards.recent.removedToast'));
			}
		};
	}
	function runConfirm() {
		const fn = confirmState.onConfirm;
		confirmState = { ...confirmState, open: false };
		fn();
	}
</script>

<svelte:head><title>{t('orchards.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('orchards.eyebrow')}
		title={t('orchards.title')}
		subtitle={t('orchards.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openSetup}><Icon name="plus" size={14} />{t('orchards.new')}</button
			>
			{#if selected}
				<button
					class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
					onclick={() => openEntry()}
				>
					<Icon name="shopping-basket" size={14} />{t('orchards.recordHarvest')}
				</button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if garden.state.orchards.length === 0}
		<GlassCard>
			<EmptyState
				icon="trees"
				title={t('orchards.emptyTitle')}
				description={t('orchards.emptyDesc')}
			>
				<button class="btn-accent rounded-lg px-4 py-2.5 text-sm font-semibold" onclick={openSetup}
					>{t('orchards.createFirst')}</button
				>
			</EmptyState>
		</GlassCard>
	{:else if selected}
		<!-- Orchard selector + management -->
		<div class="mb-6 flex flex-wrap items-center gap-2">
			<span class="text-muted text-xs font-semibold tracking-wider uppercase"
				>{t('orchards.selector')}</span
			>
			{#each garden.state.orchards as orchard (orchard.id)}
				<button
					class="rounded-lg px-3 py-2 text-sm font-medium transition {orchard.id === selected.id
						? 'btn-accent'
						: 'btn-ghost'}"
					onclick={() => (selectedId = orchard.id)}>{orchard.name}</button
				>
			{/each}
			<div class="ml-auto flex flex-wrap items-center gap-2">
				<div class="text-muted hidden items-center gap-2 text-xs sm:flex">
					<span
						>{t('orchards.details.species')}: <span class="text-fg">{selected.species}</span></span
					>
					{#if selectedPlot}
						<span class="text-muted-2">·</span>
						<span>{selectedPlot.name}</span>
					{/if}
					<span class="text-muted-2">·</span>
					<span>{t('orchards.details.trees', { n: trees.length })}</span>
				</div>
				<button
					class="btn-ghost flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
					onclick={openEditOrchard}
				>
					<Icon name="pencil" size={14} />{t('crud.edit')}
				</button>
				<button
					class="btn-ghost text-negative flex h-9 w-9 items-center justify-center rounded-lg"
					title={t('orchards.delete')}
					aria-label={t('orchards.delete')}
					onclick={askDeleteOrchard}
				>
					<Icon name="trash-2" size={14} />
				</button>
			</div>
		</div>

		<div class="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
			<GlassCard class="p-4" delay={0.05}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('orchards.statTotal')}
				</div>
				<AnimatedMetric value={trees.length} />
			</GlassCard>
			<GlassCard class="p-4" delay={0.1}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('orchards.statActive')}
				</div>
				<AnimatedMetric value={activeTrees} />
			</GlassCard>
			<GlassCard class="p-4" delay={0.15}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('orchards.statThisMonth')}
				</div>
				<AnimatedMetric value={totalThisMonth} suffix={' ' + unitLabel} />
			</GlassCard>
			<GlassCard class="p-4" delay={0.2}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('orchards.statAverage')}
				</div>
				<AnimatedMetric value={averageThisMonth} decimals={1} suffix={' ' + unitLabel} />
			</GlassCard>
		</div>

		<div class="mb-6 grid gap-6 xl:grid-cols-[1.1fr_1fr]">
			<!-- Monthly harvest board -->
			<GlassCard class="p-5" delay={0.2}>
				<div class="mb-4 flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="display-font text-lg font-bold">{t('orchards.board.title')}</h2>
						<p class="text-muted text-sm">{t('orchards.board.desc')}</p>
					</div>
					<div class="flex flex-wrap items-center gap-3">
						<label class="text-muted flex items-center gap-1.5 text-xs">
							{t('orchards.board.month')}
							<input
								bind:value={reportMonth}
								onchange={setReportMonth}
								type="month"
								class="input-glass rounded-lg px-2 py-1.5 text-sm"
							/>
						</label>
						<span class="text-muted text-sm tabular-nums"
							>{t('orchards.board.recorded', {
								recorded: recordedTrees,
								active: activeTrees
							})}</span
						>
					</div>
				</div>
				{#if trees.length}
					<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
						{#each trees.filter((tree) => tree.status !== 'removed') as tree (tree.id)}
							<label
								class="border-app rounded-xl border p-3 transition hover:border-[var(--border-bright)]"
							>
								<span class="mb-1 block text-sm font-semibold">{tree.code}</span>
								<span class="text-muted mb-2 block text-xs"
									>{t('orchards.board.current')}: {number(harvestByTree[tree.id] ?? 0, lang)}
									{unitLabel}</span
								>
								<input
									bind:value={bulk[tree.id]}
									type="number"
									min="0"
									step="1"
									placeholder="—"
									class="input-glass w-full rounded-lg px-2.5 py-2 text-sm"
								/>
							</label>
						{/each}
					</div>
					<div class="mt-4 flex flex-wrap items-end justify-between gap-3">
						<label>
							<span class="text-muted block text-xs tracking-wider uppercase"
								>{t('orchards.board.harvestDate')}</span
							>
							<input
								bind:value={bulkDate}
								type="date"
								class="input-glass mt-1 rounded-lg px-2.5 py-2 text-sm"
							/>
						</label>
						<button
							class="btn-accent rounded-lg px-4 py-2.5 text-sm font-semibold"
							onclick={saveBulk}>{t('orchards.board.save')}</button
						>
					</div>
				{:else}
					<p class="text-muted text-sm">{t('orchards.board.emptyTrees')}</p>
				{/if}
			</GlassCard>

			<!-- Tree register -->
			<GlassCard class="p-5" delay={0.25}>
				<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
					<div>
						<h2 class="display-font flex items-center gap-2 text-lg font-bold">
							{t('orchards.register.title')}
							<span class="bg-surface-2 text-muted rounded-md px-1.5 py-0.5 text-[10px] font-bold"
								>{t('orchards.register.count', { n: trees.length })}</span
							>
						</h2>
						<p class="text-muted text-sm">{t('orchards.register.desc')}</p>
					</div>
					<button
						class="btn-ghost flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
						onclick={openAddTree}><Icon name="plus" size={14} />{t('orchards.register.add')}</button
					>
				</div>
				{#if trees.length}
					<div class="relative mb-3">
						<Icon
							name="search"
							size={14}
							class="text-muted-2 absolute top-1/2 left-3 -translate-y-1/2"
						/>
						<input
							bind:value={treeSearch}
							placeholder={t('orchards.register.search')}
							class="input-glass w-full rounded-lg py-2 pr-3 pl-9 text-sm"
						/>
					</div>
				{/if}
				<div class="max-h-[26rem] space-y-2 overflow-y-auto">
					{#each filteredTrees as tree (tree.id)}
						<div class="border-app transaction-row flex items-center gap-3 rounded-xl border p-3">
							<div
								class="bg-accent-dim flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
							>
								<Icon name="tree-palm" size={17} class="text-accent" />
							</div>
							<div class="min-w-0 flex-1">
								<div class="truncate font-semibold">{tree.code}</div>
								<div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
									<span
										class="bg-surface-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] {statusStyle[
											tree.status
										].badge}"
									>
										<span class="h-1.5 w-1.5 rounded-full {statusStyle[tree.status].dot}"></span>
										{t('enums.treeStatus.' + tree.status)}
									</span>
									{#if tree.row}
										<span class="text-muted">{t('orchards.tree.row')} {tree.row}</span>
									{/if}
									{#if tree.position}
										<span class="text-muted-2">· {tree.position}</span>
									{/if}
								</div>
							</div>
							<div class="text-right">
								<div class="font-semibold tabular-nums">
									{number(harvestByTree[tree.id] ?? 0, lang)}
								</div>
								<div class="text-muted text-[11px]">{unitLabel} / mo</div>
							</div>
							<RowActions
								actions={[
									[
										{
											label: t('orchards.recordHarvest'),
											icon: 'shopping-basket',
											onSelect: () => openEntry(tree)
										},
										{
											label: t('crud.edit'),
											icon: 'pencil',
											onSelect: () => openEditTree(tree)
										}
									],
									[
										{
											label: t('crud.delete'),
											icon: 'trash-2',
											danger: true,
											onSelect: () => askDeleteTree(tree)
										}
									]
								]}
							/>
						</div>
					{:else}
						<p class="text-muted py-6 text-center text-sm">
							{treeSearch ? t('crud.noResults') : t('orchards.register.empty')}
						</p>
					{/each}
				</div>
			</GlassCard>
		</div>

		<!-- Recent harvests -->
		<GlassCard class="p-5" delay={0.3}>
			<h2 class="display-font mb-3 text-lg font-bold">{t('orchards.recent.title')}</h2>
			{#if recentHarvests.length}
				<div class="space-y-1">
					{#each recentHarvests as harvest (harvest.id)}
						<div
							class="border-app group flex items-center justify-between gap-2 border-b py-2 last:border-0"
						>
							<span class="truncate font-medium"
								>{garden.orchardTreeById[harvest.treeId]?.code ??
									t('orchards.recent.unknownTree')}</span
							>
							<span class="text-muted flex shrink-0 items-center gap-3 tabular-nums">
								<span>{number(harvest.quantity, lang)} {t('enums.unit.' + harvest.unit)}</span>
								<span class="hidden sm:inline">{date(harvest.harvestedAt, lang)}</span>
								<button
									class="text-muted-2 hover:text-negative opacity-0 transition group-hover:opacity-100"
									title={t('orchards.recent.delete')}
									aria-label={t('orchards.recent.delete')}
									onclick={() => askDeleteHarvest(harvest)}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</span>
						</div>
					{/each}
				</div>
			{:else}
				<p class="text-muted text-sm">{t('orchards.recent.empty')}</p>
			{/if}
		</GlassCard>
	{/if}
</div>

<!-- Create orchard -->
<Modal bind:open={setupOpen} title={t('orchards.setup.title')}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.setup.name')}</span>
			<input
				bind:value={setup.name}
				class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				placeholder={t('orchards.setup.namePlaceholder')}
			/>
		</label>
		<div class="grid grid-cols-2 gap-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase"
					>{t('orchards.setup.species')}</span
				>
				<input
					bind:value={setup.species}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					placeholder={t('orchards.setup.speciesPlaceholder')}
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase"
					>{t('orchards.setup.treeCount')}</span
				>
				<input
					bind:value={setup.treeCount}
					type="number"
					min="0"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
		</div>
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.setup.prefix')}</span>
			<input
				bind:value={setup.prefix}
				class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				placeholder="T"
			/>
		</label>
		{#if garden.state.plots.length}
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.setup.plot')}</span>
				<select bind:value={setup.plotId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
					{#each garden.state.plots as plot (plot.id)}
						<option value={plot.id}>{plot.name}</option>
					{/each}
				</select>
			</label>
		{/if}
	</div>
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (setupOpen = false)}
				>{t('common.cancel')}</button
			>
			<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveSetup}
				>{t('orchards.setup.create')}</button
			>
		</div>
	{/snippet}
</Modal>

<!-- Edit orchard -->
<Modal bind:open={editOrchardOpen} title={t('orchards.edit.title')}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.edit.name')}</span>
			<input bind:value={orchardForm.name} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
		</label>
		<div class="grid grid-cols-2 gap-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.edit.species')}</span
				>
				<input
					bind:value={orchardForm.species}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					placeholder={t('orchards.setup.speciesPlaceholder')}
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.edit.plot')}</span>
				<select
					bind:value={orchardForm.plotId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				>
					<option value="">{t('orchards.details.noPlot')}</option>
					{#each garden.state.plots as plot (plot.id)}
						<option value={plot.id}>{plot.name}</option>
					{/each}
				</select>
			</label>
		</div>
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.edit.notes')}</span>
			<textarea
				bind:value={orchardForm.notes}
				rows="2"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea>
		</label>
	</div>
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button
				class="btn-ghost rounded-lg px-4 py-2 text-sm"
				onclick={() => (editOrchardOpen = false)}>{t('common.cancel')}</button
			>
			<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveOrchard}
				>{t('orchards.edit.save')}</button
			>
		</div>
	{/snippet}
</Modal>

<!-- Add / edit tree -->
<Modal
	bind:open={addTreeOpen}
	title={editingTreeId ? t('orchards.tree.titleEdit') : t('orchards.tree.titleAdd')}
>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.tree.code')}</span>
			<input
				bind:value={treeForm.code}
				class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				placeholder={t('orchards.tree.codePlaceholder')}
			/>
		</label>
		<div class="grid grid-cols-2 gap-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.tree.row')}</span>
				<input bind:value={treeForm.row} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase"
					>{t('orchards.tree.position')}</span
				>
				<input
					bind:value={treeForm.position}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
		</div>
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.tree.status')}</span>
			<select bind:value={treeForm.status} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
				{#each TREE_STATUSES.filter((s) => editingTreeId || s !== 'removed') as s (s)}
					<option value={s}>{t('enums.treeStatus.' + s)}</option>
				{/each}
			</select>
		</label>
	</div>
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (addTreeOpen = false)}
				>{t('common.cancel')}</button
			>
			<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveTree}
				>{editingTreeId ? t('orchards.tree.save') : t('orchards.tree.add')}</button
			>
		</div>
	{/snippet}
</Modal>

<!-- Record harvest -->
<Modal bind:open={entryOpen} title={t('orchards.entry.title')}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.entry.tree')}</span>
			<select bind:value={entry.treeId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
				{#each trees as tree (tree.id)}
					<option value={tree.id}>{tree.code}</option>
				{/each}
			</select>
		</label>
		<div class="grid grid-cols-2 gap-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase"
					>{t('orchards.entry.quantity')}</span
				>
				<input
					bind:value={entry.quantity}
					type="number"
					min="0"
					step="1"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.entry.date')}</span>
				<input
					bind:value={entry.date}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
		</div>
		<label class="block">
			<span class="text-muted text-xs tracking-wider uppercase">{t('orchards.entry.notes')}</span>
			<input bind:value={entry.notes} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
		</label>
	</div>
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (entryOpen = false)}
				>{t('common.cancel')}</button
			>
			<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveEntry}
				>{t('orchards.entry.save')}</button
			>
		</div>
	{/snippet}
</Modal>

<!-- Reusable delete confirmation -->
<Modal bind:open={confirmState.open} title={confirmState.title}>
	<div class="flex items-start gap-3">
		<div
			class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(248,113,113,0.12)]"
		>
			<Icon name="trash-2" size={16} class="text-negative" />
		</div>
		<p class="text-muted pt-1.5 text-sm">{confirmState.message}</p>
	</div>
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button
				class="btn-ghost rounded-lg px-4 py-2 text-sm"
				onclick={() => (confirmState.open = false)}>{t('common.cancel')}</button
			>
			<button
				class="flex items-center gap-2 rounded-lg bg-[var(--negative)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
				onclick={runConfirm}
			>
				<Icon name="trash-2" size={12} />{t('crud.delete')}
			</button>
		</div>
	{/snippet}
</Modal>
