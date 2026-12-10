<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ReceiptModal from './ReceiptModal.svelte';
	import {
		sales,
		type SaleOrder,
		type SalesChannel,
		type FulfillmentStatus,
		type PaymentMethod
	} from '$lib/stores/sales.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	const lang = $derived(locale());

	let channelFilter = $state<'all' | SalesChannel>('all');
	let statusFilter = $state<'all' | FulfillmentStatus>('all');
	let receiptOpen = $state(false);
	let selectedOrder = $state<SaleOrder | null>(null);

	const CHANNEL_BADGE: Record<SalesChannel, string> = {
		pos: 'bg-emerald-500/15 text-emerald-400',
		d2c: 'bg-sky-500/15 text-sky-400',
		csa: 'bg-purple-500/15 text-purple-400',
		wholesale: 'bg-amber-500/15 text-amber-400'
	};

	const STATUS_BADGE: Record<FulfillmentStatus, string> = {
		pending: 'bg-amber-500/15 text-amber-400',
		packed: 'bg-sky-500/15 text-sky-400',
		dispatched: 'bg-indigo-500/15 text-indigo-400',
		delivered: 'bg-[var(--positive)]/15 text-positive',
		cancelled: 'bg-[var(--negative)]/15 text-negative'
	};

	const PAYMENT_LABELS: Record<PaymentMethod, string> = {
		cash: 'Cash',
		lao_qr: 'LaoQR',
		promptpay: 'PromptPay',
		bank_transfer: 'Bank',
		lightning: 'Lightning',
		card: 'Card',
		credit: 'Net-30'
	};

	const filteredOrders = $derived(
		sales.state.saleOrders.filter((o) => {
			if (channelFilter !== 'all' && o.channel !== channelFilter) return false;
			if (statusFilter !== 'all' && o.fulfillmentStatus !== statusFilter) return false;
			return true;
		})
	);

	function fmtMoney(amount: number, cur: string) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	function openReceipt(order: SaleOrder) {
		selectedOrder = order;
		receiptOpen = true;
	}

	function markPacked(orderId: string) {
		sales.updateOrderStatus(orderId, { fulfillmentStatus: 'packed' });
		ui.success('Order marked as packed');
	}

	function markDelivered(orderId: string) {
		sales.updateOrderStatus(orderId, { fulfillmentStatus: 'delivered' });
		ui.success('Order marked as delivered');
	}

	function markPaid(orderId: string) {
		sales.updateOrderStatus(orderId, { paymentStatus: 'paid' });
		ui.success('Payment recorded & synced to Finance');
	}
</script>

<div class="space-y-6">
	<!-- Aggregated Pick-and-Pack List -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="clipboard-list" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Wholesale & Harvest Pick-and-Pack List</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Aggregated quantities across all pending & packed orders, grouped by product SKU for field harvesters and packhouse crew.
				</p>
			</div>
			<span class="rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
				{sales.openOrdersCount} open order{sales.openOrdersCount === 1 ? '' : 's'}
			</span>
		</div>

		{#if sales.pickAndPackList.length}
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
				{#each sales.pickAndPackList as row (row.skuId)}
					<div class="border-app rounded-2xl border bg-[var(--surface-2)]/50 p-4">
						<div class="flex items-start justify-between gap-2">
							<div>
								<div class="font-semibold">{row.skuName}</div>
								<div class="text-muted text-xs">
									Across {row.orderCount} order{row.orderCount === 1 ? '' : 's'}
									{#if row.lotCodes.length}
										· Lots: <span class="font-mono text-[11px]">{row.lotCodes.join(', ')}</span>
									{/if}
								</div>
							</div>
							<div class="text-right">
								<div class="display-font text-xl font-bold tabular-nums text-[var(--accent)]">
									{Math.round(row.totalWeight * 100) / 100} {row.unit}
								</div>
								<div class="text-muted-2 text-[10px] uppercase">Total to pick</div>
							</div>
						</div>

						<div class="border-app mt-3 space-y-1.5 border-t pt-2.5">
							{#each row.orders as ord (ord.orderId + '-' + ord.qty)}
								<div class="flex items-center justify-between gap-2 text-xs">
									<div class="flex min-w-0 items-center gap-1.5">
										<span class="font-mono text-[11px] font-semibold">{ord.orderNumber}</span>
										<span class="truncate text-muted">{ord.customerName}</span>
										<span class="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase {CHANNEL_BADGE[ord.channel]}">
											{ord.channel}
										</span>
									</div>
									<div class="flex shrink-0 items-center gap-2">
										<span class="font-semibold tabular-nums">
											{ord.actualWeight ?? ord.qty} {row.unit}
										</span>
										{#if ord.fulfillmentStatus === 'pending'}
											<button
												type="button"
												class="rounded bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]"
												onclick={() => markPacked(ord.orderId)}
											>
												Pack
											</button>
										{:else}
											<span class="text-sky-400 text-[10px] font-semibold uppercase">Packed</span>
										{/if}
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="text-muted rounded-2xl bg-[var(--surface-2)]/40 py-6 text-center text-xs">
				All orders are delivered or fulfilled — nothing pending for the pick-and-pack crew.
			</div>
		{/if}
	</GlassCard>

	<!-- Order History -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div class="flex items-center gap-2">
				<Icon name="receipt" size={18} class="text-accent" />
				<h2 class="display-font text-lg font-bold">Order History</h2>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<div class="flex rounded-xl bg-[var(--surface-2)] p-1 text-xs">
					{#each ['all', 'pos', 'd2c', 'csa', 'wholesale'] as ch (ch)}
						<button
							type="button"
							class="rounded-lg px-2.5 py-1 font-semibold uppercase transition {channelFilter === ch
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'text-muted hover:text-[var(--fg)]'}"
							onclick={() => (channelFilter = ch as 'all' | SalesChannel)}
						>
							{ch}
						</button>
					{/each}
				</div>

				<select
					bind:value={statusFilter}
					class="input-glass rounded-xl px-3 py-1.5 text-xs font-medium"
				>
					<option value="all">All Statuses</option>
					<option value="pending">Pending</option>
					<option value="packed">Packed</option>
					<option value="dispatched">Dispatched</option>
					<option value="delivered">Delivered</option>
					<option value="cancelled">Cancelled</option>
				</select>
			</div>
		</div>

		{#if filteredOrders.length}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead>
						<tr class="border-app text-muted border-b text-[11px] uppercase tracking-wider">
							<th class="pb-2.5 pr-4">Order</th>
							<th class="pb-2.5 pr-4">Channel</th>
							<th class="pb-2.5 pr-4">Customer</th>
							<th class="pb-2.5 pr-4">Items</th>
							<th class="pb-2.5 pr-4">Total</th>
							<th class="pb-2.5 pr-4">Payment</th>
							<th class="pb-2.5 pr-4">Status</th>
							<th class="pb-2.5 text-right">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border)]">
						{#each filteredOrders as order (order.id)}
							{@const customerName = order.customerId
								? (sales.customerById[order.customerId]?.name ?? 'Customer')
								: 'Walk-in'}
							<tr class="hover:bg-[var(--surface-2)]/40">
								<td class="py-3 pr-4">
									<div class="font-mono text-xs font-bold">{order.orderNumber}</div>
									<div class="text-muted text-[11px]">{date(order.orderedAt, lang)}</div>
								</td>
								<td class="py-3 pr-4">
									<span class="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase {CHANNEL_BADGE[order.channel]}">
										{order.channel}
									</span>
								</td>
								<td class="py-3 pr-4 font-medium">{customerName}</td>
								<td class="text-muted py-3 pr-4 text-xs">
									{order.items.length} line{order.items.length === 1 ? '' : 's'}
								</td>
								<td class="py-3 pr-4 font-bold tabular-nums">
									{fmtMoney(order.total, order.currency)}
								</td>
								<td class="py-3 pr-4">
									<div class="flex items-center gap-1.5 text-xs">
										<span>{PAYMENT_LABELS[order.paymentMethod]}</span>
										<span
											class="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase {order.paymentStatus === 'paid'
												? 'bg-[var(--positive)]/15 text-positive'
												: 'bg-amber-500/15 text-amber-400'}"
										>
											{order.paymentStatus}
										</span>
									</div>
								</td>
								<td class="py-3 pr-4">
									<span class="rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase {STATUS_BADGE[order.fulfillmentStatus]}">
										{order.fulfillmentStatus}
									</span>
								</td>
								<td class="py-3 text-right">
									<div class="inline-flex items-center gap-1">
										{#if order.fulfillmentStatus === 'pending'}
											<button
												type="button"
												class="btn-ghost rounded-lg px-2 py-1 text-[11px] font-semibold"
												onclick={() => markPacked(order.id)}
											>
												Pack
											</button>
										{:else if order.fulfillmentStatus === 'packed' || order.fulfillmentStatus === 'dispatched'}
											<button
												type="button"
												class="btn-ghost rounded-lg px-2 py-1 text-[11px] font-semibold"
												onclick={() => markDelivered(order.id)}
											>
												Deliver
											</button>
										{/if}
										{#if order.paymentStatus !== 'paid' && order.fulfillmentStatus !== 'cancelled'}
											<button
												type="button"
												class="rounded-lg bg-[var(--positive)]/15 px-2 py-1 text-[11px] font-semibold text-positive"
												onclick={() => markPaid(order.id)}
											>
												Mark Paid
											</button>
										{/if}
										<button
											type="button"
											class="btn-ghost rounded-lg p-1.5"
											aria-label="View digital receipt"
											onclick={() => openReceipt(order)}
										>
											<Icon name="receipt" size={14} />
										</button>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState
				icon="receipt"
				title="No orders match this filter"
				description="Complete a sale in the Offline Farmstand POS tab to see order history here."
			/>
		{/if}
	</GlassCard>
</div>

<ReceiptModal bind:open={receiptOpen} order={selectedOrder} />
