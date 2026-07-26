<script lang="ts">
	/**
	 * GrowthTimeline — vertical growth-journey view for a planting.
	 *
	 * Renders every growth stage; reached stages show their recorded date (from
	 * the planting's stageHistory), the current stage is highlighted, and
	 * upcoming stages appear faded. Degrades gracefully when no history exists.
	 */
	import Icon from '$lib/components/Icon.svelte';
	import { date as fmtDate, relTime } from '$lib/utils/format';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import type { GrowthStage, StageHistoryEntry } from '$lib/types/garden';

	let {
		history,
		current,
		plantedAt,
		expectedHarvest
	}: {
		history?: StageHistoryEntry[];
		current: GrowthStage;
		plantedAt: string;
		expectedHarvest?: string;
	} = $props();

	const lang = $derived(locale());

	const STAGES: GrowthStage[] = [
		'planned',
		'seeded',
		'germinating',
		'seedling',
		'vegetative',
		'flowering',
		'fruiting',
		'ready',
		'harvested'
	];

	const icon: Record<GrowthStage, string> = {
		planned: 'calendar-clock',
		seeded: 'circle-dot',
		germinating: 'sparkles',
		seedling: 'sprout',
		vegetative: 'leaf',
		flowering: 'flower-2',
		fruiting: 'cherry',
		ready: 'shopping-basket',
		harvested: 'package-check'
	};

	const currentIndex = $derived(STAGES.indexOf(current));

	/** most recent recorded timestamp for a stage (history may have repeats) */
	function dateFor(stage: GrowthStage): string | undefined {
		const entries = history?.filter((h) => h.stage === stage);
		if (!entries?.length) return undefined;
		return entries[entries.length - 1].at;
	}

	const rows = $derived(
		STAGES.map((stage, i) => {
			const reached = i <= currentIndex;
			const isCurrent = stage === current;
			const at = dateFor(stage) ?? (stage === 'planned' ? plantedAt : undefined);
			return { stage, reached, isCurrent, at, isLast: i === STAGES.length - 1 };
		})
	);
</script>

<div>
	{#each rows as r (r.stage)}
		<div class="flex gap-3">
			<!-- marker + connector -->
			<div class="flex flex-col items-center self-stretch">
				<div
					class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition {r.isCurrent
						? 'bg-accent-dim ring-2 ring-[var(--accent)]'
						: r.reached
							? 'bg-accent-dim'
							: 'bg-surface-2'}"
				>
					<Icon
						name={icon[r.stage]}
						size={12}
						class={r.reached || r.isCurrent ? 'text-accent' : 'text-muted-2'}
					/>
				</div>
				{#if !r.isLast}
					<div
						class="my-1 min-h-[12px] w-px flex-1 {r.reached
							? 'bg-[var(--accent)]/40'
							: 'bg-[var(--border)]'}"
					></div>
				{/if}
			</div>

			<!-- label + meta -->
			<div class="min-w-0 flex-1 pb-4">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="text-sm font-medium {r.isCurrent
							? 'text-fg'
							: r.reached
								? 'text-fg'
								: 'text-muted-2'}">{t('enums.stage.' + r.stage)}</span
					>
					{#if r.isCurrent}
						<span
							class="bg-accent-dim text-accent rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
							>{t('plantings.current')}</span
						>
					{/if}
				</div>
				<div class="text-muted mt-0.5 text-xs">
					{#if r.at}
						{fmtDate(r.at, lang, { month: 'short', day: 'numeric', year: 'numeric' })} · {relTime(
							r.at,
							lang
						)}
					{:else if !r.reached}
						{t('plantings.upcoming')}
					{:else}
						—
					{/if}
				</div>
			</div>
		</div>
	{/each}

	<!-- expected harvest note -->
	{#if expectedHarvest}
		<div class="text-muted ml-10 mt-2 flex items-center gap-2 text-xs">
			<Icon name="calendar" size={10} />
			{t('plantings.expectedHarvest')}: {fmtDate(expectedHarvest, lang, {
				month: 'short',
				day: 'numeric',
				year: 'numeric'
			})}
		</div>
	{/if}
</div>
