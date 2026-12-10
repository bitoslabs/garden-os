<script lang="ts">
	import { onDestroy } from 'svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PlantStageCanvas from '$lib/components/simulator/PlantStageCanvas.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import {
		SIM_PRESETS,
		SCALE_CAPABILITIES,
		detectPlantArchetype,
		generateWeather,
		simulateInteractive,
		runWebMonteCarlo,
		type DayIntervention
	} from '$lib/core/simulator';
	import type { AreaUnit } from '$lib/core/generated/AreaUnit';
	import type { ScaleTier } from '$lib/core/generated/ScaleTier';
	import type { SunExposure } from '$lib/core/generated/SunExposure';

	// ---- Mode: Education Lab vs Live Digital Twin (Orchards / Plantings) ----
	let simMode = $state<'lab' | 'live'>('lab');
	let scaleTier = $state<ScaleTier>('commercial');

	// ---- Lab Controls ----
	let selectedPresetId = $state(SIM_PRESETS[0].cropId);
	let area = $state(1.0);
	let areaUnit = $state<AreaUnit>('rai');
	let sunExposure = $state<SunExposure>('full');
	let irrigationMm = $state(3.5);
	let companionEnabled = $state(true);
	let sameFamilyPrev = $state(false);
	let heatwaveEnabled = $state(false);
	let initialFertility = $state(0.75);

	// ---- Live Digital Twin selection ----
	let liveSourceType = $state<'planting' | 'orchard'>('planting');
	let selectedLiveId = $state('');

	// ---- Interactive Day Scrubber & Auto Time-Lapse ----
	let currentDay = $state(1);
	let playing = $state(false);
	let playSpeedMs = $state(220);
	let interventions = $state<DayIntervention[]>([
		{ dayIndex: 14, type: 'fertilizer', label: 'Base NPK Fertilizer', fertilityBoost: 0.14 },
		{ dayIndex: 35, type: 'fertilizer', label: 'Flowering Boost NPK', fertilityBoost: 0.14 }
	]);

	let timer: ReturnType<typeof setInterval> | null = null;

	const selectedPreset = $derived(
		SIM_PRESETS.find((p) => p.cropId === selectedPresetId) ?? SIM_PRESETS[0]
	);

	const selectedPlanting = $derived(
		garden.state.plantings.find((p) => p.id === selectedLiveId) ?? garden.state.plantings[0]
	);
	const selectedOrchard = $derived(
		garden.state.orchards.find((o) => o.id === selectedLiveId) ?? garden.state.orchards[0]
	);

	const liveElapsedDays = $derived.by(() => {
		if (simMode !== 'live') return 0;
		const dateStr =
			liveSourceType === 'planting' ? selectedPlanting?.plantedAt : selectedOrchard?.plantedAt;
		if (!dateStr) return 15;
		const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86_400_000);
		return Math.max(1, Math.min(totalDays, diff));
	});

	const activeProfile = $derived.by(() => {
		if (simMode === 'live' && liveSourceType === 'orchard' && selectedOrchard) {
			const treePreset = SIM_PRESETS.find((p) => p.kind === 'tree') ?? SIM_PRESETS[5];
			return {
				...treePreset,
				archetype: 'tree' as const,
				name: `${selectedOrchard.name} (${selectedOrchard.species})`,
				cropId: selectedOrchard.id
			};
		}
		if (simMode === 'live' && liveSourceType === 'planting' && selectedPlanting) {
			const crop = garden.state.crops.find((c) => c.id === selectedPlanting.cropId);
			const detected = detectPlantArchetype(
				crop?.name ?? '',
				crop?.species ?? '',
				crop?.family ?? ''
			);
			return {
				...selectedPreset,
				archetype: detected,
				name: crop ? `${crop.name} (Live)` : selectedPreset.name,
				family: crop?.family || selectedPreset.family,
				cycleDays: Math.max(45, crop?.daysToMaturity ?? selectedPreset.cycleDays)
			};
		}
		return selectedPreset;
	});

	const totalDays = $derived(activeProfile.cycleDays);

	const effectiveArea = $derived.by(() => {
		if (simMode === 'live' && liveSourceType === 'planting' && selectedPlanting) {
			const plot = garden.state.plots.find((p) => p.id === selectedPlanting.plotId);
			if (plot) return { value: plot.area, unit: plot.areaUnit as AreaUnit };
		}
		if (simMode === 'live' && liveSourceType === 'orchard' && selectedOrchard?.plotId) {
			const plot = garden.state.plots.find((p) => p.id === selectedOrchard.plotId);
			if (plot) return { value: plot.area, unit: plot.areaUnit as AreaUnit };
		}
		return { value: area, unit: areaUnit };
	});

	const simRequest = $derived({
		scenarioName: `${activeProfile.name} (${simMode === 'live' ? 'Digital Twin' : 'Lab'})`,
		area: effectiveArea.value,
		areaUnit: effectiveArea.unit,
		sunExposure,
		soil: {
			fieldCapacityMm: 120,
			initialMoistureMm: 92,
			fertilityIndex: initialFertility,
			previousFamily: sameFamilyPrev ? activeProfile.family : 'Leguminosae'
		},
		crop: activeProfile,
		companionFamiliesPresent: companionEnabled ? activeProfile.companionFamilies : [],
		laborCostPerHour: 4.0,
		currency: 'USD',
		weather: generateWeather(totalDays, irrigationMm, 5, heatwaveEnabled),
		interventions: []
	});

	const simResult = $derived(simulateInteractive(simRequest, interventions));
	const monteCarlo = $derived(runWebMonteCarlo(simRequest, interventions, 120, 42));
	const capabilities = $derived(SCALE_CAPABILITIES[scaleTier]);

	const activeTick = $derived(
		simResult.timeline[Math.min(Math.max(1, currentDay), simResult.timeline.length) - 1] ??
			simResult.timeline[0]
	);

	// Full-width responsive SVG chart coordinates
	const chartWidth = 640;
	const chartHeight = 180;
	const progressPath = $derived(
		simResult.timeline
			.map((tk, idx) => {
				const x = (idx / Math.max(1, simResult.timeline.length - 1)) * chartWidth;
				const y = chartHeight - (tk.progressPct / 100) * (chartHeight - 20) - 10;
				return `${x.toFixed(1)},${y.toFixed(1)}`;
			})
			.join(' ')
	);
	const moisturePath = $derived(
		simResult.timeline
			.map((tk, idx) => {
				const x = (idx / Math.max(1, simResult.timeline.length - 1)) * chartWidth;
				const y = chartHeight - (tk.soilMoistureMm / 120) * (chartHeight - 20) - 10;
				return `${x.toFixed(1)},${y.toFixed(1)}`;
			})
			.join(' ')
	);
	const cursorX = $derived(
		((Math.min(currentDay, totalDays) - 1) / Math.max(1, totalDays - 1)) * chartWidth
	);

	function stopPlayback() {
		playing = false;
		if (timer) {
			clearInterval(timer);
			timer = null;
		}
	}

	function togglePlayback() {
		if (playing) {
			stopPlayback();
			return;
		}
		if (currentDay >= totalDays) currentDay = 1;
		playing = true;
		timer = setInterval(() => {
			if (currentDay >= totalDays) {
				stopPlayback();
			} else {
				currentDay += 1;
			}
		}, playSpeedMs);
	}

	function stepDays(delta: number) {
		stopPlayback();
		currentDay = Math.max(1, Math.min(totalDays, currentDay + delta));
	}

	function applyIntervention(type: DayIntervention['type']) {
		const item: DayIntervention =
			type === 'water'
				? { dayIndex: currentDay, type: 'water', label: t('simulator.care.water'), waterMm: 15 }
				: type === 'fertilizer'
					? {
							dayIndex: currentDay,
							type: 'fertilizer',
							label: t('simulator.care.fertilizer'),
							fertilityBoost: 0.16
						}
					: {
							dayIndex: currentDay,
							type: 'compost',
							label: t('simulator.care.compost'),
							fertilityBoost: 0.1,
							waterMm: 5
						};
		interventions = [...interventions, item];
		ui.toast({
			title: t('simulator.care.toastApplied', { label: item.label, day: currentDay })
		});
	}

	function resetInterventions() {
		interventions = [];
		currentDay = 1;
		stopPlayback();
	}

	function createCareTaskFromSim() {
		garden.addTask({
			title: `[Simulator] ${activeProfile.name} (${irrigationMm} mm/day)`,
			description: `Projected yield: ${simResult.estimatedYieldKg} kg | Est. profit: $${simResult.estimatedNetProfit}`,
			status: 'todo',
			priority: 'medium',
			category: 'irrigation',
			plotId: selectedPlanting?.plotId ?? selectedOrchard?.plotId
		});
		ui.toast({ title: t('simulator.care.toastScheduled') });
	}

	onDestroy(stopPlayback);
</script>

<div class="space-y-6 pb-10 text-[var(--fg)]">
	<PageHeader title={t('simulator.title')} subtitle={t('simulator.subtitle')}>
		{#snippet actions()}
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="rounded-lg px-3 py-1.5 text-xs font-semibold transition {simMode === 'lab'
						? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
						: 'glass text-[var(--muted)] hover:text-[var(--fg)]'}"
					onclick={() => (simMode = 'lab')}
				>
					🧪 {t('simulator.modeLab')}
				</button>
				<button
					type="button"
					class="rounded-lg px-3 py-1.5 text-xs font-semibold transition {simMode === 'live'
						? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
						: 'glass text-[var(--muted)] hover:text-[var(--fg)]'}"
					onclick={() => {
						simMode = 'live';
						currentDay = liveElapsedDays || 15;
					}}
				>
					🌳 {t('simulator.modeLive')}
				</button>
			</div>
		{/snippet}
	</PageHeader>

	<!-- Top KPI Summary -->
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
		<GlassCard class="p-4">
			<div class="text-xs text-[var(--muted)]">{t('simulator.kpi.area')}</div>
			<div class="mt-1 text-xl font-semibold text-[var(--fg)]">
				<AnimatedMetric value={simResult.areaM2} />
				<span class="text-xs text-[var(--muted)]">m²</span>
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-xs text-[var(--muted)]">{t('simulator.kpi.yield')}</div>
			<div class="mt-1 text-xl font-semibold text-[var(--accent)]">
				<AnimatedMetric value={simResult.estimatedYieldKg} /> <span class="text-xs">kg</span>
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-xs text-[var(--muted)]">{t('simulator.kpi.profit')}</div>
			<div
				class="mt-1 text-xl font-semibold {simResult.estimatedNetProfit >= 0
					? 'text-[var(--positive)]'
					: 'text-[var(--negative)]'}"
			>
				$<AnimatedMetric value={simResult.estimatedNetProfit} />
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-xs text-[var(--muted)]">{t('simulator.kpi.readiness')}</div>
			<div class="mt-1 text-xl font-semibold text-[var(--fg)]">
				{simResult.daysToReady
					? t('simulator.kpi.dayN', { n: simResult.daysToReady })
					: t('simulator.kpi.inProgress')}
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-xs text-[var(--muted)]">{t('simulator.kpi.water')}</div>
			<div class="mt-1 text-xl font-semibold text-[var(--info)]">
				<AnimatedMetric value={simResult.totalWaterNeededMm} /> <span class="text-xs">mm</span>
			</div>
		</GlassCard>
	</div>

	<!-- Main 2-Column Interactive Workspace -->
	<div class="grid gap-5 lg:grid-cols-12">
		<!-- Left Column: Visual Plant/Tree Canvas + Time-Lapse & Care Actions -->
		<div class="space-y-4 lg:col-span-5">
			<GlassCard class="space-y-4 p-4">
				{#if activeTick}
					<PlantStageCanvas
						archetype={activeProfile.archetype}
						emoji={activeProfile.emoji}
						name={activeProfile.name}
						stage={activeTick.stage}
						progressPct={activeTick.progressPct}
						soilMoistureMm={activeTick.soilMoistureMm}
						fertilityPct={activeTick.fertilityPct}
						stressIndex={activeTick.stressIndex}
						dayIndex={activeTick.dayIndex}
						interventions={activeTick.interventions}
					/>
				{/if}

				<!-- Time-Lapse Controls (Manual & Auto) -->
				<div class="space-y-2">
					<div class="flex items-center justify-between text-xs text-[var(--muted)]">
						<span>{t('simulator.timelapse.label', { day: currentDay, total: totalDays })}</span>
						{#if simMode === 'live'}
							<span class="font-medium text-[var(--accent)]">
								{t('simulator.timelapse.today', { day: liveElapsedDays })}
							</span>
						{/if}
					</div>
					<input
						type="range"
						min="1"
						max={totalDays}
						bind:value={currentDay}
						oninput={stopPlayback}
						class="w-full accent-[var(--accent)]"
					/>
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-sm transition hover:opacity-90"
							onclick={togglePlayback}
						>
							<Icon name={playing ? 'pause' : 'play'} size={14} />
							{playing ? t('simulator.timelapse.pause') : t('simulator.timelapse.play')}
						</button>
						<button
							type="button"
							class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--accent)]"
							onclick={() => stepDays(1)}
						>
							{t('simulator.timelapse.plus1d')}
						</button>
						<button
							type="button"
							class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--accent)]"
							onclick={() => stepDays(7)}
						>
							{t('simulator.timelapse.plus7d')}
						</button>
						<select
							bind:value={playSpeedMs}
							onchange={() => {
								if (playing) {
									stopPlayback();
									togglePlayback();
								}
							}}
							class="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-xs text-[var(--fg)]"
						>
							<option value={450}>{t('simulator.timelapse.slow')}</option>
							<option value={220}>{t('simulator.timelapse.normal')}</option>
							<option value={75}>{t('simulator.timelapse.fast')}</option>
						</select>
					</div>
				</div>

				<!-- Hands-on Care Interventions (Watering / Fertilizing) -->
				<div class="space-y-2 border-t border-[var(--border)] pt-3">
					<div class="flex items-center justify-between text-xs">
						<span class="font-semibold text-[var(--fg)]">
							{t('simulator.care.title', { day: currentDay })}
						</span>
						{#if interventions.length > 0}
							<button
								type="button"
								class="text-[11px] text-[var(--muted)] underline-offset-2 hover:text-[var(--fg)] hover:underline"
								onclick={resetInterventions}
							>
								{t('simulator.care.clear', { n: interventions.length })}
							</button>
						{/if}
					</div>
					<div class="grid grid-cols-3 gap-2">
						<button
							type="button"
							class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs font-semibold text-[var(--info)] transition hover:border-[var(--info)]"
							onclick={() => applyIntervention('water')}
						>
							💧 {t('simulator.care.water')}
						</button>
						<button
							type="button"
							class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs font-semibold text-[var(--accent)] transition hover:border-[var(--accent)]"
							onclick={() => applyIntervention('fertilizer')}
						>
							🧪 {t('simulator.care.fertilizer')}
						</button>
						<button
							type="button"
							class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs font-semibold text-[var(--positive)] transition hover:border-[var(--positive)]"
							onclick={() => applyIntervention('compost')}
						>
							🌿 {t('simulator.care.compost')}
						</button>
					</div>
					{#if simMode === 'live'}
						<button
							type="button"
							class="mt-1 w-full rounded-lg border border-[var(--accent)] bg-[var(--accent-dim)] px-3 py-2 text-xs font-semibold text-[var(--accent)] transition hover:opacity-90"
							onclick={createCareTaskFromSim}
						>
							{t('simulator.care.scheduleTask')}
						</button>
					{/if}
				</div>
			</GlassCard>
		</div>

		<!-- Right Column: Parameters + Growth/Moisture Chart + Monte Carlo -->
		<div class="space-y-4 lg:col-span-7">
			<!-- Scenario Config Card -->
			<GlassCard class="space-y-3 p-4">
				{#if simMode === 'lab'}
					<div class="flex flex-wrap items-center justify-between gap-2">
						<div class="text-sm font-semibold text-[var(--fg)]">
							{t('simulator.presets.title')}
						</div>
						<div class="text-xs text-[var(--muted)]">{activeProfile.tagline}</div>
					</div>
					<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
						{#each SIM_PRESETS as preset (preset.cropId)}
							<button
								type="button"
								class="rounded-lg border px-3 py-2 text-left text-xs transition {selectedPresetId ===
								preset.cropId
									? 'border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--fg)] shadow-xs'
									: 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--border-bright)] hover:text-[var(--fg)]'}"
								onclick={() => {
									selectedPresetId = preset.cropId;
									currentDay = Math.min(currentDay, preset.cycleDays);
								}}
							>
								<div class="font-semibold text-[var(--fg)]">{preset.emoji} {preset.name}</div>
								<div class="mt-0.5 text-[11px] text-[var(--muted)]">
									{preset.kind === 'tree'
										? t('simulator.presets.tree')
										: t('simulator.presets.annual')} · {preset.cycleDays}d
								</div>
							</button>
						{/each}
					</div>
				{:else}
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							class="rounded-lg px-3 py-1.5 text-xs font-semibold {liveSourceType === 'planting'
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]'}"
							onclick={() => {
								liveSourceType = 'planting';
								selectedLiveId = garden.state.plantings[0]?.id ?? '';
							}}
						>
							🌱 {t('simulator.live.plantings', { n: garden.state.plantings.length })}
						</button>
						<button
							type="button"
							class="rounded-lg px-3 py-1.5 text-xs font-semibold {liveSourceType === 'orchard'
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]'}"
							onclick={() => {
								liveSourceType = 'orchard';
								selectedLiveId = garden.state.orchards[0]?.id ?? '';
							}}
						>
							🌳 {t('simulator.live.orchards', { n: garden.state.orchards.length })}
						</button>
						{#if liveSourceType === 'planting' && garden.state.plantings.length > 0}
							<select
								bind:value={selectedLiveId}
								class="flex-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs text-[var(--fg)]"
							>
								{#each garden.state.plantings as p (p.id)}
									{@const c = garden.state.crops.find((x) => x.id === p.cropId)}
									<option value={p.id}>
										{c?.name ?? p.cropId} — {p.stage} ({p.quantity} {p.unit})
									</option>
								{/each}
							</select>
						{:else if liveSourceType === 'orchard' && garden.state.orchards.length > 0}
							<select
								bind:value={selectedLiveId}
								class="flex-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs text-[var(--fg)]"
							>
								{#each garden.state.orchards as o (o.id)}
									<option value={o.id}>{o.name} ({o.species})</option>
								{/each}
							</select>
						{:else}
							<span class="text-xs text-[var(--muted)]">{t('simulator.live.empty')}</span>
						{/if}
					</div>
				{/if}

				<!-- Environment & Area Sliders -->
				<div class="grid gap-3 pt-1 sm:grid-cols-3">
					<label class="space-y-1 text-xs">
						<span class="text-[var(--muted)]">{t('simulator.controls.areaUnit')}</span>
						<div class="flex gap-1.5">
							<input
								type="number"
								min="0.1"
								step="0.5"
								bind:value={area}
								class="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
							/>
							<select
								bind:value={areaUnit}
								class="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-xs text-[var(--fg)]"
							>
								<option value="m²">m²</option>
								<option value="rai">Rai</option>
								<option value="ha">ha</option>
								<option value="acre">Acre</option>
							</select>
						</div>
					</label>

					<label class="space-y-1 text-xs">
						<span class="text-[var(--muted)]">
							{t('simulator.controls.irrigation', { mm: irrigationMm.toFixed(1) })}
						</span>
						<input
							type="range"
							min="0"
							max="10"
							step="0.5"
							bind:value={irrigationMm}
							class="w-full accent-[var(--accent)]"
						/>
					</label>

					<label class="space-y-1 text-xs">
						<span class="text-[var(--muted)]">{t('simulator.controls.sun')}</span>
						<select
							bind:value={sunExposure}
							class="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
						>
							<option value="full">{t('simulator.controls.sunFull')}</option>
							<option value="partial">{t('simulator.controls.sunPartial')}</option>
							<option value="shade">{t('simulator.controls.sunShade')}</option>
						</select>
					</label>
				</div>

				<div class="flex flex-wrap gap-4 pt-1 text-xs text-[var(--fg)]">
					<label class="inline-flex items-center gap-1.5">
						<input type="checkbox" bind:checked={companionEnabled} class="accent-[var(--accent)]" />
						<span>{t('simulator.controls.companion')}</span>
					</label>
					<label class="inline-flex items-center gap-1.5">
						<input type="checkbox" bind:checked={sameFamilyPrev} class="accent-[var(--accent)]" />
						<span>{t('simulator.controls.sameFamily')}</span>
					</label>
					<label class="inline-flex items-center gap-1.5">
						<input type="checkbox" bind:checked={heatwaveEnabled} class="accent-[var(--accent)]" />
						<span>🔥 {t('simulator.controls.heatwave')}</span>
					</label>
				</div>
			</GlassCard>

			<!-- Dual-Curve Timeline Chart -->
			<GlassCard class="space-y-2.5 p-4">
				<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
					<span class="font-semibold text-[var(--fg)]">{t('simulator.chart.title')}</span>
					<div class="flex items-center gap-3 text-[11px] font-medium">
						<span class="text-[var(--accent)]">● {t('simulator.chart.growth')}</span>
						<span class="text-[var(--info)]">● {t('simulator.chart.moisture')}</span>
						<span class="text-[var(--warning)]">◆ {t('simulator.chart.careEvent')}</span>
					</div>
				</div>

				<div class="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--panel)] p-2">
					<svg
						viewBox="0 0 {chartWidth} {chartHeight}"
						preserveAspectRatio="none"
						class="block h-44 w-full"
					>
						<!-- Horizontal subtle grid lines -->
						{#each [0.25, 0.5, 0.75] as frac (frac)}
							<line
								x1="0"
								y1={chartHeight * frac}
								x2={chartWidth}
								y2={chartHeight * frac}
								stroke="var(--border)"
								stroke-dasharray="4 4"
							/>
						{/each}

						<polyline
							fill="none"
							stroke="var(--info)"
							stroke-width="2"
							opacity="0.85"
							points={moisturePath}
						/>
						<polyline
							fill="none"
							stroke="var(--accent)"
							stroke-width="2.5"
							points={progressPath}
						/>

						<!-- Pinned intervention markers -->
						{#each interventions as act, idx (`${act.dayIndex}-${idx}`)}
							{@const mx =
								((Math.min(act.dayIndex, totalDays) - 1) / Math.max(1, totalDays - 1)) * chartWidth}
							<line
								x1={mx}
								y1="6"
								x2={mx}
								y2={chartHeight - 6}
								stroke="var(--warning)"
								stroke-dasharray="3 3"
								opacity="0.7"
							/>
							<circle
								cx={mx}
								cy="14"
								r="4"
								fill={act.type === 'water' ? 'var(--info)' : 'var(--accent)'}
							/>
						{/each}

						<!-- Active day cursor -->
						<line
							x1={cursorX}
							y1="0"
							x2={cursorX}
							y2={chartHeight}
							stroke="var(--fg)"
							stroke-width="1.5"
							opacity="0.65"
						/>
					</svg>
				</div>

				{#if simResult.alerts.length > 0}
					<div class="space-y-1 pt-1">
						{#each simResult.alerts as alert (alert)}
							<div
								class="rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 px-3 py-1.5 text-xs font-medium text-[var(--warning)]"
							>
								⚠ {alert}
							</div>
						{/each}
					</div>
				{/if}
			</GlassCard>

			<!-- Monte Carlo Risk Card -->
			<GlassCard class="p-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<div class="text-sm font-semibold text-[var(--fg)]">
							{t('simulator.monteCarlo.title', { n: monteCarlo.iterations })}
						</div>
						<div class="text-xs text-[var(--muted)]">
							{t('simulator.monteCarlo.probProfit')}
							<span class="font-semibold text-[var(--accent)]">
								{(monteCarlo.probabilityOfProfit * 100).toFixed(1)}%
							</span>
						</div>
					</div>
					{#if !capabilities.monteCarloSimulator}
						<span
							class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--muted)]"
						>
							{t('simulator.monteCarlo.previewBadge')}
						</span>
					{/if}
				</div>
				<div class="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
					<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
						<div class="text-[var(--muted)]">{t('simulator.monteCarlo.p10')}</div>
						<div class="mt-0.5 font-mono text-sm font-semibold text-[var(--fg)]">
							${monteCarlo.profitP10.toFixed(0)}
						</div>
						<div class="text-[10px] text-[var(--muted)]">{monteCarlo.yieldP10Kg.toFixed(0)} kg</div>
					</div>
					<div class="rounded-lg border border-[var(--accent)] bg-[var(--accent-dim)] p-2.5">
						<div class="font-medium text-[var(--accent)]">{t('simulator.monteCarlo.p50')}</div>
						<div class="mt-0.5 font-mono text-sm font-bold text-[var(--fg)]">
							${monteCarlo.profitP50.toFixed(0)}
						</div>
						<div class="text-[10px] text-[var(--muted)]">{monteCarlo.yieldP50Kg.toFixed(0)} kg</div>
					</div>
					<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
						<div class="text-[var(--muted)]">{t('simulator.monteCarlo.p90')}</div>
						<div class="mt-0.5 font-mono text-sm font-semibold text-[var(--positive)]">
							${monteCarlo.profitP90.toFixed(0)}
						</div>
						<div class="text-[10px] text-[var(--muted)]">{monteCarlo.yieldP90Kg.toFixed(0)} kg</div>
					</div>
				</div>
			</GlassCard>
		</div>
	</div>

	<!-- Progressive Scale Tier Switcher (Personal -> Smallholder -> Commercial -> Enterprise) -->
	<GlassCard class="space-y-3 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<div class="text-sm font-semibold text-[var(--fg)]">{t('simulator.scale.title')}</div>
				<div class="text-xs text-[var(--muted)]">{t('simulator.scale.subtitle')}</div>
			</div>
			<div class="flex flex-wrap gap-1.5">
				{#each (['personal', 'smallholder', 'commercial', 'enterprise'] as const) as tier (tier)}
					<button
						type="button"
						class="rounded-lg px-3 py-1.5 text-xs font-semibold transition {scaleTier === tier
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
							: 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'}"
						onclick={() => (scaleTier = tier)}
					>
						{t(`simulator.scale.${tier}`)}
					</button>
				{/each}
			</div>
		</div>

		<div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
			{#each [
				[t('simulator.scale.bedPlanner'), capabilities.bedPlanner2d],
				[t('simulator.scale.orchardQr'), capabilities.orchardQrTracking],
				[t('simulator.scale.livestock'), capabilities.livestockModule],
				[t('simulator.scale.marketplace'), capabilities.marketplaceModule],
				[t('simulator.scale.rbac'), capabilities.multiWorkerRbac],
				[t('simulator.scale.depreciation'), capabilities.assetDepreciation],
				[t('simulator.scale.gis'), capabilities.gisGeojsonMaps],
				[t('simulator.scale.iot'), capabilities.iotTelemetry],
				[t('simulator.scale.monteCarlo'), capabilities.monteCarloSimulator],
				[t('simulator.scale.compliance'), capabilities.complianceCertifications]
			] as [label, enabled] (label)}
				<div
					class="flex items-center justify-between rounded-lg border px-2.5 py-2 font-medium {enabled
						? 'border-[var(--accent)]/40 bg-[var(--accent-dim)] text-[var(--fg)]'
						: 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] opacity-60'}"
				>
					<span>{label}</span>
					<span class={enabled ? 'font-bold text-[var(--accent)]' : ''}>
						{enabled ? '✓' : '–'}
					</span>
				</div>
			{/each}
		</div>
	</GlassCard>
</div>
