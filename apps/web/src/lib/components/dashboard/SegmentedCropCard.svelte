<script lang="ts">
	import { detectPlantArchetype } from '$lib/core/simulator';
	import type { GrowthStage } from '$lib/types/garden';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		href = '/plantings',
		plotName,
		cropName,
		species = '',
		family = '',
		progress = 0,
		stage
	}: {
		href?: string;
		plotName: string;
		cropName: string;
		species?: string;
		family?: string;
		progress: number;
		stage?: GrowthStage;
	} = $props();

	const archetype = $derived(detectPlantArchetype(cropName, species, family));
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

	const SEGMENTS = 7;
	const filledSegments = $derived(Math.round((Math.max(0, Math.min(100, progress)) / 100) * SEGMENTS));
	const statusLabel = $derived(
		stage ? t('enums.stage.' + stage) : progress > 0 ? 'Stable' : 'Fallow'
	);
	const isReady = $derived(stage === 'ready');
</script>

<a
	{href}
	class="bento-card group flex min-w-[240px] shrink-0 snap-start flex-col justify-between p-4 hover:border-[var(--accent)]/50 sm:min-w-0"
>
	<div class="flex items-center justify-between gap-2">
		<div class="flex min-w-0 items-center gap-2.5">
			<span
				class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-xl"
			>
				{emoji}
			</span>
			<div class="min-w-0">
				<div class="truncate text-sm font-semibold text-[var(--fg)] capitalize">{cropName}</div>
				<div class="truncate text-[11px] text-[var(--muted)]">{plotName}</div>
			</div>
		</div>
		<span
			class="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold {isReady
				? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
				: 'bg-[var(--accent-dim)] text-[var(--accent)]'}"
		>
			{statusLabel}
		</span>
	</div>

	<!-- 7-segment pill progress bar (uses primary theme color `--accent`) -->
	<div class="mt-4 grid grid-cols-7 gap-1.5" aria-label="Growth progress {progress}%">
		{#each Array.from({ length: SEGMENTS }) as _, idx (idx)}
			<div
				class="h-1.5 rounded-full transition-colors {idx < filledSegments
					? 'bg-[var(--accent)]'
					: 'bg-[var(--surface-3)]'}"
			></div>
		{/each}
	</div>

	<div class="mt-2.5 flex items-center justify-between text-xs">
		<span class="text-[var(--muted)]">{t('plantings.progress')}</span>
		<span class="font-mono font-semibold text-[var(--fg)] tabular-nums">{progress}%</span>
	</div>
</a>
