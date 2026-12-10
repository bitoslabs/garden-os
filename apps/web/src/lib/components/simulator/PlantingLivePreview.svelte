<script lang="ts">
	import PlantStageCanvas from './PlantStageCanvas.svelte';
	import {
		SIM_PRESETS,
		detectPlantArchetype,
		generateWeather,
		simulateInteractive,
		type DayIntervention
	} from '$lib/core/simulator';
	import type { AreaUnit } from '$lib/core/generated/AreaUnit';
	import type { CropVariety, Planting, PlantingActivity, Plot } from '$lib/types/garden';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		planting,
		crop,
		plot,
		activities = []
	}: {
		planting: Planting;
		crop?: CropVariety;
		plot?: Plot;
		activities?: PlantingActivity[];
	} = $props();

	const totalDays = $derived(Math.max(30, crop?.daysToMaturity ?? 60));
	const archetype = $derived(
		detectPlantArchetype(crop?.name ?? '', crop?.species ?? '', crop?.family ?? '')
	);
	const emoji = $derived.by(() => {
		switch (archetype) {
			case 'leafy':
				return '🥬';
			case 'trellis':
				return '🫛';
			case 'vine':
				return '🥒';
			case 'grain':
				return '🌾';
			case 'root':
				return '🥕';
			case 'tree':
				return '🌳';
			default:
				return '🍅';
		}
	});

	const todayDay = $derived.by(() => {
		const plantedMs = new Date(planting.plantedAt).getTime();
		if (Number.isNaN(plantedMs)) return 1;
		const diff = Math.floor((Date.now() - plantedMs) / 86_400_000) + 1;
		return Math.max(1, Math.min(totalDays, diff));
	});

	let previewDay = $state(1);

	// Snap previewDay to Today whenever the opened planting changes
	$effect(() => {
		const _id = planting.id;
		previewDay = todayDay;
	});

	// Convert real logged watering/fertilizing activities into simulator day interventions
	const realInterventions = $derived.by<DayIntervention[]>(() => {
		const plantedMs = new Date(planting.plantedAt).getTime();
		if (Number.isNaN(plantedMs)) return [];
		const list: DayIntervention[] = [];
		for (const act of activities) {
			const dayIndex = Math.max(
				1,
				Math.min(totalDays, Math.floor((new Date(act.date).getTime() - plantedMs) / 86_400_000) + 1)
			);
			if (act.type === 'watering') {
				list.push({ dayIndex, type: 'water', label: 'Watered', waterMm: 15 });
			} else if (act.type === 'fertilizing') {
				list.push({ dayIndex, type: 'fertilizer', label: 'Fertilized', fertilityBoost: 0.16 });
			}
		}
		return list;
	});

	const basePreset = $derived(
		SIM_PRESETS.find((p) => p.archetype === archetype) ?? SIM_PRESETS[0]
	);

	const simResult = $derived.by(() => {
		const req = {
			scenarioName: crop?.name ?? planting.cropId,
			area: plot?.area ?? 10,
			areaUnit: (plot?.areaUnit as AreaUnit) ?? 'm²',
			sunExposure: plot?.sunExposure ?? 'full',
			soil: {
				fieldCapacityMm: 120,
				initialMoistureMm: 88,
				fertilityIndex: 0.78,
				previousFamily: null
			},
			crop: {
				...basePreset,
				name: crop?.name ?? basePreset.name,
				family: crop?.family || basePreset.family,
				targetGdd: Math.max(450, totalDays * 13.5)
			},
			companionFamiliesPresent: [],
			laborCostPerHour: 4.0,
			currency: 'USD',
			weather: generateWeather(totalDays, 3.2, 5, false),
			interventions: []
		};
		return simulateInteractive(req, realInterventions);
	});

	const activeTick = $derived(
		simResult.timeline[Math.min(Math.max(1, previewDay), simResult.timeline.length) - 1] ??
			simResult.timeline[0]
	);

	const coachTip = $derived.by(() => {
		if (!activeTick) return '';
		if (activeTick.soilMoistureMm < 45) {
			return '💧 Soil moisture is getting low — schedule watering soon to prevent stress.';
		}
		if (activeTick.stage === 'seedling') {
			return '🌱 Seedling stage — keep soil evenly moist and apply light organic nitrogen around Day 14.';
		}
		if (activeTick.stage === 'flowering') {
			return '🌸 Flowering stage — apply potassium-rich fertilizer to maximize fruit/pod set.';
		}
		if (activeTick.stage === 'ready') {
			return '🧺 Ready to harvest! Peak flavor and yield window reached.';
		}
		return `🌿 Growing steadily (${activeTick.stage}) — projected cycle yield ~${simResult.estimatedYieldKg} kg.`;
	});
</script>

<div class="space-y-3">
	{#if activeTick}
		<PlantStageCanvas
			{archetype}
			{emoji}
			name={crop?.name ?? planting.cropId}
			stage={activeTick.stage}
			progressPct={activeTick.progressPct}
			soilMoistureMm={activeTick.soilMoistureMm}
			fertilityPct={activeTick.fertilityPct}
			stressIndex={activeTick.stressIndex}
			dayIndex={activeTick.dayIndex}
			interventions={activeTick.interventions}
			compact={true}
		/>
	{/if}

	<!-- Day 1 -> Today -> Harvest Scrubber -->
	<div class="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2">
		<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
			<span class="font-medium text-[var(--fg)]">
				{t('simulator.timelapse.label', { day: previewDay, total: totalDays })}
			</span>
			<div class="flex items-center gap-2">
				<button
					type="button"
					class="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)]"
					onclick={() => (previewDay = todayDay)}
				>
					{t('simulator.timelapse.today', { day: todayDay })}
				</button>
				<a
					href="/simulator"
					class="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-contrast)] hover:opacity-90"
				>
					Full Simulator →
				</a>
			</div>
		</div>

		<input
			type="range"
			min="1"
			max={totalDays}
			bind:value={previewDay}
			class="w-full accent-[var(--accent)]"
		/>

		<div class="text-[11px] text-[var(--muted)]">{coachTip}</div>
	</div>
</div>
