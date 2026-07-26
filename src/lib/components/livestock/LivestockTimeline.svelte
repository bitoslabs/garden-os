<script lang="ts">
	/**
	 * LivestockTimeline — one chronological history for a single record.
	 *
	 * Merges movements, health logs, and production logs into a single
	 * newest-first feed. Usage: <LivestockTimeline animalId={id} />
	 */
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { locale } from '$lib/utils/i18n.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { currency, relTime } from '$lib/utils/format';

	let { animalId }: { animalId: string } = $props();
	const lang = $derived(locale());

	const movIcon: Record<string, string> = {
		purchase: 'shopping-cart',
		sale: 'hand-coins',
		birth: 'baby',
		death: 'skull',
		transfer_in: 'arrow-down-to-line',
		transfer_out: 'arrow-up-from-line',
		adjustment: 'scale'
	};
	const movColor: Record<string, string> = {
		purchase: 'text-info',
		sale: 'text-positive',
		birth: 'text-positive',
		death: 'text-negative',
		transfer_in: 'text-info',
		transfer_out: 'text-warning',
		adjustment: 'text-muted'
	};
	const healthIcon: Record<string, string> = {
		vaccination: 'syringe',
		treatment: 'pill',
		checkup: 'stethoscope',
		illness: 'thermometer'
	};
	const prodIcon: Record<string, string> = {
		eggs: 'egg',
		milk: 'milk',
		wool: 'shirt',
		meat: 'beef',
		offspring: 'baby',
		other: 'package'
	};

	interface Row {
		id: string;
		at: string;
		icon: string;
		tint: string;
		title: string;
		detail: string;
		amount?: number;
		currencyCode?: string;
		positive?: boolean;
	}

	const rows = $derived.by<Row[]>(() => {
		const out: Row[] = [];
		for (const m of garden.state.livestockMovements.filter(
			(x) => x.animalId === animalId || x.parentAnimalId === animalId
		)) {
			out.push({
				id: `mv_${m.id}`,
				at: m.date,
				icon: movIcon[m.type] ?? 'arrow-left-right',
				tint: movColor[m.type] ?? 'text-muted',
				title: `${t('enums.movementType.' + m.type)} · ${m.count} ${t('livestock.head')}`,
				detail:
					[m.counterparty, m.reference, m.reason, m.notes].filter(Boolean).join(' · ') ||
					t('enums.movementType.' + m.type),
				amount: m.totalAmount,
				currencyCode: m.currency,
				positive: m.type === 'sale'
			});
		}
		for (const h of garden.state.livestockHealth.filter((x) => x.animalId === animalId)) {
			out.push({
				id: `hl_${h.id}`,
				at: h.date,
				icon: healthIcon[h.type] ?? 'stethoscope',
				tint:
					h.severity === 'high'
						? 'text-negative'
						: h.severity === 'medium'
							? 'text-warning'
							: 'text-accent',
				title: t('enums.healthType.' + h.type),
				detail: `${h.description}${h.vetName ? ' · ' + h.vetName : ''}`,
				amount: h.cost,
				currencyCode: settings.state.locale.currency,
				positive: false
			});
		}
		for (const p of garden.state.livestockProduction.filter((x) => x.animalId === animalId)) {
			out.push({
				id: `pl_${p.id}`,
				at: p.date,
				icon: prodIcon[p.product] ?? 'package',
				tint: 'text-positive',
				title: t('enums.product.' + p.product),
				detail: `${p.quantity} ${t('enums.unit.' + p.unit)}${p.notes ? ' · ' + p.notes : ''}`,
				amount: undefined,
				positive: true
			});
		}
		return out.sort((a, b) => b.at.localeCompare(a.at));
	});
</script>

{#if rows.length}
	<div class="space-y-2">
		{#each rows as r (r.id)}
			<div class="bg-surface-2 flex items-start gap-3 rounded-lg px-3 py-2.5">
				<div class="bg-surface flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
					<Icon name={r.icon} size={14} class={r.tint} />
				</div>
				<div class="min-w-0 flex-1">
					<div class="truncate text-sm font-medium">{r.title}</div>
					<div class="text-muted truncate text-xs">{r.detail} · {relTime(r.at, lang)}</div>
				</div>
				{#if r.amount !== undefined}
					<div
						class="text-sm font-semibold whitespace-nowrap {r.positive
							? 'text-positive'
							: 'text-negative'}"
					>
						{r.positive ? '+' : '−'}{currency(
							r.amount,
							r.currencyCode ?? settings.state.locale.currency,
							lang
						)}
					</div>
				{/if}
			</div>
		{/each}
	</div>
{:else}
	<p class="text-muted-2 py-4 text-center text-sm">{t('livestock.noHistory')}</p>
{/if}
