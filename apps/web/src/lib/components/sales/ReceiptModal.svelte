<script lang="ts">
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { sales, type SaleOrder, type PaymentMethod } from '$lib/stores/sales.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	let {
		open = $bindable(false),
		order = null,
		cashTendered = null
	}: {
		open?: boolean;
		order?: SaleOrder | null;
		cashTendered?: number | null;
	} = $props();

	const lang = $derived(locale());

	const PAYMENT_LABELS: Record<PaymentMethod, string> = {
		cash: 'Cash',
		lao_qr: 'LaoQR',
		promptpay: 'PromptPay',
		bank_transfer: 'Bank Transfer',
		lightning: 'Bitcoin Lightning',
		card: 'Card / Tap-to-Pay',
		credit: 'Credit / Net-30'
	};

	const customerName = $derived(
		order?.customerId
			? (sales.customerById[order.customerId]?.name ?? 'Customer')
			: 'Walk-in Customer'
	);

	const changeDue = $derived(
		order && order.paymentMethod === 'cash' && cashTendered !== null && cashTendered > order.total
			? Math.round((cashTendered - order.total) * 100) / 100
			: 0
	);

	function fmtMoney(amount: number, cur: string) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	function buildPlainReceipt(): string {
		if (!order) return '';
		const lines = [
			`${garden.farm.name || 'GardenOS Farm'} — Digital Receipt`,
			`Order: ${order.orderNumber} (${order.channel.toUpperCase()})`,
			`Date: ${new Date(order.orderedAt).toLocaleString()}`,
			`Buyer: ${customerName}`,
			`----------------------------------------`,
			...order.items.map((item) => {
				const sku = sales.skuById[item.skuId];
				const name = sku?.name ?? item.skuId;
				const qtyStr =
					item.actualWeight !== null
						? `${item.actualWeight} ${sku?.unit ?? 'kg'} (scale)`
						: `${item.qty} ${sku?.unit ?? ''}`;
				const lotCode = item.lotId ? sales.lotById[item.lotId]?.lotCode : null;
				return `${name} × ${qtyStr} = ${fmtMoney(item.lineTotal, order.currency)}${lotCode ? ` [${lotCode}]` : ''}`;
			}),
			`----------------------------------------`,
			`Subtotal: ${fmtMoney(order.subtotal, order.currency)}`
		];
		if (order.discount > 0) lines.push(`Discount: -${fmtMoney(order.discount, order.currency)}`);
		if (order.tax > 0) lines.push(`Tax: ${fmtMoney(order.tax, order.currency)}`);
		lines.push(`TOTAL: ${fmtMoney(order.total, order.currency)}`);
		lines.push(`Payment: ${PAYMENT_LABELS[order.paymentMethod]} (${order.paymentStatus.toUpperCase()})`);
		if (changeDue > 0) lines.push(`Change Due: ${fmtMoney(changeDue, order.currency)}`);
		lines.push(`Thank you for supporting local farming!`);
		return lines.join('\n');
	}

	async function copyReceipt() {
		try {
			await navigator.clipboard.writeText(buildPlainReceipt());
			ui.success('Receipt copied to clipboard');
		} catch {
			ui.warn('Could not access clipboard');
		}
	}

	function printReceipt() {
		if (typeof window !== 'undefined') window.print();
	}
</script>

<Modal bind:open title="Digital Receipt" maxWidth="max-w-md">
	{#if order}
		<div class="space-y-4">
			<!-- Header -->
			<div class="border-app rounded-2xl border bg-[var(--surface-2)]/60 p-4 text-center">
				<div class="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
					<Icon name="receipt" size={18} />
				</div>
				<h3 class="display-font text-base font-bold">{garden.farm.name || 'GardenOS Farm'}</h3>
				<p class="text-muted text-xs">
					{order.orderNumber} · {new Date(order.orderedAt).toLocaleString()}
				</p>
				<div class="mt-2 flex flex-wrap items-center justify-center gap-1.5">
					<span class="rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[var(--accent)]">
						{order.channel}
					</span>
					<span class="rounded-full bg-[var(--surface-3)] px-2.5 py-0.5 text-[11px] font-semibold">
						{PAYMENT_LABELS[order.paymentMethod]}
					</span>
					<span
						class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase {order.paymentStatus === 'paid'
							? 'bg-[var(--positive)]/15 text-positive'
							: 'bg-amber-500/15 text-amber-500'}"
					>
						{order.paymentStatus}
					</span>
				</div>
			</div>

			<!-- Buyer -->
			<div class="border-app flex items-center justify-between border-b pb-2.5 text-xs">
				<span class="text-muted uppercase tracking-wider">Buyer</span>
				<span class="font-semibold">{customerName}</span>
			</div>

			<!-- Line Items -->
			<div class="space-y-2.5">
				{#each order.items as item, idx (item.skuId + '-' + idx)}
					{@const sku = sales.skuById[item.skuId]}
					{@const lot = item.lotId ? sales.lotById[item.lotId] : null}
					<div class="flex items-start justify-between gap-3 text-sm">
						<div class="min-w-0">
							<div class="font-medium">{sku?.name ?? item.skuId}</div>
							<div class="text-muted flex flex-wrap items-center gap-1.5 text-xs">
								{#if item.actualWeight !== null}
									<span class="font-mono text-[11px] text-[var(--accent)]">
										{item.actualWeight} {sku?.unit ?? 'kg'} (scale)
									</span>
								{:else}
									<span>{item.qty} {sku?.unit ?? ''}</span>
								{/if}
								<span>× {fmtMoney(item.unitPrice, order.currency)}</span>
								{#if lot}
									<span class="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px]">
										{lot.lotCode}
									</span>
								{/if}
							</div>
						</div>
						<div class="shrink-0 font-semibold tabular-nums">
							{fmtMoney(item.lineTotal, order.currency)}
						</div>
					</div>
				{/each}
			</div>

			<!-- Totals -->
			<div class="border-app space-y-1.5 border-t pt-3 text-sm">
				<div class="text-muted flex justify-between text-xs">
					<span>Subtotal</span>
					<span class="tabular-nums">{fmtMoney(order.subtotal, order.currency)}</span>
				</div>
				{#if order.discount > 0}
					<div class="text-positive flex justify-between text-xs">
						<span>Discount</span>
						<span class="tabular-nums">-{fmtMoney(order.discount, order.currency)}</span>
					</div>
				{/if}
				{#if order.tax > 0}
					<div class="text-muted flex justify-between text-xs">
						<span>Tax</span>
						<span class="tabular-nums">{fmtMoney(order.tax, order.currency)}</span>
					</div>
				{/if}
				<div class="flex justify-between pt-1 text-base font-bold">
					<span>Total</span>
					<span class="display-font tabular-nums">{fmtMoney(order.total, order.currency)}</span>
				</div>
				{#if order.paymentMethod === 'cash' && cashTendered !== null && cashTendered > 0}
					<div class="text-muted flex justify-between text-xs">
						<span>Cash Tendered</span>
						<span class="tabular-nums">{fmtMoney(cashTendered, order.currency)}</span>
					</div>
					<div class="text-positive flex justify-between text-xs font-semibold">
						<span>Change Due</span>
						<span class="tabular-nums">{fmtMoney(changeDue, order.currency)}</span>
					</div>
				{/if}
			</div>

			{#if order.paymentMethod === 'lao_qr' || order.paymentMethod === 'promptpay' || order.paymentMethod === 'lightning'}
				<div class="border-app flex items-center gap-3 rounded-xl border border-dashed p-3 text-xs">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)]">
						<Icon name="qr-code" size={20} class="text-accent" />
					</div>
					<div class="min-w-0">
						<div class="font-semibold">{PAYMENT_LABELS[order.paymentMethod]} Verified</div>
						<div class="text-muted truncate font-mono text-[11px]">
							{order.paymentMethod.toUpperCase()}://{order.orderNumber}?amt={order.total}&cur={order.currency}
						</div>
					</div>
				</div>
			{/if}

			{#if order.financeId}
				<div class="text-positive flex items-center gap-1.5 text-xs">
					<Icon name="check-circle-2" size={14} />
					<span>Synced to Finance Ledger ({order.financeId})</span>
				</div>
			{/if}
		</div>
	{/if}

	{#snippet footer()}
		<div class="flex w-full items-center justify-between gap-2">
			<button
				type="button"
				class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
				onclick={copyReceipt}
			>
				<Icon name="copy" size={14} />Copy Text
			</button>
			<div class="flex items-center gap-2">
				<button
					type="button"
					class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
					onclick={printReceipt}
				>
					<Icon name="printer" size={14} />Print
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-xs font-semibold"
					onclick={() => (open = false)}
				>
					Done
				</button>
			</div>
		</div>
	{/snippet}
</Modal>
