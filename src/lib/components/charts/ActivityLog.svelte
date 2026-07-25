<script lang="ts">
	/**
	 * ActivityLog — chronological care history for a planting (kind 32013).
	 *
	 * Shows watering / fertilizing / pest-treatment / weeding / pruning /
	 * observation entries with their date, note, and any inventory input
	 * consumed. Self-contained: reads the store for the given planting and
	 * handles its own deletes.
	 */
	import Icon from '$lib/components/Icon.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { date as fmtDate, relTime } from '$lib/utils/format';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import type { ActivityType } from '$lib/types/garden';

	let {
		plantingId,
		deletable = true
	}: {
		plantingId: string;
		/** pass false to hide per-row delete buttons (read-only contexts) */
		deletable?: boolean;
	} = $props();

	const lang = $derived(locale());

	const icon: Record<ActivityType, string> = {
		watering: 'droplets',
		fertilizing: 'flask-conical',
		pest_treatment: 'spray-can',
		weeding: 'shovel',
		pruning: 'scissors',
		observation: 'eye',
		other: 'circle-dot'
	};
	const tint: Record<ActivityType, string> = {
		watering: 'text-info',
		fertilizing: 'text-positive',
		pest_treatment: 'text-warning',
		weeding: 'text-muted',
		pruning: 'text-muted',
		observation: 'text-info',
		other: 'text-muted'
	};

	const items = $derived(
		[...garden.state.activities]
			.filter((a) => a.plantingId === plantingId)
			.sort((a, b) => b.date.localeCompare(a.date))
	);

	let delTarget = $state<string | null>(null);
	let delOpen = $state(false);
	function askDelete(id: string) {
		delTarget = id;
		delOpen = true;
	}
	function inputName(id?: string) {
		if (!id) return '';
		return garden.state.inventory.find((i) => i.id === id)?.name ?? '';
	}
</script>

<div>
	{#if items.length}
		<div class="space-y-2">
			{#each items as a (a.id)}
				<div class="bg-surface-2 flex items-start gap-3 rounded-lg px-3 py-2.5">
					<div class="bg-surface flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
						<Icon name={icon[a.type]} size={14} class={tint[a.type]} />
					</div>
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-2">
							<span class="bg-surface rounded-md px-1.5 py-0.5 text-[10px] font-semibold {tint[a.type]}"
								>{t('enums.activityType.' + a.type)}</span
							>
							<span class="text-muted text-xs whitespace-nowrap"
								>{fmtDate(a.date, lang)} · {relTime(a.date, lang)}</span
							>
						</div>
						{#if a.note}
							<p class="mt-1 text-sm leading-snug">{a.note}</p>
						{/if}
						{#if a.inputId && a.inputQty}
							<div class="text-muted mt-1 flex items-center gap-1 text-[11px]">
								<Icon name="flask-conical" size={10} />
								{inputName(a.inputId)} · −{a.inputQty} {a.inputUnit}
							</div>
						{/if}
					</div>
					{#if deletable}
						<button
							class="text-muted-2 hover:text-negative flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition"
							title={t('crud.delete')}
							onclick={() => askDelete(a.id)}><Icon name="trash-2" size={12} /></button
						>
					{/if}
				</div>
			{/each}
		</div>
	{:else}
		<p class="text-muted-2 py-4 text-center text-sm">{t('plantings.noActivity')}</p>
	{/if}

	<ConfirmModal
		bind:open={delOpen}
		onConfirm={() => {
			if (delTarget) garden.removeActivity(delTarget);
		}}
	/>
</div>
