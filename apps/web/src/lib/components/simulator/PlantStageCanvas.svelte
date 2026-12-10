<script lang="ts">
	import type { GrowthStage } from '$lib/core/generated/GrowthStage';
	import type { DayIntervention, PlantArchetype } from '$lib/core/simulator';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		archetype = 'fruiting',
		emoji = '🌱',
		name = 'Crop',
		stage = 'seedling',
		progressPct = 35,
		soilMoistureMm = 80,
		fieldCapacityMm = 120,
		fertilityPct = 80,
		stressIndex = 0,
		dayIndex = 1,
		compact = false,
		interventions = []
	}: {
		archetype?: PlantArchetype;
		emoji?: string;
		name?: string;
		stage: GrowthStage;
		progressPct: number;
		soilMoistureMm: number;
		fieldCapacityMm?: number;
		fertilityPct: number;
		stressIndex: number;
		dayIndex: number;
		compact?: boolean;
		interventions?: DayIntervention[];
	} = $props();

	const p = $derived(Math.max(0, Math.min(1, progressPct / 100)));
	const moistureRatio = $derived(Math.max(0, Math.min(1, soilMoistureMm / fieldCapacityMm)));
	const leafColor = $derived(
		stressIndex > 0.45 ? '#eab308' : stressIndex > 0.2 ? '#84cc16' : '#65a30d'
	);
	const leafLight = $derived(
		stressIndex > 0.45 ? '#facc15' : stressIndex > 0.2 ? '#a3e635' : '#84cc16'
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

	// Derived geometry per archetype
	const stemHeight = $derived(18 + p * (archetype === 'tree' ? 92 : 70));
	const canopyRadius = $derived(10 + p * (archetype === 'tree' ? 42 : 28));
	const rosetteScale = $derived(0.28 + p * 0.95);
	const vineReach = $derived(24 + p * 145);
	const trellisHeight = $derived(22 + p * 98);
</script>

<div class="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] {compact ? 'p-3' : 'p-4'}">
	<div class="mb-2 flex items-center justify-between gap-2 text-xs">
		<span class="truncate font-semibold text-[var(--fg)]">
			{emoji} {name}
			<span class="ml-1 rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-normal text-[var(--muted)]">
				{archetype}
			</span>
		</span>
		<span
			class="shrink-0 rounded-full border border-[var(--border)] bg-[var(--accent-dim)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)]"
		>
			{t('simulator.kpi.dayN', { n: dayIndex })} · {stage} ({progressPct}%)
		</span>
	</div>

	<div
		class="overflow-hidden rounded-lg border border-[var(--border)] bg-gradient-to-b from-sky-100/75 via-emerald-50/40 to-transparent dark:from-sky-950/35 dark:via-emerald-950/20"
	>
		<svg
			viewBox="0 0 440 185"
			class="block w-full {compact ? 'h-40' : 'h-48'}"
			preserveAspectRatio="xMidYMax slice"
			aria-label="Dynamic plant growth visualization"
		>
			<defs>
				<radialGradient id="sunGlowShared" cx="88%" cy="18%" r="32%">
					<stop offset="0%" stop-color="#facc15" stop-opacity="0.4" />
					<stop offset="100%" stop-color="#facc15" stop-opacity="0" />
				</radialGradient>
			</defs>
			<rect x="0" y="0" width="440" height="136" fill="url(#sunGlowShared)" />
			<circle cx="388" cy="28" r="13" fill="#facc15" opacity="0.9" />

			<!-- Edge-to-edge soil cross-section -->
			<rect x="0" y="136" width="440" height="49" fill={soilColor} />
			<rect
				x="0"
				y={185 - moistureRatio * 49}
				width="440"
				height={moistureRatio * 49}
				fill="#38bdf8"
				opacity="0.22"
			/>
			<rect x="0" y="133" width="440" height="4" fill="#4d7c0f" opacity="0.55" />

			<!-- Roots (or Underground Taproot for `root` archetype) -->
			{#if progressPct > 5}
				{#if archetype === 'root'}
					<!-- Carrot / Radish / Onion bulb growing underground -->
					<path
						d="M{220 - (6 + p * 12)} 137 Q220 {152 + p * 26} {220 + (6 + p * 12)} 137 Z"
						fill="#f97316"
						opacity="0.95"
					/>
					<path
						d="M220 {152 + p * 22} L220 {166 + p * 14}"
						stroke="#fed7aa"
						stroke-width="2"
					/>
				{:else}
					<path
						d="M220 136 Q210 150 194 162 M220 136 Q230 152 246 164 M220 136 L220 170"
						stroke="#e7d3b8"
						stroke-width="2"
						fill="none"
						opacity="0.8"
					/>
				{/if}
			{/if}

			<!-- Seed stage -->
			{#if progressPct <= 8}
				<ellipse cx="220" cy="142" rx="7" ry="4.5" fill="#d97706" />

			<!-- 1. LEAFY ROSETTE (ຜັກກາດ / Lettuce / Cabbage / Kale) -->
			{:else if archetype === 'leafy'}
				<g transform="translate(220, 134) scale({rosetteScale})">
					<!-- Outer broad leaves -->
					<ellipse cx="-28" cy="-14" rx="28" ry="15" transform="rotate(-24 -28 -14)" fill={leafColor} />
					<ellipse cx="28" cy="-14" rx="28" ry="15" transform="rotate(24 28 -14)" fill={leafColor} />
					<ellipse cx="-18" cy="-26" rx="22" ry="14" transform="rotate(-48 -18 -26)" fill={leafLight} />
					<ellipse cx="18" cy="-26" rx="22" ry="14" transform="rotate(48 18 -26)" fill={leafLight} />
					<!-- Crisp inner heart leaves -->
					<ellipse cx="0" cy="-22" rx="18" ry="22" fill={leafLight} opacity="0.95" />
					<ellipse cx="0" cy="-18" rx="10" ry="14" fill="#d9f99d" opacity="0.7" />
				</g>

			<!-- 2. CLIMBING TRELLIS VINE (ຖົວ / ຖົວຝັກຍາວ / Beans / Peas) -->
			{:else if archetype === 'trellis'}
				<!-- Bamboo A-frame / stake trellis -->
				<line x1="204" y1="136" x2="218" y2="24" stroke="#a16207" stroke-width="4" stroke-linecap="round" />
				<line x1="236" y1="136" x2="222" y2="24" stroke="#a16207" stroke-width="4" stroke-linecap="round" />
				<line x1="208" y1="86" x2="232" y2="86" stroke="#ca8a04" stroke-width="2.5" />
				<line x1="213" y1="54" x2="227" y2="54" stroke="#ca8a04" stroke-width="2.5" />

				<!-- Winding bean vine climbing the bamboo -->
				<path
					d="M220 136 Q204 {136 - trellisHeight * 0.25} 220 {136 - trellisHeight * 0.5} T220 {136 - trellisHeight}"
					stroke={leafColor}
					stroke-width="3.5"
					fill="none"
				/>
				<!-- Trifoliate leaves along vine -->
				{#each [0.28, 0.52, 0.76, 0.96] as h, idx (idx)}
					{@const ly = 136 - trellisHeight * h}
					{@const dir = idx % 2 === 0 ? -1 : 1}
					<ellipse
						cx={220 + dir * 18}
						cy={ly}
						rx={9 + p * 6}
						ry={5 + p * 3}
						transform="rotate({dir * 20} {220 + dir * 18} {ly})"
						fill={idx % 2 === 0 ? leafColor : leafLight}
					/>
				{/each}
				{#if showFlowers}
					<circle cx="204" cy={136 - trellisHeight * 0.65} r="4.5" fill="#e9d5ff" />
					<circle cx="236" cy={136 - trellisHeight * 0.8} r="4.5" fill="#fef08a" />
				{/if}
				{#if showFruit}
					<!-- Hanging yardlong bean pods (ຝັກຖົວ) -->
					<path d="M204 {136 - trellisHeight * 0.6} Q200 {136 - trellisHeight * 0.6 + 24} 205 {136 - trellisHeight * 0.6 + 40}" stroke="#4ade80" stroke-width="3.2" fill="none" stroke-linecap="round" />
					<path d="M234 {136 - trellisHeight * 0.75} Q238 {136 - trellisHeight * 0.75 + 22} 233 {136 - trellisHeight * 0.75 + 38}" stroke="#22c55e" stroke-width="3.2" fill="none" stroke-linecap="round" />
					<path d="M214 {136 - trellisHeight * 0.85} Q211 {136 - trellisHeight * 0.85 + 20} 215 {136 - trellisHeight * 0.85 + 34}" stroke="#4ade80" stroke-width="3" fill="none" stroke-linecap="round" />
				{/if}

			<!-- 3. CREEPING VINE (ໝາກແຕງ / Cucumber / Melon / Pumpkin) -->
			{:else if archetype === 'vine'}
				<!-- Horizontal creeping main runner -->
				<path
					d="M220 135 Q{220 - vineReach * 0.45} 122 {220 - vineReach} 131 M220 135 Q{220 + vineReach * 0.45} 120 {220 + vineReach} 130"
					stroke={leafColor}
					stroke-width="3.5"
					fill="none"
					stroke-linecap="round"
				/>
				<!-- Broad cucurbit leaves -->
				{#each [-0.85, -0.45, 0, 0.45, 0.85] as pos, idx (idx)}
					{@const lx = 220 + pos * vineReach}
					{@const ly = 123 - (idx % 2) * 8}
					<circle cx={lx} cy={ly} r={9 + p * 8} fill={idx % 2 === 0 ? leafColor : leafLight} opacity="0.92" />
				{/each}
				{#if showFlowers}
					<!-- Bright yellow cucumber blossoms -->
					<circle cx={220 - vineReach * 0.5} cy="116" r="5" fill="#facc15" />
					<circle cx={220 + vineReach * 0.5} cy="114" r="5" fill="#facc15" />
					<circle cx="220" cy="112" r="5" fill="#fde047" />
				{/if}
				{#if showFruit}
					<!-- Green striped cucumbers (ໝາກແຕງ) -->
					<rect x={220 - vineReach * 0.65 - 12} y="124" width="24" height="9" rx="4.5" fill="#15803d" />
					<rect x={220 + vineReach * 0.55 - 12} y="123" width="26" height="9.5" rx="4.5" fill="#16a34a" />
					<rect x="208" y="125" width="22" height="8.5" rx="4" fill="#15803d" />
				{/if}

			<!-- 4. GRAIN STALKS (ເຂົ້າ / Rice / Corn) -->
			{:else if archetype === 'grain'}
				{#each [-26, -13, 0, 13, 26] as offset, idx (idx)}
					{@const topY = 136 - (26 + p * 82)}
					<path
						d="M{220 + offset * 0.4} 136 Q{220 + offset * 0.8} {136 - (15 + p * 45)} {220 + offset * 1.4} {topY}"
						stroke={showFruit ? '#eab308' : leafColor}
						stroke-width="3"
						fill="none"
						stroke-linecap="round"
					/>
					{#if showFruit}
						<!-- Golden drooping rice panicle -->
						<path
							d="M{220 + offset * 1.4} {topY} Q{220 + offset * 1.8} {topY + 4} {220 + offset * 2.1} {topY + 18}"
							stroke="#f59e0b"
							stroke-width="4"
							fill="none"
							stroke-linecap="round"
						/>
					{/if}
				{/each}

			<!-- 5. ROOT TOPS (ແຄຣອດ / ຫົວຜັກ / Carrot / Onion) -->
			{:else if archetype === 'root'}
				{#each [-22, -10, 0, 10, 22] as dx, idx (idx)}
					<path
						d="M220 135 Q{220 + dx * 0.8} {135 - (18 + p * 46)} {220 + dx * 1.5} {135 - (24 + p * 54)}"
						stroke={idx % 2 === 0 ? leafColor : leafLight}
						stroke-width="3.5"
						fill="none"
						stroke-linecap="round"
					/>
				{/each}

			<!-- 6 & 7. FRUITING BUSH & ORCHARD TREE (ໝາກເລັ່ນ / ພຣິກ / ທຸລຽນ / ໝາກພ້າວ) -->
			{:else}
				<line
					x1="220"
					y1="136"
					x2="220"
					y2={136 - stemHeight}
					stroke={archetype === 'tree' ? '#78350f' : '#4d7c0f'}
					stroke-width={archetype === 'tree' ? 9 : 4.5}
					stroke-linecap="round"
				/>
				<circle cx="220" cy={136 - stemHeight} r={canopyRadius} fill={leafColor} opacity="0.92" />
				{#if progressPct > 30}
					<circle
						cx={220 - canopyRadius * 0.65}
						cy={136 - stemHeight + 8}
						r={canopyRadius * 0.68}
						fill={leafLight}
						opacity="0.85"
					/>
					<circle
						cx={220 + canopyRadius * 0.65}
						cy={136 - stemHeight + 8}
						r={canopyRadius * 0.68}
						fill={leafLight}
						opacity="0.85"
					/>
				{/if}
				{#if showFlowers}
					<circle cx={220 - 14} cy={136 - stemHeight - 4} r="4.5" fill="#fef08a" />
					<circle cx={220 + 16} cy={136 - stemHeight + 2} r="4.5" fill="#fef08a" />
					<circle cx="220" cy={136 - stemHeight - 15} r="4.5" fill="#fef08a" />
				{/if}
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

			<!-- Active day care badges -->
			{#if hasWater}
				<text x="16" y="28" font-size="13" font-weight="600" fill="#0284c7">💧 +15mm</text>
			{/if}
			{#if hasFert}
				<text x="16" y="48" font-size="13" font-weight="600" fill="#4d7c0f">🧪 NPK Boost</text>
			{/if}
		</svg>
	</div>

	<!-- Live soil & health HUD -->
	<div class="mt-2.5 grid grid-cols-3 gap-2 text-center text-xs">
		<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5">
			<div class="text-[11px] text-[var(--muted)]">{t('simulator.canvas.moisture')}</div>
			<div class="mt-0.5 font-mono font-semibold text-[var(--info)]">{soilMoistureMm} mm</div>
		</div>
		<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5">
			<div class="text-[11px] text-[var(--muted)]">{t('simulator.canvas.fertility')}</div>
			<div class="mt-0.5 font-mono font-semibold text-[var(--accent)]">{fertilityPct}%</div>
		</div>
		<div class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5">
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
