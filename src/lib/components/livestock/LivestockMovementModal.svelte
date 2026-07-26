<script lang="ts">
	/**
	 * LivestockMovementModal — record a lifecycle movement for an existing record.
	 *
	 * sale / death / transfer_out reduce head count (validated ≤ available);
	 * purchase / birth / transfer_in increase it. Creates the linked finance
	 * record through the store. Purchase of a brand-new record is handled by the
	 * acquisition section of the add-animal modal; this operates on existing ones.
	 */
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import type { LivestockMovementType } from '$lib/types/garden';

	let {
		open = $bindable(false),
		animalId,
		type
	}: {
		open?: boolean;
		animalId: string;
		type: LivestockMovementType;
	} = $props();

	const animal = $derived(garden.livestockById[animalId]);
	const isOut = $derived(type === 'sale' || type === 'death' || type === 'transfer_out');
	const needsReason = $derived(type === 'death' || type === 'adjustment');
	const hasMoney = $derived(type === 'sale' || type === 'death');
	const counterpartyLabel = $derived(type === 'sale' ? t('livestock.buyer') : t('livestock.supplier'));

	let form = $state({
		count: 1,
		date: new Date().toISOString().slice(0, 10),
		reason: '',
		counterparty: '',
		unitPrice: 0,
		totalAmount: 0,
		currency: 'USD',
		reference: '',
		notes: ''
	});

	// reset whenever the modal (re)opens
	$effect(() => {
		if (open) {
			form = {
				count: 1,
				date: new Date().toISOString().slice(0, 10),
				reason: '',
				counterparty: '',
				unitPrice: 0,
				totalAmount: 0,
				currency: settings.state.locale.currency,
				reference: '',
				notes: ''
			};
		}
	});

	const confirmSentence = $derived(
		animal && isOut
			? type === 'sale'
				? t('livestock.confirmSale', {
						qty: form.count,
						total: animal.count,
						name: animal.name,
						remain: Math.max(0, animal.count - form.count)
					})
				: t('livestock.confirmDeath', {
						qty: form.count,
						total: animal.count,
						name: animal.name,
						remain: Math.max(0, animal.count - form.count)
					})
			: ''
	);

	function submit() {
		if (!animal) return;
		if (needsReason && !form.reason.trim()) {
			ui.warn(t('livestock.reasonRequired'));
			return;
		}
		const res = garden.recordLivestockMovement({
			animalId,
			type,
			count: form.count,
			date: new Date(form.date).toISOString(),
			reason: form.reason || undefined,
			counterparty: form.counterparty || undefined,
			unitPrice: form.unitPrice || undefined,
			totalAmount: form.totalAmount || undefined,
			currency: form.currency,
			reference: form.reference || undefined,
			notes: form.notes || undefined
		});
		if (!res.ok) {
			ui.error(t('livestock.overLimit'));
			return;
		}
		ui.success(t('crud.saved'));
		open = false;
	}
</script>

<Modal bind:open title={t('enums.movementType.' + type)}>
	{#if animal}
		<div class="space-y-4">
			<div class="text-muted text-sm">
				{animal.name} · {t('livestock.available', { n: animal.count })}
			</div>

			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.count')}</span>
					<input
						bind:value={form.count}
						type="number"
						min="1"
						max={isOut ? animal.count : undefined}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
					<input
						bind:value={form.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			{#if needsReason}
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('tasks.descOpt')}</span>
					<textarea
						bind:value={form.reason}
						rows="2"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					></textarea>
				</label>
			{/if}

			{#if hasMoney || type === 'birth'}
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{counterpartyLabel}</span>
					<input bind:value={form.counterparty} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
			{/if}

			{#if hasMoney}
				<div class="grid grid-cols-3 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.unitPrice')}</span>
						<input
							bind:value={form.unitPrice}
							type="number"
							step="0.5"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('livestock.totalAmount')}</span
						>
						<input
							bind:value={form.totalAmount}
							type="number"
							step="0.5"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('sec.currency')}</span>
						<input bind:value={form.currency} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
					</label>
				</div>
			{/if}

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.reference')}</span>
				<input bind:value={form.reference} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('common.notes')}</span>
				<textarea
					bind:value={form.notes}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				></textarea>
			</label>

			{#if confirmSentence}
				<div
					class="bg-accent-dim text-fg flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
				>
					<Icon name="info" size={12} class="text-accent shrink-0" />{confirmSentence}
				</div>
			{/if}
		</div>
	{/if}
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
				>{t('common.cancel')}</button
			>
			<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={submit}
				>{t('common.save')}</button
			>
		</div>
	{/snippet}
</Modal>
