<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import {
		agronomy,
		computeSafetyTimestamps,
		formatRemainingMs,
		type PestCategory,
		type PestSighting,
		type Severity,
		type Unit
	} from '$lib/stores/agronomy.svelte';

	type ActiveTab = 'scouting' | 'treatments' | 'calculator';
	let activeTab = $state<ActiveTab>('scouting');
	let categoryFilter = $state<PestCategory | 'all'>('all');

	// Legacy pest treatment activities from the planting care log (preserved)
	const legacyPestLogs = $derived(
		[...garden.state.activities]
			.filter((a) => a.type === 'pest_treatment')
			.sort((a, b) => b.date.localeCompare(a.date))
	);

	const filteredSightings = $derived(
		categoryFilter === 'all'
			? agronomy.state.pestSightings
			: agronomy.state.pestSightings.filter((s) => s.category === categoryFilter)
	);

	const highSeverityCount = $derived(
		agronomy.state.pestSightings.filter((s) => s.severity === 'high').length
	);

	const pesticideInputs = $derived(
		garden.state.inventory.filter(
			(i) => i.category === 'pesticide' || i.category === 'fertilizer'
		)
	);

	const CATEGORY_META: Record<PestCategory, { label: string; icon: string }> = {
		insect: { label: 'Insect', icon: 'bug' },
		fungal: { label: 'Fungal', icon: 'sprout' },
		bacterial: { label: 'Bacterial', icon: 'biohazard' },
		viral: { label: 'Viral', icon: 'activity' },
		weed: { label: 'Weed', icon: 'leaf' },
		other: { label: 'Other', icon: 'alert-circle' }
	};

	const SEVERITY_BADGE: Record<Severity, string> = {
		low: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.28)]',
		medium: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.28)]',
		high: 'bg-[rgba(248,113,113,0.16)] text-negative border-[rgba(248,113,113,0.34)]'
	};

	function plotLabel(plotId: string): string {
		if (!plotId) return 'General Farm';
		return garden.plotById[plotId]?.name ?? plotId;
	}

	function plantingLabel(plantingId: string | null): string | null {
		if (!plantingId) return null;
		const planting = garden.state.plantings.find((p) => p.id === plantingId);
		if (!planting) return null;
		const crop = garden.cropById[planting.cropId]?.name ?? 'Crop';
		const plot = garden.plotById[planting.plotId]?.name;
		return plot ? `${crop} (${plot})` : crop;
	}

	function productLabel(inputId: string | null, productName: string | null): string {
		if (productName?.trim()) return productName;
		if (inputId) {
			const item = garden.state.inventory.find((i) => i.id === inputId);
			if (item) return item.name;
		}
		return 'Crop Treatment';
	}

	function formatDateShort(iso: string): string {
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}

	function formatDateTime(iso: string | null): string {
		if (!iso) return '—';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleString('en-US', {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function toLocalDatetimeInput(date = new Date()): string {
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}

	// ---- Scouting Modal ----
	let scoutingModalOpen = $state(false);
	let scoutingForm = $state({
		plotId: '',
		plantingId: '',
		pestName: '',
		category: 'insect' as PestCategory,
		severity: 'medium' as Severity,
		affectedPct: 15,
		observedAt: new Date().toISOString().slice(0, 10),
		notes: ''
	});

	function openScoutingModal() {
		scoutingForm = {
			plotId: garden.state.plots[0]?.id ?? '',
			plantingId: '',
			pestName: '',
			category: 'insect',
			severity: 'medium',
			affectedPct: 15,
			observedAt: new Date().toISOString().slice(0, 10),
			notes: ''
		};
		scoutingModalOpen = true;
	}

	function onScoutingPlantingChange() {
		if (!scoutingForm.plantingId) return;
		const p = garden.state.plantings.find((x) => x.id === scoutingForm.plantingId);
		if (p) scoutingForm.plotId = p.plotId;
	}

	function saveScouting() {
		if (!scoutingForm.pestName.trim()) {
			ui.warn('Please enter a pest or pathogen name');
			return;
		}
		agronomy.addPestSighting({
			plotId: scoutingForm.plotId || 'general',
			plantingId: scoutingForm.plantingId || null,
			pestName: scoutingForm.pestName.trim(),
			category: scoutingForm.category,
			severity: scoutingForm.severity,
			affectedPct:
				scoutingForm.affectedPct !== null && !Number.isNaN(Number(scoutingForm.affectedPct))
					? Math.max(0, Math.min(100, Number(scoutingForm.affectedPct)))
					: null,
			observedAt: new Date(scoutingForm.observedAt || Date.now()).toISOString(),
			photoRef: null,
			notes: scoutingForm.notes.trim() || null
		});
		ui.success('Pest sighting logged');
		scoutingModalOpen = false;
	}

	// ---- Treatment Modal ----
	let treatmentModalOpen = $state(false);
	let treatmentForm = $state({
		plotId: '',
		plantingId: '',
		sightingId: '',
		inputId: '',
		productName: '',
		dosage: 50,
		unit: 'ml' as Unit,
		appliedAt: toLocalDatetimeInput(),
		phiDays: 7,
		reiHours: 12,
		applicator: '',
		notes: '',
		deductStock: false
	});

	const previewSafety = $derived(
		computeSafetyTimestamps(
			new Date(treatmentForm.appliedAt || Date.now()).toISOString(),
			Math.max(0, Number(treatmentForm.phiDays) || 0),
			Math.max(0, Number(treatmentForm.reiHours) || 0)
		)
	);

	function openTreatmentModal(prefill?: {
		plotId?: string;
		plantingId?: string | null;
		sightingId?: string;
		productName?: string;
		dosage?: number;
		unit?: Unit;
		notes?: string;
	}) {
		treatmentForm = {
			plotId: prefill?.plotId || garden.state.plots[0]?.id || '',
			plantingId: prefill?.plantingId ?? '',
			sightingId: prefill?.sightingId ?? '',
			inputId: '',
			productName: prefill?.productName ?? '',
			dosage: prefill?.dosage ?? 50,
			unit: prefill?.unit ?? 'ml',
			appliedAt: toLocalDatetimeInput(),
			phiDays: 7,
			reiHours: 12,
			applicator: garden.state.farm.owner || '',
			notes: prefill?.notes ?? '',
			deductStock: false
		};
		treatmentModalOpen = true;
	}

	function onTreatmentPlantingChange() {
		if (!treatmentForm.plantingId) return;
		const p = garden.state.plantings.find((x) => x.id === treatmentForm.plantingId);
		if (p) treatmentForm.plotId = p.plotId;
	}

	function onTreatmentInputChange() {
		if (!treatmentForm.inputId) return;
		const item = garden.state.inventory.find((i) => i.id === treatmentForm.inputId);
		if (item) {
			treatmentForm.productName = item.name;
			treatmentForm.unit = item.unit as Unit;
		}
	}

	function saveTreatment() {
		if (!treatmentForm.productName.trim() && !treatmentForm.inputId) {
			ui.warn('Please enter a product name or select an inventory input');
			return;
		}
		const appliedIso = new Date(treatmentForm.appliedAt || Date.now()).toISOString();
		const phiDays = Math.max(0, Math.round(Number(treatmentForm.phiDays) || 0));
		const reiHours = Math.max(0, Math.round(Number(treatmentForm.reiHours) || 0));
		const dosageVal =
			treatmentForm.dosage !== null && Number(treatmentForm.dosage) > 0
				? Number(treatmentForm.dosage)
				: null;

		agronomy.addTreatment({
			plotId: treatmentForm.plotId || 'general',
			plantingId: treatmentForm.plantingId || null,
			sightingId: treatmentForm.sightingId || null,
			inputId: treatmentForm.inputId || null,
			productName: treatmentForm.productName.trim() || null,
			dosage: dosageVal,
			unit: dosageVal ? treatmentForm.unit : null,
			appliedAt: appliedIso,
			phiDays,
			reiHours,
			applicator: treatmentForm.applicator.trim() || null,
			notes: treatmentForm.notes.trim() || null
		});

		if (treatmentForm.deductStock && treatmentForm.inputId && dosageVal) {
			const item = garden.state.inventory.find((i) => i.id === treatmentForm.inputId);
			if (item) {
				let deduct = dosageVal;
				if (treatmentForm.unit === 'ml' && item.unit === 'liter') deduct = dosageVal / 1000;
				if (treatmentForm.unit === 'g' && item.unit === 'kg') deduct = dosageVal / 1000;
				garden.updateInventory(item.id, {
					stock: Math.max(0, Number((item.stock - deduct).toFixed(3)))
				});
			}
		}

		if (phiDays > 0 || reiHours > 0) {
			ui.warn(
				'Treatment logged — PHI/REI safety lock active',
				`${phiDays > 0 ? `PHI ${phiDays}d` : ''}${phiDays > 0 && reiHours > 0 ? ' · ' : ''}${reiHours > 0 ? `REI ${reiHours}h` : ''}`
			);
		} else {
			ui.success('Treatment logged');
		}
		treatmentModalOpen = false;
		activeTab = 'treatments';
	}

	function treatFromSighting(s: PestSighting) {
		openTreatmentModal({
			plotId: s.plotId,
			plantingId: s.plantingId,
			sightingId: s.id,
			notes: `Target: ${s.pestName} (${s.category}, ${s.severity} severity)`
		});
	}

	// ---- Spray Tank-Mix Calculator ----
	let calcArea = $state(1);
	let calcAreaUnit = $state<'m²' | 'rai' | 'ha'>('rai');
	let calcWaterPerHa = $state(400); // Liters of spray solution per hectare (typical boom/knapsack)
	let calcDosePerLiter = $state(2); // mL or g per Liter of water
	let calcDoseUnit = $state<'ml' | 'g'>('ml');
	let calcTankSizeL = $state(16); // Standard 16L knapsack sprayer

	const areaInHa = $derived(
		calcAreaUnit === 'ha'
			? Math.max(0, calcArea)
			: calcAreaUnit === 'rai'
				? Math.max(0, calcArea) * 0.16
				: Math.max(0, calcArea) / 10_000
	);
	const totalWaterL = $derived(Math.max(0, areaInHa * Math.max(0, calcWaterPerHa)));
	const tankFills = $derived(calcTankSizeL > 0 ? totalWaterL / calcTankSizeL : 0);
	const totalProduct = $derived(totalWaterL * Math.max(0, calcDosePerLiter));
	const productPerTank = $derived(Math.max(0, calcTankSizeL) * Math.max(0, calcDosePerLiter));

	function applyMixToTreatment() {
		const useLargeUnit = totalProduct >= 1000;
		const dosage = useLargeUnit
			? Number((totalProduct / 1000).toFixed(2))
			: Math.round(totalProduct);
		const unit: Unit = useLargeUnit
			? calcDoseUnit === 'ml'
				? 'liter'
				: 'kg'
			: calcDoseUnit;

		openTreatmentModal({
			dosage,
			unit,
			notes: `Tank mix: ${totalWaterL.toFixed(1)} L water (${Math.ceil(tankFills)} × ${calcTankSizeL}L tanks @ ${calcDosePerLiter} ${calcDoseUnit}/L) for ${calcArea} ${calcAreaUnit}`
		});
	}
</script>

<svelte:head><title>Pests &amp; Disease · GardenOS</title></svelte:head>

<div class="space-y-6">
	<PageHeader
		eyebrow={t('navGroups.environment')}
		title={t('pests.title')}
		subtitle="Field scouting, chemical/organic treatments, and live PHI & REI safety locks"
	>
		{#snippet actions()}
			<button
				type="button"
				class="bg-surface-2 hover:bg-surface-3 flex items-center gap-2 rounded-lg border border-[var(--border)] px-3.5 py-2 text-sm font-medium transition"
				onclick={openScoutingModal}
			>
				<Icon name="bug" size={15} class="text-warning" />
				<span>Log Scouting</span>
			</button>
			<button
				type="button"
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
				onclick={() => openTreatmentModal()}
			>
				<Icon name="spray-can" size={15} />
				<span>Log Treatment</span>
			</button>
		{/snippet}
	</PageHeader>

	<!-- Active PHI & REI Safety Banner -->
	{#if agronomy.activeSafetyLocks.length > 0}
		<div
			class="glass fade-up rounded-3xl border border-[rgba(248,113,113,0.4)] bg-[rgba(248,113,113,0.08)] p-5"
			role="alert"
		>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div class="flex items-center gap-3">
					<div
						class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[rgba(248,113,113,0.2)] text-negative"
					>
						<Icon name="shield-alert" size={20} />
					</div>
					<div>
						<h2 class="display-font text-base font-bold text-negative">
							Active PHI / REI Chemical Safety Locks ({agronomy.activeSafetyLocks.length})
						</h2>
						<p class="text-muted text-xs">
							Harvesting and/or worker re-entry restricted until countdowns clear.
						</p>
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-2 text-xs font-semibold">
					{#if agronomy.activeReiCount > 0}
						<span
							class="rounded-full border border-[rgba(248,113,113,0.4)] bg-[rgba(248,113,113,0.18)] px-3 py-1 text-negative"
						>
							{agronomy.activeReiCount} REI Worker Lock{agronomy.activeReiCount > 1 ? 's' : ''}
						</span>
					{/if}
					{#if agronomy.activePhiCount > 0}
						<span
							class="rounded-full border border-[rgba(251,191,36,0.4)] bg-[rgba(251,191,36,0.18)] px-3 py-1 text-warning"
						>
							{agronomy.activePhiCount} PHI Harvest Lock{agronomy.activePhiCount > 1 ? 's' : ''}
						</span>
					{/if}
				</div>
			</div>

			<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
				{#each agronomy.activeSafetyLocks as lock (lock.treatment.id)}
					<div
						class="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--panel)]/80 p-3.5"
					>
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0">
								<div class="truncate text-sm font-semibold">
									{plotLabel(lock.treatment.plotId)}
									{#if plantingLabel(lock.treatment.plantingId)}
										<span class="text-muted font-normal">
											· {plantingLabel(lock.treatment.plantingId)}
										</span>
									{/if}
								</div>
								<div class="text-muted truncate text-xs">
									{productLabel(lock.treatment.inputId, lock.treatment.productName)}
									{#if lock.treatment.dosage && lock.treatment.unit}
										· {lock.treatment.dosage} {lock.treatment.unit}
									{/if}
								</div>
							</div>
							<span class="text-muted shrink-0 text-[11px]">
								Applied {formatDateShort(lock.treatment.appliedAt)}
							</span>
						</div>

						<div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
							{#if lock.reiActive}
								<span
									class="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(248,113,113,0.38)] bg-[rgba(248,113,113,0.15)] px-2.5 py-1 font-semibold text-negative"
								>
									<Icon name="user-x" size={13} />
									REI: {formatRemainingMs(lock.reiRemainingMs)} until re-entry
								</span>
							{/if}
							{#if lock.phiActive}
								<span
									class="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(251,191,36,0.38)] bg-[rgba(251,191,36,0.15)] px-2.5 py-1 font-semibold text-warning"
								>
									<Icon name="clock" size={13} />
									PHI: {formatRemainingMs(lock.phiRemainingMs)} until harvest ({formatDateTime(
										lock.treatment.safeHarvestAt
									)})
								</span>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</div>
	{:else}
		<div
			class="glass fade-up flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgba(74,222,128,0.28)] bg-[rgba(74,222,128,0.06)] px-5 py-3.5"
		>
			<div class="flex items-center gap-3">
				<Icon name="shield-check" size={18} class="text-positive" />
				<span class="text-sm font-medium">
					All plots clear — no active PHI (Pre-Harvest) or REI (Restricted-Entry) locks.
				</span>
			</div>
			<span class="text-muted text-xs">Live safety guard active</span>
		</div>
	{/if}

	<!-- KPI Summary Strip -->
	<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="shield-alert" size={14} class="text-negative" />
				<span class="text-muted text-xs tracking-wider uppercase">Active Locks</span>
			</div>
			<AnimatedMetric value={agronomy.activeSafetyLocks.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="bug" size={14} class="text-warning" />
				<span class="text-muted text-xs tracking-wider uppercase">Scouting Logs</span>
			</div>
			<AnimatedMetric value={agronomy.state.pestSightings.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="spray-can" size={14} class="text-info" />
				<span class="text-muted text-xs tracking-wider uppercase">Treatments</span>
			</div>
			<AnimatedMetric value={agronomy.state.treatments.length + legacyPestLogs.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.2}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="alert-triangle" size={14} class="text-negative" />
				<span class="text-muted text-xs tracking-wider uppercase">High Severity</span>
			</div>
			<AnimatedMetric value={highSeverityCount} />
		</GlassCard>
	</div>

	<!-- Tab Navigation -->
	<div class="flex flex-wrap items-center gap-2">
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeTab ===
			'scouting'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeTab = 'scouting')}
		>
			<Icon name="binoculars" size={15} />
			<span>Scouting Log ({agronomy.state.pestSightings.length})</span>
		</button>
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeTab ===
			'treatments'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeTab = 'treatments')}
		>
			<Icon name="spray-can" size={15} />
			<span>Treatments &amp; PHI/REI ({agronomy.state.treatments.length + legacyPestLogs.length})</span>
		</button>
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeTab ===
			'calculator'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeTab = 'calculator')}
		>
			<Icon name="calculator" size={15} />
			<span>Spray Tank-Mix Calculator</span>
		</button>
	</div>

	<!-- TAB 1: Pest & Disease Scouting Log -->
	{#if activeTab === 'scouting'}
		<GlassCard class="p-6" delay={0.1}>
			<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="mb-0.5 text-base font-semibold">Pest &amp; Disease Scouting Log</h2>
					<p class="text-muted text-xs">
						Record field observations by plot, category, severity, and affected canopy %
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-1.5">
					{#each ['all', 'insect', 'fungal', 'bacterial', 'viral', 'weed', 'other'] as cat (cat)}
						<button
							type="button"
							class="rounded-full px-3 py-1 text-xs font-medium capitalize transition {categoryFilter ===
							cat
								? 'bg-[var(--accent-dim)] text-[var(--accent)] ring-1 ring-[var(--accent)]/40'
								: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
							onclick={() => (categoryFilter = cat as PestCategory | 'all')}
						>
							{cat}
						</button>
					{/each}
				</div>
			</div>

			{#if filteredSightings.length > 0}
				<div class="space-y-2">
					{#each filteredSightings as s (s.id)}
						<div
							class="transaction-row flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3.5"
						>
							<div class="flex min-w-0 flex-1 items-start gap-3">
								<div
									class="bg-surface-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
								>
									<Icon name={CATEGORY_META[s.category].icon} size={16} class="text-warning" />
								</div>
								<div class="min-w-0 flex-1">
									<div class="flex flex-wrap items-center gap-2">
										<span class="truncate text-sm font-semibold">{s.pestName}</span>
										<span
											class="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase {SEVERITY_BADGE[
												s.severity
											]}"
										>
											{s.severity}
										</span>
										<span
											class="bg-surface-2 text-muted rounded-full px-2 py-0.5 text-[10px] font-medium capitalize"
										>
											{CATEGORY_META[s.category].label}
										</span>
										{#if s.affectedPct !== null}
											<span class="text-muted text-[11px]">
												{s.affectedPct}% affected
											</span>
										{/if}
									</div>
									<div class="text-muted mt-0.5 text-xs">
										{plotLabel(s.plotId)}
										{#if plantingLabel(s.plantingId)}
											· {plantingLabel(s.plantingId)}
										{/if}
										· {formatDateShort(s.observedAt)}
									</div>
									{#if s.notes}
										<p class="text-muted mt-1 text-xs">{s.notes}</p>
									{/if}
								</div>
							</div>

							<div class="flex items-center gap-2">
								<button
									type="button"
									class="bg-surface-2 hover:bg-surface-3 flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium transition"
									onclick={() => treatFromSighting(s)}
								>
									<Icon name="spray-can" size={13} class="text-info" />
									<span>Treat</span>
								</button>
								<button
									type="button"
									class="text-muted hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
									aria-label="Delete sighting"
									onclick={() => {
										agronomy.removePestSighting(s.id);
										ui.success('Sighting removed');
									}}
								>
									<Icon name="trash-2" size={14} />
								</button>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState
					icon="bug"
					title="No scouting logs yet"
					description="Log pest, fungal, bacterial, viral, or weed sightings to track pressure across your plots."
				>
					<button
						type="button"
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openScoutingModal}
					>
						Log First Sighting
					</button>
				</EmptyState>
			{/if}
		</GlassCard>
	{/if}

	<!-- TAB 2: Chemical & Organic Treatments + Legacy Logs -->
	{#if activeTab === 'treatments'}
		<div class="space-y-6">
			<GlassCard class="p-6" delay={0.1}>
				<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="mb-0.5 text-base font-semibold">Chemical &amp; Organic Treatments</h2>
						<p class="text-muted text-xs">
							Structured treatment log with automatic PHI (Pre-Harvest) &amp; REI (Re-Entry) windows
						</p>
					</div>
					<span class="text-muted text-xs">{agronomy.state.treatments.length} structured records</span>
				</div>

				{#if agronomy.state.treatments.length > 0}
					<div class="space-y-2.5">
						{#each agronomy.state.treatments as trt (trt.id)}
							{@const phiRemaining = trt.safeHarvestAt
								? Date.parse(trt.safeHarvestAt) - agronomy.nowMs
								: 0}
							{@const reiRemaining = trt.safeReentryAt
								? Date.parse(trt.safeReentryAt) - agronomy.nowMs
								: 0}
							<div
								class="transaction-row flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--border)] p-4"
							>
								<div class="flex min-w-0 flex-1 items-start gap-3">
									<div
										class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl {phiRemaining >
											0 || reiRemaining > 0
											? 'bg-[rgba(248,113,113,0.16)] text-negative'
											: 'bg-[rgba(74,222,128,0.14)] text-positive'}"
									>
										<Icon name="spray-can" size={16} />
									</div>
									<div class="min-w-0 flex-1 space-y-1">
										<div class="flex flex-wrap items-center gap-2">
											<span class="text-sm font-semibold">
												{productLabel(trt.inputId, trt.productName)}
											</span>
											{#if trt.dosage && trt.unit}
												<span class="bg-surface-2 rounded-md px-2 py-0.5 text-xs font-medium">
													{trt.dosage} {trt.unit}
												</span>
											{/if}
											{#if reiRemaining > 0}
												<span
													class="rounded-full border border-[rgba(248,113,113,0.38)] bg-[rgba(248,113,113,0.15)] px-2.5 py-0.5 text-[11px] font-semibold text-negative"
												>
													REI Lock · {formatRemainingMs(reiRemaining)}
												</span>
											{:else if trt.reiHours > 0}
												<span
													class="rounded-full bg-[rgba(74,222,128,0.12)] px-2 py-0.5 text-[11px] font-medium text-positive"
												>
													REI Clear ({trt.reiHours}h)
												</span>
											{/if}
											{#if phiRemaining > 0}
												<span
													class="rounded-full border border-[rgba(251,191,36,0.38)] bg-[rgba(251,191,36,0.15)] px-2.5 py-0.5 text-[11px] font-semibold text-warning"
												>
													PHI Lock · {formatRemainingMs(phiRemaining)}
												</span>
											{:else if trt.phiDays > 0}
												<span
													class="rounded-full bg-[rgba(74,222,128,0.12)] px-2 py-0.5 text-[11px] font-medium text-positive"
												>
													PHI Clear ({trt.phiDays}d)
												</span>
											{:else}
												<span class="bg-surface-2 text-muted rounded-full px-2 py-0.5 text-[11px]">
													0-Day PHI
												</span>
											{/if}
										</div>

										<div class="text-muted text-xs">
											{plotLabel(trt.plotId)}
											{#if plantingLabel(trt.plantingId)}
												· {plantingLabel(trt.plantingId)}
											{/if}
											· Applied {formatDateTime(trt.appliedAt)}
											{#if trt.applicator}
												· By {trt.applicator}
											{/if}
										</div>

										{#if trt.safeHarvestAt || trt.safeReentryAt}
											<div class="text-muted flex flex-wrap gap-3 text-[11px]">
												{#if trt.safeReentryAt}
													<span>Safe Re-Entry: {formatDateTime(trt.safeReentryAt)}</span>
												{/if}
												{#if trt.safeHarvestAt}
													<span>Safe Harvest: {formatDateTime(trt.safeHarvestAt)}</span>
												{/if}
											</div>
										{/if}

										{#if trt.notes}
											<p class="text-muted text-xs">{trt.notes}</p>
										{/if}
									</div>
								</div>

								<button
									type="button"
									class="text-muted hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
									aria-label="Delete treatment"
									onclick={() => {
										agronomy.removeTreatment(trt.id);
										ui.success('Treatment removed');
									}}
								>
									<Icon name="trash-2" size={14} />
								</button>
							</div>
						{/each}
					</div>
				{:else}
					<EmptyState
						icon="spray-can"
						title="No structured treatments logged"
						description="Log chemical or organic applications with PHI & REI windows to protect workers and harvest safety."
					>
						<button
							type="button"
							class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
							onclick={() => openTreatmentModal()}
						>
							Log First Treatment
						</button>
					</EmptyState>
				{/if}
			</GlassCard>

			<!-- Legacy pest_treatment planting activities (preserved) -->
			<GlassCard class="p-6" delay={0.15}>
				<div class="mb-4 flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="mb-0.5 text-base font-semibold">Legacy Planting Care Treatments</h2>
						<p class="text-muted text-xs">
							Existing pest treatment activities logged directly on plantings
						</p>
					</div>
					<div class="text-muted flex items-center gap-2 text-xs">
						<span class="h-2 w-2 rounded-full bg-[var(--positive)]"></span>{legacyPestLogs.length}
						records
					</div>
				</div>
				{#if legacyPestLogs.length > 0}
					<div class="space-y-1">
						{#each legacyPestLogs as a (a.id)}
							<div class="transaction-row flex items-center gap-3 rounded-lg p-3">
								<div
									class="flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(248,113,113,0.12)]"
								>
									<Icon name="spray-can" size={14} class="text-negative" />
								</div>
								<div class="min-w-0 flex-1">
									<div class="truncate text-sm font-semibold">
										{garden.cropById[
											garden.state.plantings.find((p) => p.id === a.plantingId)?.cropId ?? ''
										]?.name ?? 'Planting'}
									</div>
									<div class="text-muted truncate text-[11px]">
										{a.note ?? 'Treatment applied'}
									</div>
								</div>
								<span class="text-muted text-[11px]">
									{new Date(a.date).toLocaleDateString('en-US', {
										month: 'short',
										day: 'numeric'
									})}
								</span>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-muted py-4 text-center text-xs">
						No legacy planting care pest treatments found.
					</p>
				{/if}
			</GlassCard>
		</div>
	{/if}

	<!-- TAB 3: Spray Tank-Mix Calculator -->
	{#if activeTab === 'calculator'}
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<GlassCard class="p-6" delay={0.1}>
				<div class="mb-5">
					<h2 class="mb-0.5 text-base font-semibold">Spray Tank-Mix Calculator</h2>
					<p class="text-muted text-xs">
						Compute exact water volume, tank fills, and product dosage before mixing
					</p>
				</div>

				<div class="space-y-4">
					<div class="grid grid-cols-2 gap-4">
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">Target Area</span>
							<input
								type="number"
								min="0"
								step="0.1"
								bind:value={calcArea}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">Area Unit</span>
							<select
								bind:value={calcAreaUnit}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							>
								<option value="m²">m² (Square Meters)</option>
								<option value="rai">Rai (1,600 m²)</option>
								<option value="ha">Hectare (10,000 m²)</option>
							</select>
						</label>
					</div>

					<div class="grid grid-cols-2 gap-4">
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">Spray Volume (L / ha)</span>
							<input
								type="number"
								min="10"
								step="10"
								bind:value={calcWaterPerHa}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">Tank Capacity (L)</span>
							<input
								type="number"
								min="1"
								step="1"
								bind:value={calcTankSizeL}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
					</div>

					<div class="grid grid-cols-2 gap-4">
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">Label Rate / Liter</span>
							<input
								type="number"
								min="0"
								step="0.1"
								bind:value={calcDosePerLiter}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							/>
						</label>
						<label class="block">
							<span class="text-muted text-xs tracking-wider uppercase">Product Unit</span>
							<select
								bind:value={calcDoseUnit}
								class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
							>
								<option value="ml">mL / L (Liquid)</option>
								<option value="g">g / L (Powder / Granule)</option>
							</select>
						</label>
					</div>
				</div>
			</GlassCard>

			<GlassCard class="flex flex-col justify-between p-6" delay={0.15}>
				<div>
					<h2 class="mb-1 text-base font-semibold">Calculated Mix Recipe</h2>
					<p class="text-muted mb-5 text-xs">
						Equivalent area: {(areaInHa * 10_000).toLocaleString()} m² ({areaInHa.toFixed(3)} ha)
					</p>

					<div class="grid grid-cols-2 gap-3">
						<div class="bg-surface-2 rounded-2xl p-4">
							<div class="text-muted text-[11px] uppercase">Total Spray Water</div>
							<div class="display-font mt-1 text-2xl font-bold text-info">
								{totalWaterL.toFixed(1)} <span class="text-sm font-normal">L</span>
							</div>
						</div>
						<div class="bg-surface-2 rounded-2xl p-4">
							<div class="text-muted text-[11px] uppercase">Tank Fills ({calcTankSizeL}L)</div>
							<div class="display-font mt-1 text-2xl font-bold">
								{tankFills.toFixed(1)}
								<span class="text-muted text-xs font-normal">
									({Math.ceil(tankFills)} batch{Math.ceil(tankFills) === 1 ? '' : 'es'})
								</span>
							</div>
						</div>
						<div class="bg-surface-2 rounded-2xl p-4">
							<div class="text-muted text-[11px] uppercase">Total Product Needed</div>
							<div class="display-font mt-1 text-2xl font-bold text-warning">
								{#if totalProduct >= 1000}
									{(totalProduct / 1000).toFixed(2)}
									<span class="text-sm font-normal">{calcDoseUnit === 'ml' ? 'L' : 'kg'}</span>
								{:else}
									{totalProduct.toFixed(1)}
									<span class="text-sm font-normal">{calcDoseUnit}</span>
								{/if}
							</div>
						</div>
						<div class="bg-surface-2 rounded-2xl p-4">
							<div class="text-muted text-[11px] uppercase">Product Per Full Tank</div>
							<div class="display-font mt-1 text-2xl font-bold text-positive">
								{productPerTank.toFixed(1)}
								<span class="text-sm font-normal">{calcDoseUnit}</span>
							</div>
						</div>
					</div>
				</div>

				<div class="border-app mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
					<span class="text-muted text-xs">Always verify product label PHI &amp; REI before spraying.</span>
					<button
						type="button"
						class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={applyMixToTreatment}
					>
						<Icon name="arrow-right" size={15} />
						<span>Use in Treatment Log</span>
					</button>
				</div>
			</GlassCard>
		</div>
	{/if}

	<!-- Modal: Log Pest Sighting -->
	<Modal bind:open={scoutingModalOpen} title="Log Pest or Disease Sighting">
		<div class="space-y-4">
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Plot</span>
					<select
						bind:value={scoutingForm.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#if garden.state.plots.length === 0}
							<option value="general">General Farm</option>
						{:else}
							{#each garden.state.plots as plot (plot.id)}
								<option value={plot.id}>{plot.name}</option>
							{/each}
						{/if}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Planting (Optional)</span>
					<select
						bind:value={scoutingForm.plantingId}
						onchange={onScoutingPlantingChange}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">All / Plot-level</option>
						{#each garden.activePlantings as p (p.id)}
							<option value={p.id}>
								{garden.cropById[p.cropId]?.name ?? 'Crop'} — {plotLabel(p.plotId)}
							</option>
						{/each}
					</select>
				</label>
			</div>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Pest / Pathogen Name</span>
				<input
					bind:value={scoutingForm.pestName}
					placeholder="e.g. Aphids, Powdery Mildew, Armyworm, Leaf Blight"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>

			<div class="grid grid-cols-3 gap-3">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Category</span>
					<select
						bind:value={scoutingForm.category}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="insect">Insect</option>
						<option value="fungal">Fungal</option>
						<option value="bacterial">Bacterial</option>
						<option value="viral">Viral</option>
						<option value="weed">Weed</option>
						<option value="other">Other</option>
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Severity</span>
					<select
						bind:value={scoutingForm.severity}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="low">Low</option>
						<option value="medium">Medium</option>
						<option value="high">High</option>
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Affected %</span>
					<input
						type="number"
						min="0"
						max="100"
						bind:value={scoutingForm.affectedPct}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Observed Date</span>
				<input
					type="date"
					bind:value={scoutingForm.observedAt}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Field Notes</span>
				<textarea
					bind:value={scoutingForm.notes}
					rows="3"
					placeholder="Leaf underside, border rows, weather conditions..."
					class="input-glass mt-1 w-full resize-none rounded-lg px-3 py-2"
				></textarea>
			</label>
		</div>

		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (scoutingModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveScouting}
				>
					Save Sighting
				</button>
			</div>
		{/snippet}
	</Modal>

	<!-- Modal: Log Chemical / Organic Treatment -->
	<Modal bind:open={treatmentModalOpen} title="Log Chemical / Organic Treatment" maxWidth="max-w-xl">
		<div class="space-y-4">
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Plot</span>
					<select
						bind:value={treatmentForm.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#if garden.state.plots.length === 0}
							<option value="general">General Farm</option>
						{:else}
							{#each garden.state.plots as plot (plot.id)}
								<option value={plot.id}>{plot.name}</option>
							{/each}
						{/if}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Planting (Optional)</span>
					<select
						bind:value={treatmentForm.plantingId}
						onchange={onTreatmentPlantingChange}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">All / Plot-level</option>
						{#each garden.activePlantings as p (p.id)}
							<option value={p.id}>
								{garden.cropById[p.cropId]?.name ?? 'Crop'} — {plotLabel(p.plotId)}
							</option>
						{/each}
					</select>
				</label>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Inventory Input (Optional)</span>
					<select
						bind:value={treatmentForm.inputId}
						onchange={onTreatmentInputChange}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">Custom / Not in inventory</option>
						{#each pesticideInputs as item (item.id)}
							<option value={item.id}>{item.name} ({item.stock} {item.unit})</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Product / Active Input</span>
					<input
						bind:value={treatmentForm.productName}
						placeholder="e.g. Neem Oil, Copper Fungicide, Abamectin"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Dosage</span>
					<input
						type="number"
						min="0"
						step="0.1"
						bind:value={treatmentForm.dosage}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Unit</span>
					<select
						bind:value={treatmentForm.unit}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="ml">mL</option>
						<option value="liter">L</option>
						<option value="g">g</option>
						<option value="kg">kg</option>
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">PHI (Days)</span>
					<input
						type="number"
						min="0"
						step="1"
						bind:value={treatmentForm.phiDays}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">REI (Hours)</span>
					<input
						type="number"
						min="0"
						step="1"
						bind:value={treatmentForm.reiHours}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<!-- Auto-computed PHI/REI preview -->
			<div
				class="rounded-xl border border-[rgba(251,191,36,0.3)] bg-[rgba(251,191,36,0.08)] p-3 text-xs"
			>
				<div class="mb-1 flex items-center gap-1.5 font-semibold text-warning">
					<Icon name="shield-alert" size={14} />
					<span>Auto-Computed Safety Windows</span>
				</div>
				<div class="text-muted flex flex-wrap gap-4">
					<span>
						Safe Worker Re-Entry (REI):
						<strong class="text-[var(--fg)]">{formatDateTime(previewSafety.safeReentryAt)}</strong>
					</span>
					<span>
						Safe Harvest (PHI):
						<strong class="text-[var(--fg)]">{formatDateTime(previewSafety.safeHarvestAt)}</strong>
					</span>
				</div>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Applied Date &amp; Time</span>
					<input
						type="datetime-local"
						bind:value={treatmentForm.appliedAt}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Applicator</span>
					<input
						bind:value={treatmentForm.applicator}
						placeholder="Operator name"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			{#if treatmentForm.inputId}
				<label class="flex items-center gap-2 text-xs">
					<input type="checkbox" bind:checked={treatmentForm.deductStock} class="rounded" />
					<span>Deduct dosage from inventory stock</span>
				</label>
			{/if}

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<textarea
					bind:value={treatmentForm.notes}
					rows="2"
					placeholder="Tank mix ratio, wind conditions, target pest..."
					class="input-glass mt-1 w-full resize-none rounded-lg px-3 py-2"
				></textarea>
			</label>
		</div>

		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (treatmentModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveTreatment}
				>
					Record Treatment
				</button>
			</div>
		{/snippet}
	</Modal>
</div>
