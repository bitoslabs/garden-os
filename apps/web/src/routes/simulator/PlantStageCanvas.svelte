<script lang="ts">
	import type { GrowthStage } from '$lib/core/generated/GrowthStage';
	import type { DayIntervention } from '$lib/core/simulator';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		kind = 'crop',
		emoji = '🌱',
		name = 'Crop',
		stage = 'seedling',
		progressPct = 35,
		soilMoistureMm = 80,
		fieldCapacityMm = 120,
		fertilityPct = 80,
		stressIndex = 0,
		dayIndex = 1,
		interventions = []
	}: {
		kind?: 'crop' | 'tree';
		emoji?: string;
		name?: string;
		stage: GrowthStage;
		progressPct: number;
		soilMoistureMm: number;
		fieldCapacityMm?: number;
		fertilityPct: number;
		stressIndex: number;
		dayIndex: number;
		interventions?: DayIntervention[];
	} = $props();

	const moistureRatio = $derived(Math.max(0, Math.min(1, soilMoistureMm / fieldCapacityMm)));
	const stemHeight = $derived(18 + (progressPct / 100) * (kind === 'tree' ? 90 : 68));
	const canopyRadius = $derived(10 + (progressPct / 100) * (kind === 'tree' ? 42 : 28));
	const leafColor = $derived(
		stressIndex > 0.45 ? '#eab308' : stressIndex > 0.2 ? '#84cc16' : '#65a30d'
	);
	const soilColor = $derived(
		moistureRatio < 0.3 ? '#8c6239' : moistureRatio < 0.65 ? '#5c4028' : '#3b291a'
	);
	const showFlowers = $derived(stage === 'flowering');
	const showFruit = $derived(stage === 'fruiting' || stage === 'ready' || stage === 'harvested');
	const hasWater = $derived(interventions.some((i) => i.type === 'water'));
	const hasFert = $derived(
		interventions.some((i) => i.type === 'fertilizer' || i.type === 'compost')
	);
</script>

<div class="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
	<div class="mb-2.5 flex items-center justify-between gap-2 text-xs">
		<span class="font-semibold text-[var(--fg)]">{emoji} {name}</span>
		<span
			class="rounded-full border border-[var(--border)] bg-[var(--accent-dim)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)]"
		>
			{t('simulator.kpi.dayN', { n: dayIndex })} · {stage} ({progressPct}%)
		</span>
	</div>

	<div class="overflow-hidden rounded-lg border border-[var(--border)] bg-gradient-to-b from-sky-100/70 via-emerald-50/40 to-transparent dark:from-sky-950/35 dark:via-emerald-950/20">
		<svg
			viewBox="0 0 440 185"
			class="block h-48 w-full"
			preserveAspectRatio="xMidYMax slice"
			aria-label="Plant growth visualization"
		>
			<!-- Sun glow -->
			<defs>
				<radialGradient id="sunGlow" cx="88%" cy="18%" r="32%">
					<stop offset="0%" stop-color="#facc15" stop-opacity="0.4" />
					<stop offset="100%" stop-color="#facc15" stop-opacity="0" />
				</radialGradient>
			</defs>
			<rect x="0" y="0" width="440" height="136" fill="url(#sunGlow)" />
			<circle cx="388" cy="30" r="14" fill="#facc15" opacity="0.9" />

			<!-- Edge-to-edge soil cross-section -->
			<rect
				x="0"
				y="136"
				width="440"
				height="49"
				fill={soilColor}
				class="transition-colors duration-300"
			/>
			<!-- Root-zone moisture depth -->
			<rect
				x="0"
				y={185 - moistureRatio * 49}
				width="440"
				height={moistureRatio * 49}
				fill="#38bdf8"
				opacity="0.22"
			/>
			<!-- Top grass/mulch rim -->
			<rect x="0" y="133" width="440" height="4" fill="#4d7c0f" opacity="0.55" />

			<!-- Roots -->
			{#if progressPct > 5}
				<path
					d="M220 136 Q210 150 194 162 M220 136 Q230 152 246 164 M220 136 L220 170"
					stroke="#e7d3b8"
					stroke-width="2.2"
					fill="none"
					opacity="0.8"
				/>
			{/if}

			<!-- Seed / Stem / Trunk -->
			{#if progressPct <= 8}
				<ellipse cx="220" cy="142" rx="7" ry="4.5" fill="#d97706" />
			{:else}
				<line
					x1="220"
					y1="136"
					x2="220"
					y2={136 - stemHeight}
					stroke={kind === 'tree' ? '#78350f' : '#4d7c0f'}
					stroke-width={kind === 'tree' ? 9 : 4.5}
					stroke-linecap="round"
				/>

				<!-- Canopy / Foliage -->
				<circle
					cx="220"
					cy={136 - stemHeight}
					r={canopyRadius}
					fill={leafColor}
					opacity="0.92"
				/>
				{#if progressPct > 30}
					<circle
						cx={220 - canopyRadius * 0.65}
						cy={136 - stemHeight + 8}
						r={canopyRadius * 0.68}
						fill={leafColor}
						opacity="0.82"
					/>
					<circle
						cx={220 + canopyRadius * 0.65}
						cy={136 - stemHeight + 8}
						r={canopyRadius * 0.68}
						fill={leafColor}
						opacity="0.82"
					/>
				{/if}

				<!-- Blossoms -->
				{#if showFlowers}
					<circle cx={220 - 14} cy={136 - stemHeight - 4} r="4.5" fill="#fef08a" />
					<circle cx={220 + 16} cy={136 - stemHeight + 2} r="4.5" fill="#fef08a" />
					<circle cx={220} cy={136 - stemHeight - 15} r="4.5" fill="#fef08a" />
				{/if}

				<!-- Fruits -->
				{#if showFruit}
					<circle
						cx={220 - 16}
						cy={136 - stemHeight + 4}
						r="5.5"
						fill={stage === 'ready' ? '#ef4444' : '#fb923c'}
					/>
					<circle
						cx={220 + 17}
						cy={136 - stemHeight + 6}
						r="5.5"
						fill={stage === 'ready' ? '#ef4444' : '#fb923c'}
					/>
					<circle
						cx={220 + 2}
						cy={136 - stemHeight - 11}
						r="5.5"
						fill={stage === 'ready' ? '#ef4444' : '#fb923c'}
					/>
				{/if}
			{/if}

			<!-- Intervention badges on active day -->
			{#if hasWater}
				<text x="16" y="30" font-size="13" font-weight="600" fill="#0284c7">💧 +15mm</text>
			{/if}
			{#if hasFert}
				<text x="16" y="50" font-size="13" font-weight="600" fill="#4d7c0f">🧪 NPK Boost</text>
			{/if}
		</svg>
	</div>

	<!-- Live soil & health HUD -->
	<div class="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
		<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2">
			<div class="text-[11px] text-[var(--muted)]">{t('simulator.canvas.moisture')}</div>
			<div class="mt-0.5 font-mono font-semibold text-[var(--info)]">{soilMoistureMm} mm</div>
		</div>
		<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2">
			<div class="text-[11px] text-[var(--muted)]">{t('simulator.canvas.fertility')}</div>
			<div class="mt-0.5 font-mono font-semibold text-[var(--accent)]">{fertilityPct}%</div>
		</div>
		<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2">
			<div class="text-[11px] text-[var(--muted)]">{t('simulator.canvas.stress')}</div>
			<div
				class="mt-0.5 font-mono font-semibold {stressIndex > 0.35
					? 'text-[var(--warning)]'
					: 'text-[var(--positive)]'}"
			>
				{Math.round(stressIndex * 100)}%
			</div>
		</div>
	</div>
</div>
