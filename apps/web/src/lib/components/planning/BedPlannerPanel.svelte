<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { number } from '$lib/utils/format';
	import type { CropVariety, Plot, SpaceType } from '$lib/types/garden';
	import type { CompanionRelation } from '$lib/core/generated/CompanionRelation';
	import type { SuccessionRound } from '$lib/core/generated/SuccessionRound';

	type CompanionStatus = CompanionRelation | 'same_family';

	interface CompanionCheck {
		neighborName: string;
		neighborCropName: string;
		status: CompanionStatus;
		reason: string;
	}

	interface SuccessionRoundView extends SuccessionRound {
		startOffsetDays: number;
		durationDays: number;
	}

	const SPACE_ICON: Record<SpaceType, string> = {
		field: 'wheat',
		plot: 'square-dashed',
		bed: 'grid-2x2',
		greenhouse: 'home',
		container: 'box'
	};

	// Botanical family companion matrix (normalized lowercase family keys)
	const BENEFICIAL_PAIRS: [string, string, string][] = [
		['solanaceae', 'lamiaceae', 'Aromatic herbs repel tomato/chili pests'],
		['solanaceae', 'alliaceae', 'Alliums deter aphids & mites on nightshades'],
		['solanaceae', 'apiaceae', 'Carrots/cilantro attract beneficial hoverflies'],
		['solanaceae', 'asteraceae', 'Marigolds/lettuce suppress nematodes & shade soil'],
		['fabaceae', 'poaceae', 'Legumes fix nitrogen for heavy-feeding grains/corn'],
		['fabaceae', 'cucurbitaceae', 'Three-sisters synergy: nitrogen + living mulch'],
		['fabaceae', 'brassicaceae', 'Legumes replenish nitrogen for brassicas'],
		['brassicaceae', 'alliaceae', 'Alliums confuse cabbage moths & flea beetles'],
		['brassicaceae', 'apiaceae', 'Umbellifers attract parasitic wasps'],
		['brassicaceae', 'asteraceae', 'Complementary canopy & shallow roots'],
		['cucurbitaceae', 'poaceae', 'Trellis support & ground-cover moisture retention'],
		['cucurbitaceae', 'lamiaceae', 'Mint/basil deter squash bugs'],
		['apiaceae', 'alliaceae', 'Classic onion-carrot root-fly mutual defense']
	];

	const ANTAGONISTIC_PAIRS: [string, string, string][] = [
		['solanaceae', 'brassicaceae', 'Heavy feeders compete & stunt growth'],
		['solanaceae', 'cucurbitaceae', 'Shared fungal blight & high moisture clash'],
		['fabaceae', 'alliaceae', 'Alliums inhibit rhizobia nitrogen-fixing bacteria'],
		['cucurbitaceae', 'apiaceae', 'Canopy shading & incompatible watering needs'],
		['brassicaceae', 'cucurbitaceae', 'Heavy nutrient competition & pest overlap']
	];

	function normalizeFamily(family?: string): string {
		return (family ?? '').trim().toLowerCase();
	}

	function evaluateCompanion(
		famA: string,
		famB: string
	): { status: CompanionStatus; reason: string } {
		const a = normalizeFamily(famA);
		const b = normalizeFamily(famB);
		if (!a || !b) return { status: 'neutral', reason: '' };
		if (a === b) {
			return {
				status: 'same_family',
				reason: `Same family (${famA}) — shared pest & soil disease pressure`
			};
		}
		for (const [x, y, reason] of BENEFICIAL_PAIRS) {
			if ((a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))) {
				return { status: 'beneficial', reason };
			}
		}
		for (const [x, y, reason] of ANTAGONISTIC_PAIRS) {
			if ((a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))) {
				return { status: 'antagonistic', reason };
			}
		}
		return { status: 'neutral', reason: 'Compatible neutral pairing' };
	}

	function plotAreaM2(plot: Plot): number {
		return plot.areaUnit === 'ha' ? plot.area * 10_000 : plot.area;
	}

	// Local draft crop assignments per plot (falls back to active planting or plot.activeCropId)
	let draftCrops = $state<Record<string, string>>({});
	let customSpacingCm = $state<Record<string, number>>({});

	function defaultCropIdForPlot(plot: Plot): string {
		const activePlanting = garden.state.plantings.find(
			(p) => p.plotId === plot.id && p.stage !== 'harvested'
		);
		return activePlanting?.cropId ?? plot.activeCropId ?? '';
	}

	function assignedCropId(plot: Plot): string {
		if (plot.id in draftCrops) return draftCrops[plot.id];
		return defaultCropIdForPlot(plot);
	}

	function assignedCrop(plot: Plot): CropVariety | undefined {
		const cid = assignedCropId(plot);
		return cid ? garden.cropById[cid] : undefined;
	}

	function spacingForPlot(plot: Plot): number {
		if (plot.id in customSpacingCm && customSpacingCm[plot.id] > 0) {
			return customSpacingCm[plot.id];
		}
		return assignedCrop(plot)?.spacingCm ?? 30;
	}

	function estimatedPlants(plot: Plot): number {
		const spacing = spacingForPlot(plot);
		if (spacing <= 0) return 0;
		return Math.floor((plotAreaM2(plot) * 10_000) / (spacing * spacing));
	}

	function savePlotAssignment(plot: Plot) {
		const cid = assignedCropId(plot);
		garden.updatePlot(plot.id, { activeCropId: cid || undefined });
		ui.success(`Assigned ${cid ? garden.cropById[cid]?.name ?? 'crop' : 'none'} to ${plot.name}`);
	}

	const plots = $derived(garden.state.plots);
	const maxPlotArea = $derived(Math.max(1, ...plots.map((p) => plotAreaM2(p))));

	function bedSpanClass(plot: Plot): string {
		const ratio = plotAreaM2(plot) / maxPlotArea;
		if (plots.length <= 2) return 'md:col-span-6';
		if (ratio >= 0.75) return 'md:col-span-6';
		if (ratio >= 0.4) return 'md:col-span-4';
		return 'md:col-span-3';
	}

	// Check companion compatibility with adjacent beds in the visual layout
	function neighborChecksFor(index: number): CompanionCheck[] {
		const currentPlot = plots[index];
		const currentCrop = assignedCrop(currentPlot);
		if (!currentCrop) return [];

		const neighborIndices = [index - 1, index + 1].filter((i) => i >= 0 && i < plots.length);
		const checks: CompanionCheck[] = [];

		for (const ni of neighborIndices) {
			const neighborPlot = plots[ni];
			const neighborCrop = assignedCrop(neighborPlot);
			if (!neighborCrop) continue;
			const res = evaluateCompanion(currentCrop.family, neighborCrop.family);
			if (res.status !== 'neutral') {
				checks.push({
					neighborName: neighborPlot.name,
					neighborCropName: neighborCrop.name,
					status: res.status,
					reason: res.reason
				});
			}
		}
		return checks;
	}

	// ---- Succession Planting Generator ----
	let succCropId = $state(garden.state.crops[0]?.id ?? '');
	let succPlotId = $state(garden.state.plots[0]?.id ?? '');
	let succStartDate = $state(new Date().toISOString().slice(0, 10));
	let succIntervalDays = $state(14);
	let succRounds = $state(4);

	const selectedSuccCrop = $derived(
		garden.cropById[succCropId] ?? garden.state.crops[0] ?? undefined
	);

	const effectiveDaysToMaturity = $derived(selectedSuccCrop?.daysToMaturity ?? 60);

	function addDaysIso(isoDate: string, days: number): string {
		const base = new Date(`${isoDate}T08:00:00`);
		if (Number.isNaN(base.getTime())) return isoDate;
		base.setDate(base.getDate() + days);
		return base.toISOString().slice(0, 10);
	}

	function formatShort(isoDate: string): string {
		const d = new Date(`${isoDate}T12:00:00`);
		if (Number.isNaN(d.getTime())) return isoDate;
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	}

	const successionRounds = $derived.by<SuccessionRoundView[]>(() => {
		const rounds = Math.max(2, Math.min(10, Math.round(Number(succRounds) || 2)));
		const interval = Math.max(1, Math.round(Number(succIntervalDays) || 14));
		const dtm = Math.max(7, effectiveDaysToMaturity);
		const start = succStartDate || new Date().toISOString().slice(0, 10);

		const list: SuccessionRoundView[] = [];
		for (let i = 0; i < rounds; i++) {
			const offset = i * interval;
			list.push({
				round: i + 1,
				seedDate: addDaysIso(start, offset),
				expectedHarvestDate: addDaysIso(start, offset + dtm),
				startOffsetDays: offset,
				durationDays: dtm
			});
		}
		return list;
	});

	const totalTimelineSpanDays = $derived.by(() => {
		const last = successionRounds[successionRounds.length - 1];
		if (!last) return 60;
		return Math.max(1, last.startOffsetDays + last.durationDays);
	});

	function scheduleSuccessionTasks() {
		const cropName = selectedSuccCrop?.name ?? 'Crop';
		const plot = succPlotId ? garden.plotById[succPlotId] : undefined;
		for (const r of successionRounds) {
			garden.addTask({
				title: `Seed ${cropName} — Succession Round ${r.round}/${successionRounds.length}`,
				description: `Staggered succession round (${succIntervalDays}d interval). Expected harvest: ${formatShort(r.expectedHarvestDate)}${plot ? ` in ${plot.name}` : ''}.`,
				status: 'todo',
				priority: r.round === 1 ? 'high' : 'medium',
				dueAt: new Date(`${r.seedDate}T08:00:00`).toISOString(),
				plotId: succPlotId || undefined,
				category: 'planting'
			});
		}
		ui.success(
			`Scheduled ${successionRounds.length} succession tasks`,
			`${cropName} every ${succIntervalDays} days starting ${formatShort(succStartDate)}`
		);
	}
</script>

<div class="space-y-6">
	<!-- SECTION 1: Visual 2D Bed Grid & Companion Matrix -->
	<GlassCard class="p-6" delay={0.1}>
		<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="mb-0.5 text-base font-semibold">Visual 2D Bed Designer &amp; Companion Matrix</h2>
				<p class="text-muted text-xs">
					Proportional bed map with plant spacing calculator (`area / spacing²`) and live adjacent companion/antagonistic checks
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-2 text-[11px]">
				<span
					class="inline-flex items-center gap-1 rounded-full bg-[rgba(74,222,128,0.14)] px-2.5 py-1 font-semibold text-positive"
				>
					<Icon name="check-circle-2" size={12} /> Beneficial
				</span>
				<span
					class="inline-flex items-center gap-1 rounded-full bg-[rgba(251,191,36,0.14)] px-2.5 py-1 font-semibold text-warning"
				>
					<Icon name="alert-triangle" size={12} /> Same Family
				</span>
				<span
					class="inline-flex items-center gap-1 rounded-full bg-[rgba(248,113,113,0.16)] px-2.5 py-1 font-semibold text-negative"
				>
					<Icon name="x-circle" size={12} /> Antagonistic
				</span>
			</div>
		</div>

		{#if plots.length > 0}
			<div class="grid grid-cols-1 gap-4 md:grid-cols-12">
				{#each plots as plot, idx (plot.id)}
					{@const crop = assignedCrop(plot)}
					{@const area = plotAreaM2(plot)}
					{@const spacing = spacingForPlot(plot)}
					{@const plants = estimatedPlants(plot)}
					{@const checks = neighborChecksFor(idx)}
					{@const hasAntagonistic = checks.some((c) => c.status === 'antagonistic')}
					{@const hasBeneficial = checks.some((c) => c.status === 'beneficial')}
					{@const isDirty = plot.id in draftCrops && draftCrops[plot.id] !== (plot.activeCropId ?? '')}
					<div
						class="flex flex-col justify-between rounded-2xl border p-4 transition {bedSpanClass(
							plot
						)} {hasAntagonistic
							? 'border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.05)]'
							: hasBeneficial
								? 'border-[rgba(74,222,128,0.38)] bg-[rgba(74,222,128,0.04)]'
								: 'border-[var(--border)] bg-[var(--surface-2)]/50'}"
					>
						<div>
							<div class="mb-3 flex items-start justify-between gap-2">
								<div class="flex min-w-0 items-center gap-2.5">
									<div
										class="icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
									>
										<Icon name={SPACE_ICON[plot.type]} size={15} class="text-accent" />
									</div>
									<div class="min-w-0">
										<div class="truncate text-sm font-bold">{plot.name}</div>
										<div class="text-muted text-[11px]">
											{number(area)} m² · {plot.type}{plot.zone ? ` · ${plot.zone}` : ''}
										</div>
									</div>
								</div>
								{#if crop}
									<span
										class="bg-surface-2 shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-accent"
									>
										{crop.family}
									</span>
								{/if}
							</div>

							<!-- Crop selector for this bed -->
							<div class="mb-3 flex items-center gap-2">
								<select
									value={assignedCropId(plot)}
									onchange={(e) => {
										draftCrops[plot.id] = (e.currentTarget as HTMLSelectElement).value;
									}}
									class="input-glass w-full rounded-lg px-2.5 py-1.5 text-xs"
									aria-label="Assign crop to {plot.name}"
								>
									<option value="">Unassigned / Fallow</option>
									{#each garden.state.crops as c (c.id)}
										<option value={c.id}>{c.name} ({c.family})</option>
									{/each}
								</select>
								{#if isDirty}
									<button
										type="button"
										class="btn-accent shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
										onclick={() => savePlotAssignment(plot)}
									>
										Save
									</button>
								{/if}
							</div>

							<!-- Spacing Calculator -->
							<div class="bg-surface-2/80 mb-3 grid grid-cols-2 gap-2 rounded-xl p-2.5 text-xs">
								<label class="block">
									<span class="text-muted text-[10px] uppercase">Spacing (cm)</span>
									<input
										type="number"
										min="5"
										max="500"
										step="5"
										value={spacing}
										oninput={(e) => {
											customSpacingCm[plot.id] = Math.max(
												5,
												Number((e.currentTarget as HTMLInputElement).value) || 30
											);
										}}
										class="input-glass mt-0.5 w-full rounded-md px-2 py-1 text-xs font-semibold"
									/>
								</label>
								<div class="flex flex-col justify-center">
									<span class="text-muted text-[10px] uppercase">Est. Capacity</span>
									<span class="display-font text-base font-bold text-positive">
										{number(plants)} <span class="text-muted text-[10px] font-normal">plants</span>
									</span>
								</div>
							</div>
						</div>

						<!-- Adjacent Companion Checks -->
						<div class="space-y-1.5">
							{#if checks.length > 0}
								{#each checks as chk (`${chk.neighborName}-${chk.status}`)}
									<div
										class="flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] {chk.status ===
										'beneficial'
											? 'bg-[rgba(74,222,128,0.12)] text-positive'
											: chk.status === 'antagonistic'
												? 'bg-[rgba(248,113,113,0.14)] text-negative'
												: 'bg-[rgba(251,191,36,0.12)] text-warning'}"
										title={chk.reason}
									>
										<Icon
											name={chk.status === 'beneficial'
												? 'check-circle-2'
												: chk.status === 'antagonistic'
													? 'x-circle'
													: 'alert-triangle'}
											size={13}
											class="mt-0.5 shrink-0"
										/>
										<span class="leading-tight">
											<strong class="capitalize">{chk.status.replace('_', ' ')}</strong> with
											{chk.neighborName} ({chk.neighborCropName})
										</span>
									</div>
								{/each}
							{:else if crop}
								<div class="text-muted text-[11px]">
									Neutral adjacency — safe beside neighboring beds
								</div>
							{:else}
								<div class="text-muted text-[11px]">Assign a crop to calculate spacing &amp; companions</div>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<EmptyState
				icon="grid-2x2"
				title="No plots or beds to map yet"
				description="Add beds or plots in Land management to visualize spacing capacity and companion planting compatibility."
			/>
		{/if}
	</GlassCard>

	<!-- SECTION 2: Succession Planting Generator -->
	<GlassCard class="p-6" delay={0.18}>
		<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="mb-0.5 text-base font-semibold">Succession Planting Generator</h2>
				<p class="text-muted text-xs">
					Generate staggered seeding &amp; harvest waves for continuous market supply and push them directly to Farm Tasks
				</p>
			</div>
			<button
				type="button"
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
				onclick={scheduleSuccessionTasks}
				disabled={garden.state.crops.length === 0}
			>
				<Icon name="calendar-plus" size={15} />
				<span>Add {successionRounds.length} Rounds to Farm Tasks</span>
			</button>
		</div>

		<div class="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Crop Variety</span>
				<select
					bind:value={succCropId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 text-sm"
				>
					{#if garden.state.crops.length === 0}
						<option value="">No crops in catalog</option>
					{:else}
						{#each garden.state.crops as c (c.id)}
							<option value={c.id}>{c.name} ({c.daysToMaturity}d)</option>
						{/each}
					{/if}
				</select>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Target Plot (Optional)</span>
				<select
					bind:value={succPlotId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 text-sm"
				>
					<option value="">Any plot</option>
					{#each plots as p (p.id)}
						<option value={p.id}>{p.name}</option>
					{/each}
				</select>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Start Date</span>
				<input
					type="date"
					bind:value={succStartDate}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 text-sm"
				/>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Interval (Days)</span>
				<div class="mt-1 flex items-center gap-1.5">
					<input
						type="number"
						min="3"
						max="90"
						bind:value={succIntervalDays}
						class="input-glass w-full rounded-lg px-3 py-2.5 text-sm"
					/>
					<div class="flex shrink-0 gap-1">
						{#each [7, 14, 21] as preset (preset)}
							<button
								type="button"
								class="rounded-md px-2 py-1.5 text-[11px] font-semibold transition {succIntervalDays ===
								preset
									? 'bg-[var(--accent-dim)] text-accent'
									: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
								onclick={() => (succIntervalDays = preset)}
							>
								{preset}d
							</button>
						{/each}
					</div>
				</div>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Rounds ({succRounds})</span>
				<div class="mt-2.5 flex items-center gap-3">
					<input
						type="range"
						min="2"
						max="10"
						step="1"
						bind:value={succRounds}
						class="w-full accent-[var(--accent)]"
					/>
					<span class="display-font w-6 text-right text-sm font-bold">{succRounds}</span>
				</div>
			</label>
		</div>

		<!-- Staggered Timeline Preview -->
		<div class="space-y-2.5">
			<div class="text-muted flex items-center justify-between text-[11px] uppercase">
				<span>
					Staggered Timeline — {selectedSuccCrop?.name ?? 'Crop'} ({effectiveDaysToMaturity} days to maturity)
				</span>
				<span>Total season span: {totalTimelineSpanDays} days</span>
			</div>

			{#each successionRounds as r (r.round)}
				{@const leftPct = (r.startOffsetDays / totalTimelineSpanDays) * 100}
				{@const widthPct = Math.max(8, (r.durationDays / totalTimelineSpanDays) * 100)}
				<div
					class="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 sm:flex-row sm:items-center sm:gap-4"
				>
					<div class="w-40 shrink-0">
						<div class="text-xs font-bold">Round {r.round}</div>
						<div class="text-muted text-[11px]">
							Seed {formatShort(r.seedDate)} → Harvest {formatShort(r.expectedHarvestDate)}
						</div>
					</div>
					<div class="bg-surface-2 relative h-6 flex-1 overflow-hidden rounded-full">
						<div
							class="flex h-full items-center justify-between rounded-full bg-gradient-to-r from-[var(--accent)]/80 to-[var(--positive)]/85 px-2.5 text-[10px] font-bold text-[var(--accent-contrast)]"
							style={`margin-left: ${leftPct.toFixed(1)}%; width: ${Math.min(100 - leftPct, widthPct).toFixed(1)}%;`}
						>
							<span class="truncate">{formatShort(r.seedDate)}</span>
							<span class="truncate">{formatShort(r.expectedHarvestDate)}</span>
						</div>
					</div>
				</div>
			{/each}
		</div>
	</GlassCard>
</div>
