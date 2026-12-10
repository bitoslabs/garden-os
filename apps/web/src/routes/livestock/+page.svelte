<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import ListToolbar from '$lib/components/list/ListToolbar.svelte';
	import Pagination from '$lib/components/list/Pagination.svelte';
	import SortableTh from '$lib/components/list/SortableTh.svelte';
	import RowActions from '$lib/components/list/RowActions.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import LivestockMovementModal from '$lib/components/livestock/LivestockMovementModal.svelte';
	import LivestockBirthModal from '$lib/components/livestock/LivestockBirthModal.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { createListControls } from '$lib/utils/list.svelte';
	import { currency, number, date as fmtDate, relTime } from '$lib/utils/format';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import type { LivestockFeedLog } from '$lib/core/generated/LivestockFeedLog';
	import type {
		LivestockProfile,
		LivestockSpecies,
		LivestockStatus,
		HealthType,
		ProductType,
		Unit,
		LivestockMovementType
	} from '$lib/types/garden';

	const lang = $derived(locale());
	const ALL_SPECIES = '__all__';

	const speciesIcon: Record<LivestockSpecies, string> = {
		chicken: 'egg',
		duck: 'egg',
		cow: 'paw-print',
		pig: 'paw-print',
		goat: 'paw-print',
		sheep: 'paw-print',
		fish: 'fish',
		other: 'paw-print'
	};
	const statusColor: Record<LivestockStatus, string> = {
		active: 'text-positive',
		sold: 'text-muted-2',
		deceased: 'text-negative',
		transferred: 'text-warning'
	};
	const healthIcon: Record<HealthType, string> = {
		vaccination: 'syringe',
		treatment: 'pill',
		checkup: 'stethoscope',
		illness: 'thermometer'
	};
	const sevTint: Record<string, string> = {
		low: 'text-muted',
		medium: 'text-warning',
		high: 'text-negative'
	};

	// ---- KPIs ----
	const totalHead = $derived(garden.state.livestock.reduce((s, l) => s + l.count, 0));
	const activeHead = $derived(garden.activeLivestock.reduce((s, l) => s + l.count, 0));
	const speciesCount = $derived(new Set(garden.state.livestock.map((l) => l.species)).size);
	const prodThisMonth = $derived.by(() => {
		const now = new Date();
		return garden.state.livestockProduction
			.filter((p) => {
				const d = new Date(p.date);
				return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
			})
			.reduce((s, p) => s + p.quantity, 0);
	});

	// ---- tabs ----
	let tab = $state<'animals' | 'health' | 'production' | 'feed'>('animals');

	// ---- Precision Livestock (PLF): Offline-first Withdrawal & Feed/FCR persistence ----
	const PLF_STORAGE_KEY = 'gardenos:livestock-plf:v1';

	interface WithdrawalEntry {
		withdrawalUntil: string;
		withdrawalDays: number;
		treatment: string;
		appliedAt: string;
	}

	interface PlfState {
		withdrawals: Record<string, WithdrawalEntry>;
		feedLogs: LivestockFeedLog[];
	}

	function loadPlf(): PlfState {
		if (!browser) return { withdrawals: {}, feedLogs: [] };
		try {
			const raw = localStorage.getItem(PLF_STORAGE_KEY);
			if (!raw) return { withdrawals: {}, feedLogs: [] };
			const parsed = JSON.parse(raw) as Partial<PlfState>;
			return {
				withdrawals: parsed.withdrawals && typeof parsed.withdrawals === 'object' ? parsed.withdrawals : {},
				feedLogs: Array.isArray(parsed.feedLogs) ? parsed.feedLogs : []
			};
		} catch {
			return { withdrawals: {}, feedLogs: [] };
		}
	}

	let plf = $state<PlfState>(loadPlf());

	function persistPlf() {
		if (!browser) return;
		try {
			localStorage.setItem(PLF_STORAGE_KEY, JSON.stringify(plf));
		} catch {
			// Ignore quota errors
		}
	}

	const activeWithdrawals = $derived.by(() => {
		const nowMs = Date.now();
		const list: {
			animalId: string;
			animalName: string;
			species: string;
			entry: WithdrawalEntry;
			daysRemaining: number;
		}[] = [];

		for (const [animalId, entry] of Object.entries(plf.withdrawals)) {
			const untilMs = Date.parse(entry.withdrawalUntil);
			if (!Number.isNaN(untilMs) && untilMs >= nowMs) {
				const animal = garden.state.livestock.find((a) => a.id === animalId);
				list.push({
					animalId,
					animalName: animal?.name ?? animalId,
					species: animal?.species ?? 'other',
					entry,
					daysRemaining: Math.max(1, Math.ceil((untilMs - nowMs) / 86_400_000))
				});
			}
		}
		return list.sort((a, b) => b.daysRemaining - a.daysRemaining);
	});

	function clearWithdrawal(animalId: string) {
		const next = { ...plf.withdrawals };
		delete next[animalId];
		plf.withdrawals = next;
		persistPlf();
		ui.success('Withdrawal lock cleared');
	}

	// ---- Feed Ration & FCR ----
	let feedOpen = $state(false);
	let feedForm = $state({
		animalId: '',
		feedName: '',
		quantityKg: 25,
		weightGainKg: '',
		cost: 0,
		date: new Date().toISOString().slice(0, 10),
		notes: ''
	});

	function openFeedModal(a?: LivestockProfile) {
		feedForm = {
			animalId: a?.id ?? garden.state.livestock[0]?.id ?? '',
			feedName: '',
			quantityKg: 25,
			weightGainKg: '',
			cost: 0,
			date: new Date().toISOString().slice(0, 10),
			notes: ''
		};
		feedOpen = true;
	}

	function saveFeedLog() {
		if (!feedForm.animalId || !feedForm.feedName.trim() || Number(feedForm.quantityKg) <= 0) {
			ui.warn('Select an animal/herd, feed name, and feed kg');
			return;
		}
		const gainStr = String(feedForm.weightGainKg ?? '').trim();
		const gainVal = gainStr ? Number(gainStr) : null;
		const log: LivestockFeedLog = {
			id: `feed_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
			animalId: feedForm.animalId,
			inputId: null,
			feedName: feedForm.feedName.trim(),
			quantityKg: Number(feedForm.quantityKg),
			date: new Date(feedForm.date || Date.now()).toISOString(),
			avgWeightKg: gainVal !== null && !Number.isNaN(gainVal) && gainVal > 0 ? gainVal : null,
			cost: Number(feedForm.cost) > 0 ? Number(feedForm.cost) : null,
			currency: settings.state.locale.currency || 'USD',
			notes: feedForm.notes.trim() || null
		};
		plf.feedLogs = [log, ...plf.feedLogs];
		persistPlf();
		feedOpen = false;
		ui.success('Feed ration logged');
	}

	function removeFeedLog(id: string) {
		plf.feedLogs = plf.feedLogs.filter((f) => f.id !== id);
		persistPlf();
		ui.success(t('crud.deleted'));
	}

	function evaluateFcr(fcr: number | null): { label: string; badge: string } {
		if (fcr === null) return { label: 'No gain data', badge: 'bg-surface-2 text-muted' };
		if (fcr <= 2.0) {
			return {
				label: 'Excellent',
				badge: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.3)]'
			};
		}
		if (fcr <= 3.5) {
			return {
				label: 'Normal',
				badge: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.3)]'
			};
		}
		return {
			label: 'High FCR',
			badge: 'bg-[rgba(248,113,113,0.16)] text-negative border-[rgba(248,113,113,0.34)]'
		};
	}

	const feedSummary = $derived.by(() => {
		const totalFeedKg = plf.feedLogs.reduce((s, f) => s + f.quantityKg, 0);
		const totalGainKg = plf.feedLogs.reduce((s, f) => s + (f.avgWeightKg ?? 0), 0);
		const totalCost = plf.feedLogs.reduce((s, f) => s + (f.cost ?? 0), 0);
		const overallFcr = totalGainKg > 0 ? totalFeedKg / totalGainKg : null;

		const byAnimal = new Map<string, { feedKg: number; gainKg: number; cost: number; count: number }>();
		for (const f of plf.feedLogs) {
			const cur = byAnimal.get(f.animalId) ?? { feedKg: 0, gainKg: 0, cost: 0, count: 0 };
			cur.feedKg += f.quantityKg;
			cur.gainKg += f.avgWeightKg ?? 0;
			cur.cost += f.cost ?? 0;
			cur.count += 1;
			byAnimal.set(f.animalId, cur);
		}
		const perAnimal = Array.from(byAnimal.entries()).map(([animalId, stats]) => ({
			animalId,
			name: animalName(animalId),
			...stats,
			fcr: stats.gainKg > 0 ? stats.feedKg / stats.gainKg : null
		}));

		return { totalFeedKg, totalGainKg, totalCost, overallFcr, perAnimal };
	});

	// ---- species filter + list controls (search / sort / view) ----
	let speciesFilter = $state<string>(ALL_SPECIES);
	const speciesItems = [
		{ label: t('livestock.species') + ': ' + t('common.all'), value: ALL_SPECIES },
		...(
			['chicken', 'duck', 'cow', 'pig', 'goat', 'sheep', 'fish', 'other'] as LivestockSpecies[]
		).map((s) => ({ label: t('enums.species.' + s), value: s }))
	];
	const speciesFiltered = $derived(
		garden.state.livestock.filter(
			(l) => speciesFilter === ALL_SPECIES || l.species === speciesFilter
		)
	);

	const controls = createListControls<LivestockProfile>({
		items: () => speciesFiltered,
		search: (l, q) =>
			l.name.toLowerCase().includes(q) ||
			(l.breed ?? '').toLowerCase().includes(q) ||
			(l.tagId ?? '').toLowerCase().includes(q),
		sortOptions: () => [
			{ key: 'name', label: t('common.name'), value: (l) => l.name },
			{ key: 'species', label: t('livestock.species'), value: (l) => l.species },
			{ key: 'status', label: t('livestock.status'), value: (l) => l.status },
			{ key: 'count', label: t('livestock.count'), value: (l) => l.count },
			{ key: 'birth', label: t('livestock.birthDate'), value: (l) => l.birthDate ?? '' }
		],
		defaultSortKey: 'name',
		defaultViewMode: 'grid',
		storageKey: 'livestock'
	});

	// ---- add / edit animal ----
	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		name: '',
		species: 'chicken' as LivestockSpecies,
		breed: '',
		tagId: '',
		sex: 'female' as 'male' | 'female' | 'mixed',
		count: 1,
		birthDate: '',
		status: 'active' as LivestockStatus,
		notes: ''
	});
	// acquisition (purchase) details, shown only when creating
	let acq = $state({
		enabled: true,
		date: new Date().toISOString().slice(0, 10),
		supplier: '',
		unitPrice: 0,
		totalAmount: 0,
		currency: 'USD',
		reference: '',
		notes: ''
	});

	function openCreate() {
		editingId = null;
		form = {
			name: '',
			species: 'chicken',
			breed: '',
			tagId: '',
			sex: 'female',
			count: 1,
			birthDate: '',
			status: 'active',
			notes: ''
		};
		acq = {
			enabled: true,
			date: new Date().toISOString().slice(0, 10),
			supplier: '',
			unitPrice: 0,
			totalAmount: 0,
			currency: settings.state.locale.currency,
			reference: '',
			notes: ''
		};
		open = true;
	}
	function openEdit(a: LivestockProfile) {
		editingId = a.id;
		form = {
			name: a.name,
			species: a.species,
			breed: a.breed ?? '',
			tagId: a.tagId ?? '',
			sex: a.sex ?? 'mixed',
			count: a.count,
			birthDate: a.birthDate ? a.birthDate.slice(0, 10) : '',
			status: a.status,
			notes: a.notes ?? ''
		};
		open = true;
	}
	function save() {
		if (!form.name.trim()) return;
		const birthDate = form.birthDate ? new Date(form.birthDate).toISOString() : undefined;
		if (editingId) {
			garden.updateLivestock(editingId, { ...form, birthDate });
			ui.success(t('crud.saved'));
		} else {
			garden.acquireLivestock(
				{
					name: form.name,
					species: form.species,
					breed: form.breed || undefined,
					tagId: form.tagId || undefined,
					sex: form.sex,
					birthDate,
					notes: form.notes || undefined
				},
				{
					count: Math.max(1, Math.floor(form.count)),
					date: acq.date ? new Date(acq.date).toISOString() : new Date().toISOString(),
					counterparty: acq.supplier || undefined,
					unitPrice: acq.unitPrice || undefined,
					totalAmount: acq.totalAmount || undefined,
					currency: acq.currency,
					reference: acq.reference || undefined,
					notes: acq.notes || undefined
				}
			);
			ui.success(t('crud.created'));
		}
		open = false;
	}

	// ---- health log ----
	let healthOpen = $state(false);
	let healthForm = $state({
		animalId: '',
		type: 'checkup' as HealthType,
		severity: 'low' as 'low' | 'medium' | 'high',
		description: '',
		cost: 0,
		vetName: '',
		withdrawalDays: 0,
		date: new Date().toISOString().slice(0, 10)
	});
	const previewWithdrawalUntil = $derived.by(() => {
		const days = Math.max(0, Math.round(Number(healthForm.withdrawalDays) || 0));
		if (days <= 0) return null;
		const baseMs = Date.parse(healthForm.date || new Date().toISOString().slice(0, 10));
		if (Number.isNaN(baseMs)) return null;
		return new Date(baseMs + days * 86_400_000).toISOString();
	});
	function openHealth(a?: LivestockProfile) {
		healthForm = {
			animalId: a?.id ?? '',
			type: 'checkup',
			severity: 'low',
			description: '',
			cost: 0,
			vetName: '',
			withdrawalDays: 0,
			date: new Date().toISOString().slice(0, 10)
		};
		healthOpen = true;
	}
	function saveHealth() {
		if (!healthForm.animalId || !healthForm.description.trim()) return;
		const appliedIso = new Date(healthForm.date || Date.now()).toISOString();
		const wDays = Math.max(0, Math.round(Number(healthForm.withdrawalDays) || 0));
		garden.addHealthLog({
			animalId: healthForm.animalId,
			type: healthForm.type,
			severity: healthForm.severity,
			description:
				wDays > 0
					? `${healthForm.description} [Withdrawal: ${wDays}d]`
					: healthForm.description,
			cost: healthForm.cost || undefined,
			vetName: healthForm.vetName || undefined,
			date: appliedIso
		});
		if (wDays > 0) {
			const untilIso = new Date(Date.parse(appliedIso) + wDays * 86_400_000).toISOString();
			plf.withdrawals = {
				...plf.withdrawals,
				[healthForm.animalId]: {
					withdrawalUntil: untilIso,
					withdrawalDays: wDays,
					treatment: healthForm.description.trim(),
					appliedAt: appliedIso
				}
			};
			persistPlf();
			ui.warn(
				`Withdrawal lock active (${wDays} days)`,
				`Sale / harvest blocked until ${fmtDate(untilIso, lang)}`
			);
		} else {
			ui.success(t('crud.created'));
		}
		healthOpen = false;
	}
	let delHealth = $state<string | null>(null);
	let delHealthOpen = $state(false);

	// ---- production log ----
	let prodOpen = $state(false);
	let prodForm = $state({
		animalId: '',
		product: 'eggs' as ProductType,
		quantity: 1,
		unit: 'piece' as Unit,
		date: new Date().toISOString().slice(0, 10),
		notes: ''
	});
	function openProduction(a?: LivestockProfile) {
		prodForm = {
			animalId: a?.id ?? '',
			product: 'eggs',
			quantity: 1,
			unit: 'piece',
			date: new Date().toISOString().slice(0, 10),
			notes: ''
		};
		prodOpen = true;
	}
	function saveProduction() {
		if (!prodForm.animalId) return;
		garden.addProductionLog({
			animalId: prodForm.animalId,
			product: prodForm.product,
			quantity: prodForm.quantity,
			unit: prodForm.unit,
			date: new Date(prodForm.date).toISOString(),
			notes: prodForm.notes || undefined
		});
		prodOpen = false;
		ui.success(t('crud.created'));
	}
	let delProd = $state<string | null>(null);
	let delProdOpen = $state(false);

	// ---- delete animal (blocked when history exists) ----
	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (!delTarget) return;
		const r = garden.removeLivestock(delTarget);
		if (!r.ok) ui.warn(t('livestock.hasHistoryDelete'));
		else ui.success(t('crud.deleted'));
	}

	// ---- lifecycle movements + birth (open modals) ----
	let moveOpen = $state(false);
	let moveType = $state<LivestockMovementType>('sale');
	let moveAnimalId = $state('');
	function openMovement(a: LivestockProfile, type: LivestockMovementType) {
		moveAnimalId = a.id;
		moveType = type;
		moveOpen = true;
	}
	let birthOpen = $state(false);
	let birthParentId = $state('');
	function openBirth(a: LivestockProfile) {
		birthParentId = a.id;
		birthOpen = true;
	}

	function animalName(id: string) {
		return garden.state.livestock.find((a) => a.id === id)?.name ?? '—';
	}

	function rowActions(a: LivestockProfile) {
		const view = [
			{
				label: t('livestock.viewDetail'),
				icon: 'eye',
				onSelect: () => goto(`/livestock/${a.id}`)
			}
		];
		const lifecycle =
			a.status === 'active'
				? [
						{ label: t('livestock.healthLog'), icon: 'stethoscope', onSelect: () => openHealth(a) },
						{ label: t('livestock.productionLog'), icon: 'egg', onSelect: () => openProduction(a) },
						{ label: t('livestock.recordBirth'), icon: 'baby', onSelect: () => openBirth(a) },
						{
							label: t('livestock.recordSale'),
							icon: 'hand-coins',
							onSelect: () => openMovement(a, 'sale')
						},
						{
							label: t('livestock.recordDeath'),
							icon: 'skull',
							onSelect: () => openMovement(a, 'death')
						},
						{
							label: t('livestock.recordTransfer'),
							icon: 'arrow-up-from-line',
							onSelect: () => openMovement(a, 'transfer_out')
						}
					]
				: [];
		const manage = [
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
		];
		return [view, ...(lifecycle.length ? [lifecycle] : []), manage];
	}

	const healthList = $derived(
		[...garden.state.livestockHealth].sort((a, b) => b.date.localeCompare(a.date))
	);
	const prodList = $derived(
		[...garden.state.livestockProduction].sort((a, b) => b.date.localeCompare(a.date))
	);
</script>

<svelte:head><title>{t('livestock.title')} · GardenOS</title></svelte:head>

<div class="list-page-shell">
	<PageHeader
		eyebrow={t('navGroups.operations')}
		title={t('livestock.title')}
		subtitle={t('livestock.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}><Icon name="plus" size={12} />{t('livestock.add')}</button
			>
		{/snippet}
	</PageHeader>

	<!-- Active Veterinary Drug Withdrawal Safety Banner -->
	{#if activeWithdrawals.length > 0}
		<div
			class="glass fade-up mb-6 rounded-3xl border border-[rgba(248,113,113,0.42)] bg-[rgba(248,113,113,0.08)] p-5"
			role="alert"
		>
			<div class="mb-3 flex flex-wrap items-center justify-between gap-3">
				<div class="flex items-center gap-3">
					<div
						class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[rgba(248,113,113,0.2)] text-negative"
					>
						<Icon name="shield-alert" size={20} />
					</div>
					<div>
						<h2 class="display-font text-base font-bold text-negative">
							Active Veterinary Drug Withdrawal Locks ({activeWithdrawals.length})
						</h2>
						<p class="text-muted text-xs">
							Meat, milk, egg harvest and livestock sales are blocked until the withdrawal period clears.
						</p>
					</div>
				</div>
				<span
					class="rounded-full border border-[rgba(248,113,113,0.4)] bg-[rgba(248,113,113,0.18)] px-3 py-1 text-xs font-semibold text-negative"
				>
					Sale / Harvest Blocked
				</span>
			</div>
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
				{#each activeWithdrawals as w (w.animalId)}
					<div
						class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--panel)]/80 p-3.5"
					>
						<div class="min-w-0 flex-1">
							<div class="flex flex-wrap items-center gap-2">
								<span class="truncate text-sm font-semibold">{w.animalName}</span>
								<span
									class="rounded-full border border-[rgba(248,113,113,0.38)] bg-[rgba(248,113,113,0.15)] px-2 py-0.5 text-[10px] font-semibold text-negative"
								>
									Sale / Harvest Blocked · {w.daysRemaining}d left
								</span>
							</div>
							<div class="text-muted mt-0.5 text-xs">
								{w.entry.treatment} · Safe after {fmtDate(w.entry.withdrawalUntil, lang)}
							</div>
						</div>
						<button
							type="button"
							class="text-muted hover:text-[var(--fg)] rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium"
							onclick={() => clearWithdrawal(w.animalId)}
						>
							Clear
						</button>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<div class="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('livestock.totalAnimals')}
			</div>
			<AnimatedMetric value={totalHead} suffix={` ${t('livestock.head')}`} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('livestock.activeAnimals')}
			</div>
			<span class="text-positive"><AnimatedMetric value={activeHead} /></span>
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('livestock.species')}</div>
			<AnimatedMetric value={speciesCount} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.2}>
			<div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('livestock.recentProduction')}
			</div>
			<span class="text-accent"><AnimatedMetric value={prodThisMonth} decimals={1} /></span>
		</GlassCard>
	</div>

	<!-- tabs -->
	<div class="border-app bg-surface mb-5 flex w-fit flex-wrap items-center gap-1 rounded-lg border p-1">
		{#each [{ k: 'animals', l: t('livestock.title'), n: garden.state.livestock.length }, { k: 'health', l: t('livestock.recentHealth'), n: garden.state.livestockHealth.length }, { k: 'production', l: t('livestock.recentProduction'), n: garden.state.livestockProduction.length }, { k: 'feed', l: 'Feed & FCR', n: plf.feedLogs.length }] as tb (tb.k)}
			<button
				class="flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition {tab ===
				tb.k
					? 'bg-surface-2 text-fg'
					: 'text-muted'}"
				onclick={() => (tab = tb.k as typeof tab)}
			>
				{tb.l}
				<span class="bg-surface-2 rounded px-1.5 py-0.5 text-[10px]">{tb.n}</span>
			</button>
		{/each}
	</div>

	<!-- ANIMALS -->
	{#if tab === 'animals'}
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
				<div class="relative">
					<select
						bind:value={speciesFilter}
						class="input-glass w-44 appearance-none rounded-lg py-2 pr-8 pl-3 text-sm capitalize"
					>
						{#each speciesItems as it (it.value)}
							<option value={it.value}>{it.label}</option>
						{/each}
					</select>
					<Icon
						name="chevron-down"
						size={12}
						class="text-muted-2 pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
					/>
				</div>
			</ListToolbar>
		{/if}

		{#if controls.list.length && controls.viewMode === 'grid'}
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each controls.pagedList as a (a.id)}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<GlassCard hover class="p-5" delay={0.3} onclick={() => goto(`/livestock/${a.id}`)}>
						<div class="mb-3 flex items-start justify-between">
							<div class="bg-surface-2 flex h-11 w-11 items-center justify-center rounded-xl">
								<Icon name={speciesIcon[a.species] ?? 'paw-print'} size={16} class="text-accent" />
							</div>
							<div class="flex items-center gap-2" onclick={(e) => e.stopPropagation()}>
								<span
									class="bg-surface-2 rounded-md px-2 py-0.5 text-[11px] capitalize {statusColor[
										a.status
									]}">{t('enums.livestockStatus.' + a.status)}</span
								>
								<RowActions actions={rowActions(a)} />
							</div>
						</div>
						<h3 class="text-lg font-semibold">{a.name}</h3>
						<div class="text-muted mb-3 text-xs">
							{t('enums.species.' + a.species)}{#if a.breed}
								· {a.breed}{/if} · {number(a.count, lang)}
							{t('livestock.head')}
						</div>
						<div class="text-muted flex flex-wrap gap-x-4 gap-y-1 text-xs">
							{#if a.tagId}
								<span class="flex items-center gap-1"><Icon name="tag" size={10} />{a.tagId}</span>
							{/if}
							{#if a.sex}
								<span class="flex items-center gap-1 capitalize"
									><Icon name="venus-mars" size={10} />{t('enums.sex.' + a.sex)}</span
								>
							{/if}
							{#if a.birthDate}
								<span class="flex items-center gap-1"
									><Icon name="cake" size={10} />{fmtDate(a.birthDate, lang)}</span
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
					<div class="relative">
						<select
							bind:value={speciesFilter}
							class="input-glass w-44 appearance-none rounded-lg py-2 pr-8 pl-3 text-sm capitalize"
						>
							{#each speciesItems as it (it.value)}
								<option value={it.value}>{it.label}</option>
							{/each}
						</select>
						<Icon
							name="chevron-down"
							size={12}
							class="text-muted-2 pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
						/>
					</div>
				</ListToolbar>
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
									column="species"
									active={controls.sortKey === 'species'}
									direction={controls.sortDir}
									align="left"
									applySort={controls.applySort}>{t('livestock.species')}</SortableTh
								>
								<SortableTh
									column="status"
									active={controls.sortKey === 'status'}
									direction={controls.sortDir}
									align="left"
									applySort={controls.applySort}>{t('livestock.status')}</SortableTh
								>
								<SortableTh
									column="count"
									active={controls.sortKey === 'count'}
									direction={controls.sortDir}
									align="right"
									applySort={controls.applySort}>{t('livestock.count')}</SortableTh
								>
								<SortableTh
									column="birth"
									active={controls.sortKey === 'birth'}
									direction={controls.sortDir}
									align="left"
									applySort={controls.applySort}>{t('livestock.birthDate')}</SortableTh
								>
								<th class="w-10 px-5 py-3"></th>
							</tr>
						</thead>
						<tbody>
							{#each controls.pagedList as a (a.id)}
								<tr
									class="border-app transaction-row cursor-pointer border-b last:border-0"
									onclick={() => goto(`/livestock/${a.id}`)}
								>
									<td class="px-5 py-4">
										<div class="flex items-center gap-3">
											<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-lg">
												<Icon
													name={speciesIcon[a.species] ?? 'paw-print'}
													size={14}
													class="text-accent"
												/>
											</div>
											<div>
												<div class="font-semibold">{a.name}</div>
												{#if a.breed}<div class="text-muted text-xs">{a.breed}</div>{/if}
											</div>
										</div>
									</td>
									<td class="text-muted px-5 py-4">{t('enums.species.' + a.species)}</td>
									<td class="px-5 py-4">
										<span class="text-[11px] capitalize {statusColor[a.status]}"
											>{t('enums.livestockStatus.' + a.status)}</span
										>
									</td>
									<td class="px-5 py-4 text-right">{number(a.count, lang)}</td>
									<td class="text-muted px-5 py-4 whitespace-nowrap">
										{a.birthDate ? fmtDate(a.birthDate, lang) : '—'}
									</td>
									<td class="px-5 py-4 text-right" onclick={(e) => e.stopPropagation()}>
										<RowActions actions={rowActions(a)} />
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
					icon="egg"
					title={controls.search ? t('crud.noResults') : t('livestock.emptyTitle')}
					description={controls.search ? '' : t('livestock.emptyDesc')}
				>
					{#if !controls.search}
						<button
							class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
							onclick={openCreate}>{t('livestock.add')}</button
						>
					{/if}
				</EmptyState>
			</GlassCard>
		{/if}
	{:else if tab === 'health'}
		<!-- HEALTH -->
		<div class="mb-3 flex justify-end">
			<button
				class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
				disabled={!garden.state.livestock.length}
				onclick={() => openHealth()}
				><Icon name="plus" size={10} />{t('livestock.healthLog')}</button
			>
		</div>
		<GlassCard class="overflow-hidden" delay={0.25}>
			{#if healthList.length}
				<div class="divide-y divide-[var(--border)]">
					{#each healthList as h (h.id)}
						<div class="transaction-row flex items-center gap-3 p-4">
							<div
								class="bg-surface-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
							>
								<Icon name={healthIcon[h.type]} size={14} class={sevTint[h.severity]} />
							</div>
							<div class="min-w-0 flex-1">
								<div class="truncate font-semibold">
									{animalName(h.animalId)} · {t('enums.healthType.' + h.type)}
								</div>
								<div class="text-muted truncate text-xs">
									{h.description} · {relTime(h.date, lang)}{#if h.vetName}
										· {h.vetName}{/if}
								</div>
							</div>
							<span class="text-[11px] {sevTint[h.severity]}"
								>{t('enums.priority.' + h.severity)}</span
							>
							{#if h.cost}
								<span class="text-negative text-sm font-semibold whitespace-nowrap"
									>{currency(h.cost, settings.state.locale.currency, lang)}</span
								>
							{/if}
							<button
								class="text-muted-2 hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
								onclick={() => {
									delHealth = h.id;
									delHealthOpen = true;
								}}><Icon name="trash-2" size={12} /></button
							>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState icon="stethoscope" title={t('livestock.noHealth')} />
			{/if}
		</GlassCard>
	{:else if tab === 'production'}
		<!-- PRODUCTION -->
		<div class="mb-3 flex justify-end">
			<button
				class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
				disabled={!garden.state.livestock.length}
				onclick={() => openProduction()}
				><Icon name="plus" size={10} />{t('livestock.productionLog')}</button
			>
		</div>
		<GlassCard class="overflow-hidden" delay={0.25}>
			{#if prodList.length}
				<div class="divide-y divide-[var(--border)]">
					{#each prodList as p (p.id)}
						<div class="transaction-row flex items-center gap-3 p-4">
							<div
								class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[rgba(74,222,128,0.12)]"
							>
								<Icon name="egg" size={14} class="text-positive" />
							</div>
							<div class="min-w-0 flex-1">
								<div class="truncate font-semibold">
									{animalName(p.animalId)} · {t('enums.product.' + p.product)}
								</div>
								<div class="text-muted truncate text-xs">
									{relTime(p.date, lang)}{#if p.notes}
										· {p.notes}{/if}
								</div>
							</div>
							<div class="text-positive text-sm font-semibold whitespace-nowrap">
								+{number(p.quantity, lang, { maximumFractionDigits: 1 })}
								{t('enums.unit.' + p.unit)}
							</div>
							<button
								class="text-muted-2 hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
								onclick={() => {
									delProd = p.id;
									delProdOpen = true;
								}}><Icon name="trash-2" size={12} /></button
							>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState icon="egg" title={t('livestock.noProduction')} />
			{/if}
		</GlassCard>
	{:else if tab === 'feed'}
		{@const overallEval = evaluateFcr(feedSummary.overallFcr)}
		<div class="space-y-6">
			<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
				<GlassCard class="p-4" delay={0.05}>
					<div class="text-muted mb-1 text-xs tracking-wider uppercase">Total Feed</div>
					<AnimatedMetric value={feedSummary.totalFeedKg} suffix=" kg" decimals={1} />
				</GlassCard>
				<GlassCard class="p-4" delay={0.1}>
					<div class="text-muted mb-1 text-xs tracking-wider uppercase">Weight Gain Logged</div>
					<AnimatedMetric value={feedSummary.totalGainKg} suffix=" kg" decimals={1} />
				</GlassCard>
				<GlassCard class="p-4" delay={0.15}>
					<div class="text-muted mb-1 text-xs tracking-wider uppercase">Overall FCR</div>
					<div class="flex items-center gap-2">
						<span class="display-font text-2xl font-bold">
							{feedSummary.overallFcr !== null ? feedSummary.overallFcr.toFixed(2) : '—'}
						</span>
						<span class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {overallEval.badge}">
							{overallEval.label}
						</span>
					</div>
				</GlassCard>
				<GlassCard class="p-4" delay={0.2}>
					<div class="text-muted mb-1 text-xs tracking-wider uppercase">Total Feed Cost</div>
					<div class="display-font text-xl font-bold">
						{currency(feedSummary.totalCost, settings.state.locale.currency || 'USD', lang)}
					</div>
				</GlassCard>
			</div>

			{#if feedSummary.perAnimal.length > 0}
				<GlassCard class="p-6" delay={0.22}>
					<h2 class="mb-3 text-base font-semibold">FCR Efficiency by Animal / Herd</h2>
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{#each feedSummary.perAnimal as item (item.animalId)}
							{@const ev = evaluateFcr(item.fcr)}
							<div class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5">
								<div class="flex items-center justify-between gap-2">
									<span class="truncate text-sm font-semibold">{item.name}</span>
									<span class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {ev.badge}">
										{ev.label}
									</span>
								</div>
								<div class="mt-2 flex items-baseline justify-between text-xs">
									<span class="text-muted">
										{item.feedKg.toFixed(1)} kg feed / {item.gainKg.toFixed(1)} kg gain
									</span>
									<span class="display-font text-base font-bold">
										{item.fcr !== null ? `${item.fcr.toFixed(2)} FCR` : '—'}
									</span>
								</div>
							</div>
						{/each}
					</div>
				</GlassCard>
			{/if}

			<GlassCard class="p-6" delay={0.25}>
				<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 class="text-base font-semibold">Feed Ration &amp; Weight Gain Logs</h2>
						<p class="text-muted text-xs">
							Track feed consumption (kg), weight gain (kg), cost, and live Feed Conversion Ratio
						</p>
					</div>
					<button
						type="button"
						class="btn-accent flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold"
						onclick={() => openFeedModal()}
					>
						<Icon name="plus" size={13} />Log Feed Ration
					</button>
				</div>

				{#if plf.feedLogs.length > 0}
					<div class="space-y-2">
						{#each plf.feedLogs as fl (fl.id)}
							{@const rowFcr = fl.avgWeightKg && fl.avgWeightKg > 0 ? fl.quantityKg / fl.avgWeightKg : null}
							{@const rowEval = evaluateFcr(rowFcr)}
							<div
								class="transaction-row flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
							>
								<div class="min-w-0 flex-1">
									<div class="flex flex-wrap items-center gap-2">
										<span class="font-semibold">{animalName(fl.animalId)}</span>
										<span class="text-muted text-xs">· {fl.feedName}</span>
										<span class="bg-surface-2 rounded-md px-2 py-0.5 text-xs font-medium">
											{fl.quantityKg} kg feed
										</span>
										{#if fl.avgWeightKg}
											<span class="bg-surface-2 rounded-md px-2 py-0.5 text-xs font-medium text-positive">
												+{fl.avgWeightKg} kg gain
											</span>
										{/if}
										{#if rowFcr !== null}
											<span class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {rowEval.badge}">
												FCR {rowFcr.toFixed(2)} ({rowEval.label})
											</span>
										{/if}
									</div>
									<div class="text-muted mt-0.5 text-xs">
										{fmtDate(fl.date, lang)}
										{#if fl.notes}· {fl.notes}{/if}
									</div>
								</div>
								<div class="flex items-center gap-2">
									{#if fl.cost}
										<span class="text-sm font-semibold">
											{currency(fl.cost, fl.currency ?? settings.state.locale.currency ?? 'USD', lang)}
										</span>
									{/if}
									<button
										type="button"
										class="text-muted-2 hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
										aria-label="Delete feed log"
										onclick={() => removeFeedLog(fl.id)}
									>
										<Icon name="trash-2" size={12} />
									</button>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<EmptyState
						icon="wheat"
						title="No feed rations logged yet"
						description="Log feed kg and weight gain kg to compute live Feed Conversion Ratio (FCR) and feed costs."
					>
						<button
							type="button"
							class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
							onclick={() => openFeedModal()}
						>
							Log First Feed Ration
						</button>
					</EmptyState>
				{/if}
			</GlassCard>
		</div>
	{/if}

	<!-- animal modal -->
	{#if controls.list.length}
		<Pagination {controls} />
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('livestock.add')}>
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.name')}</span>
					<input bind:value={form.name} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.species')}</span>
					<select
						bind:value={form.species}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['chicken', 'duck', 'cow', 'pig', 'goat', 'sheep', 'fish', 'other'] as s (s)}
							<option value={s}>{t('enums.species.' + s)}</option>
						{/each}
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.breed')}</span>
					<input bind:value={form.breed} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.tag')}</span>
					<input bind:value={form.tagId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
			</div>
			<div class="grid grid-cols-3 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.sex')}</span>
					<select
						bind:value={form.sex}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['male', 'female', 'mixed'] as s (s)}
							<option value={s}>{t('enums.sex.' + s)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.count')}</span>
					<input
						bind:value={form.count}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.status')}</span>
					<select
						bind:value={form.status}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['active', 'sold', 'deceased'] as s (s)}
							<option value={s}>{t('enums.livestockStatus.' + s)}</option>
						{/each}
					</select>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.birthDate')}</span>
				<input
					bind:value={form.birthDate}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.notes')}</span>
				<textarea
					bind:value={form.notes}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea>
			</label>

			<!-- acquisition / purchase details (new records only) -->
			{#if !editingId}
				<div class="border-app space-y-4 border-t pt-2">
					<div class="text-muted flex items-center gap-1.5 text-xs tracking-wider uppercase">
						<Icon name="shopping-cart" size={10} />{t('livestock.acquire')}
					</div>
					<div class="grid grid-cols-2 gap-4">
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase"
								>{t('livestock.supplier')}</span
							>
							<input
								bind:value={acq.supplier}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
							<input
								bind:value={acq.date}
								type="date"
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
					</div>
					<div class="grid grid-cols-3 gap-4">
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase"
								>{t('livestock.unitPrice')}</span
							>
							<input
								bind:value={acq.unitPrice}
								type="number"
								step="0.5"
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase"
								>{t('livestock.totalAmount')}</span
							>
							<input
								bind:value={acq.totalAmount}
								type="number"
								step="0.5"
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">{t('sec.currency')}</span>
							<input
								bind:value={acq.currency}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
					</div>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('livestock.reference')}</span
						>
						<input
							bind:value={acq.reference}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
				</div>
			{/if}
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

	<!-- health modal -->
	<Modal bind:open={healthOpen} title={t('livestock.healthTitle')}>
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.animal')}</span>
				<select
					bind:value={healthForm.animalId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				>
					{#each garden.state.livestock as a (a.id)}
						<option value={a.id}>{a.name} ({t('enums.species.' + a.species)})</option>
					{/each}
				</select>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.type')}</span>
					<select
						bind:value={healthForm.type}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#each ['vaccination', 'treatment', 'checkup', 'illness'] as x (x)}
							<option value={x}>{t('enums.healthType.' + x)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.severity')}</span>
					<select
						bind:value={healthForm.severity}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['low', 'medium', 'high'] as s (s)}
							<option value={s}>{t('enums.priority.' + s)}</option>
						{/each}
					</select>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.description')}</span
				>
				<textarea
					bind:value={healthForm.description}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.cost')}</span>
					<input
						bind:value={healthForm.cost}
						type="number"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.vet')}</span>
					<input
						bind:value={healthForm.vetName}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
					<input
						bind:value={healthForm.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Withdrawal Days (Optional)</span>
					<input
						bind:value={healthForm.withdrawalDays}
						type="number"
						min="0"
						step="1"
						placeholder="0"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			{#if previewWithdrawalUntil}
				<div
					class="rounded-xl border border-[rgba(248,113,113,0.35)] bg-[rgba(248,113,113,0.08)] p-3 text-xs text-negative"
				>
					<strong>Withdrawal Guard:</strong> Sale &amp; harvest will be flagged as blocked until
					<strong>{fmtDate(previewWithdrawalUntil, lang)}</strong>.
				</div>
			{/if}
		</div>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (healthOpen = false)}
					>{t('common.cancel')}</button
				>
				<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveHealth}
					>{t('common.save')}</button
				>
			</div>
		{/snippet}
	</Modal>

	<!-- production modal -->
	<Modal bind:open={prodOpen} title={t('livestock.productionTitle')}>
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.animal')}</span>
				<select
					bind:value={prodForm.animalId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				>
					{#each garden.state.livestock as a (a.id)}
						<option value={a.id}>{a.name} ({t('enums.species.' + a.species)})</option>
					{/each}
				</select>
			</label>
			<div class="grid grid-cols-3 gap-4">
				<label class="col-span-2 block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.product')}</span>
					<select
						bind:value={prodForm.product}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#each ['eggs', 'milk', 'wool', 'meat', 'offspring', 'other'] as p (p)}
							<option value={p}>{t('enums.product.' + p)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span>
					<select bind:value={prodForm.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						{#each ['piece', 'kg', 'g', 'liter', 'bunch'] as u (u)}
							<option value={u}>{t('enums.unit.' + u)}</option>
						{/each}
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.quantity')}</span>
					<input
						bind:value={prodForm.quantity}
						type="number"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
					<input
						bind:value={prodForm.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.notes')}</span>
				<input bind:value={prodForm.notes} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
			</label>
		</div>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (prodOpen = false)}
					>{t('common.cancel')}</button
				>
				<button
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveProduction}>{t('common.save')}</button
				>
			</div>
		{/snippet}
	</Modal>

	<!-- feed ration modal -->
	<Modal bind:open={feedOpen} title="Log Feed Ration &amp; Weight Gain">
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.animal')}</span>
				<select
					bind:value={feedForm.animalId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				>
					{#each garden.state.livestock as a (a.id)}
						<option value={a.id}>{a.name} ({t('enums.species.' + a.species)})</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Feed / Ration Name</span>
				<input
					bind:value={feedForm.feedName}
					placeholder="e.g. Grower Pellets 18% Protein, Layer Mash"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Feed Quantity (kg)</span>
					<input
						bind:value={feedForm.quantityKg}
						type="number"
						min="0.1"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Weight Gain (kg, Optional)</span>
					<input
						bind:value={feedForm.weightGainKg}
						type="number"
						min="0"
						step="0.1"
						placeholder="For FCR calc"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">
						Feed Cost ({settings.state.locale.currency || 'USD'})
					</span>
					<input
						bind:value={feedForm.cost}
						type="number"
						min="0"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
					<input
						bind:value={feedForm.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.notes')}</span>
				<input bind:value={feedForm.notes} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
			</label>
		</div>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (feedOpen = false)}>
					{t('common.cancel')}
				</button>
				<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveFeedLog}>
					{t('common.save')}
				</button>
			</div>
		{/snippet}
	</Modal>

	<ConfirmModal bind:open={delOpen} onConfirm={doDelete} />
	<ConfirmModal
		bind:open={delHealthOpen}
		onConfirm={() => {
			if (delHealth) garden.removeHealthLog(delHealth);
		}}
	/>
	<ConfirmModal
		bind:open={delProdOpen}
		onConfirm={() => {
			if (delProd) garden.removeProductionLog(delProd);
		}}
	/>

	<LivestockMovementModal bind:open={moveOpen} animalId={moveAnimalId} type={moveType} />
	<LivestockBirthModal bind:open={birthOpen} parentId={birthParentId} />
</div>
