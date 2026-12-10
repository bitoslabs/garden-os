<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ReceiptModal from './ReceiptModal.svelte';
	import { encodeQrMatrix } from './qr';
	import { garden } from '$lib/stores/garden.svelte';
	import {
		sales,
		type ProductSku,
		type PaymentMethod,
		type SalesChannel,
		type SaleOrder,
		type SaleOrderItem
	} from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	interface CartLine {
		skuId: string;
		qty: number;
		actualWeight: number | null;
		lotId: string | null;
	}

	const lang = $derived(locale());
	const activeCurrency = $derived(settings.state.locale.currency || 'USD');

	// ---- POS State ----
	let searchQuery = $state('');
	let onlyInStock = $state(true);
	let cart = $state<CartLine[]>([]);
	let selectedCustomerId = $state<string>('');
	let categoryFilter = $state<'all' | 'produce' | 'livestock' | 'weight'>('all');
	let channel = $state<SalesChannel>('pos');
	let paymentMethod = $state<PaymentMethod>('cash');
	let discount = $state<number>(0);
	let cashTendered = $state<number>(0);
	let orderNotes = $state('');

	// Receipt preview modal
	let receiptOpen = $state(false);
	let lastOrder = $state<SaleOrder | null>(null);
	let lastCashTendered = $state<number | null>(null);
	let showPaymentQr = $state(false);

	const isQrPayment = $derived(
		paymentMethod === 'lao_qr' || paymentMethod === 'promptpay' || paymentMethod === 'lightning'
	);

	const paymentQrMatrix = $derived.by(() => {
		if (!showPaymentQr) return null;
		const payload = JSON.stringify({
			method: paymentMethod,
			farm: garden.state.farm.name || 'GardenOS Farm',
			amount: Number(total.toFixed(2)),
			currency: activeCurrency,
			items: cart.length
		});
		return encodeQrMatrix(payload);
	});

	const PAYMENT_METHODS: { id: PaymentMethod; label: string; icon: string }[] = [
		{ id: 'cash', label: 'Cash', icon: 'banknote' },
		{ id: 'lao_qr', label: 'LaoQR', icon: 'qr-code' },
		{ id: 'promptpay', label: 'PromptPay', icon: 'scan-line' },
		{ id: 'bank_transfer', label: 'Bank', icon: 'landmark' },
		{ id: 'lightning', label: 'Lightning', icon: 'zap' },
		{ id: 'card', label: 'Card', icon: 'credit-card' },
		{ id: 'credit', label: 'Net-30', icon: 'file-text' }
	];

	const CHANNELS: { id: SalesChannel; label: string }[] = [
		{ id: 'pos', label: 'POS' },
		{ id: 'd2c', label: 'D2C' },
		{ id: 'csa', label: 'CSA' },
		{ id: 'wholesale', label: 'Wholesale' }
	];

	const selectedCustomer = $derived(
		selectedCustomerId ? (sales.customerById[selectedCustomerId] ?? null) : null
	);

	const useWholesalePricing = $derived(
		selectedCustomer?.priceTier === 'wholesale' ||
			selectedCustomer?.priceTier === 'export' ||
			channel === 'wholesale'
	);

	function effectivePrice(sku: ProductSku): number {
		if (useWholesalePricing && sku.wholesalePrice !== null && sku.wholesalePrice > 0) {
			return sku.wholesalePrice;
		}
		return sku.retailPrice;
	}

	const filteredSkus = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return sales.state.productSkus.filter((s) => {
			if (onlyInStock && s.availableStock <= 0) return false;
			if (categoryFilter === 'produce' && s.livestockProduct) return false;
			if (categoryFilter === 'livestock' && !s.livestockProduct) return false;
			if (categoryFilter === 'weight' && !s.sellByWeight) return false;
			if (!q) return true;
			const crop = sales.cropName(s.cropId).toLowerCase();
			return (
				s.name.toLowerCase().includes(q) ||
				crop.includes(q) ||
				(s.notes ?? '').toLowerCase().includes(q)
			);
		});
	});

	function fmtMoney(amount: number, cur = activeCurrency) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	function addToCart(sku: ProductSku) {
		if (sku.availableStock <= 0) {
			ui.warn(`${sku.name} is out of stock`);
			return;
		}
		const existing = cart.find((c) => c.skuId === sku.id);
		if (existing) {
			const nextQty = existing.qty + 1;
			if (!sku.sellByWeight && nextQty > sku.availableStock) {
				ui.warn(`Only ${sku.availableStock} ${sku.unit} available`);
				return;
			}
			existing.qty = nextQty;
			if (sku.sellByWeight && existing.actualWeight !== null) {
				existing.actualWeight = Math.round((existing.actualWeight + 1) * 100) / 100;
			}
		} else {
			const firstLot = sku.linkedLotIds?.[0] ?? null;
			cart.push({
				skuId: sku.id,
				qty: 1,
				actualWeight: sku.sellByWeight ? Math.min(1, sku.availableStock) : null,
				lotId: firstLot
			});
		}
	}

	function removeCartLine(skuId: string) {
		cart = cart.filter((c) => c.skuId !== skuId);
	}

	function stepQty(line: CartLine, delta: number) {
		const sku = sales.skuById[line.skuId];
		if (!sku) return;
		const next = Math.round((line.qty + delta) * 100) / 100;
		if (next <= 0) {
			removeCartLine(line.skuId);
			return;
		}
		if (!sku.sellByWeight && next > sku.availableStock) {
			ui.warn(`Max stock: ${sku.availableStock} ${sku.unit}`);
			return;
		}
		line.qty = next;
	}

	const pricedLines = $derived.by(() => {
		return cart
			.map((line) => {
				const sku = sales.skuById[line.skuId];
				if (!sku) return null;
				const unitPrice = effectivePrice(sku);
				const billableQty = sku.sellByWeight ? (line.actualWeight ?? line.qty) : line.qty;
				const lineTotal = Math.round(billableQty * unitPrice * 100) / 100;
				return { line, sku, unitPrice, billableQty, lineTotal };
			})
			.filter((x): x is NonNullable<typeof x> => x !== null);
	});

	const subtotal = $derived(
		Math.round(pricedLines.reduce((sum, x) => sum + x.lineTotal, 0) * 100) / 100
	);
	const total = $derived(Math.max(0, Math.round((subtotal - (discount || 0)) * 100) / 100));
	const changeDue = $derived(
		paymentMethod === 'cash' && cashTendered > total
			? Math.round((cashTendered - total) * 100) / 100
			: 0
	);

	const quickTenderAmounts = $derived.by(() => {
		if (total <= 0) return [];
		const base = activeCurrency === 'LAK' ? [50_000, 100_000, 200_000, 500_000] : [10, 20, 50, 100];
		const exact = Math.ceil(total);
		const set = new Set<number>([exact, ...base.filter((b) => b >= total)]);
		return Array.from(set).sort((a, b) => a - b).slice(0, 4);
	});

	function completeSale() {
		if (!pricedLines.length) {
			ui.warn('Add at least one item to the cart');
			return;
		}
		const items: SaleOrderItem[] = pricedLines.map(({ line, unitPrice, lineTotal }) => ({
			skuId: line.skuId,
			lotId: line.lotId,
			qty: line.qty,
			actualWeight: line.actualWeight,
			unitPrice,
			lineTotal
		}));

		const isCredit = paymentMethod === 'credit';
		const res = sales.createSaleOrder({
			channel,
			customerId: selectedCustomerId || null,
			items,
			discount: discount || 0,
			tax: 0,
			currency: activeCurrency,
			paymentMethod,
			paymentStatus: isCredit ? 'pending' : 'paid',
			fulfillmentStatus: channel === 'pos' ? 'delivered' : 'pending',
			notes: orderNotes.trim() || null,
			generateFinance: !isCredit
		});

		if (!res.ok) {
			ui.error('Checkout failed', res.error);
			return;
		}

		lastOrder = res.order;
		lastCashTendered = paymentMethod === 'cash' && cashTendered > 0 ? cashTendered : null;
		receiptOpen = true;
		cart = [];
		discount = 0;
		cashTendered = 0;
		orderNotes = '';
		ui.success(`Order ${res.order.orderNumber} completed`);
	}
</script>

<div class="grid grid-cols-1 gap-5 pb-24 lg:grid-cols-12">
	<!-- Left: Product SKU Grid -->
	<div class="space-y-4 lg:col-span-7 xl:col-span-8">
		<GlassCard class="space-y-3 p-4">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="relative min-w-[200px] flex-1">
					<Icon
						name="search"
						size={15}
						class="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
					/>
					<input
						type="text"
						bind:value={searchQuery}
						placeholder="Search produce SKUs, crops, or notes..."
						class="input-glass w-full rounded-xl py-2 pr-3 pl-9 text-sm"
					/>
				</div>
				<div class="flex items-center gap-3">
					<label class="text-muted flex cursor-pointer items-center gap-2 text-xs font-medium">
						<input type="checkbox" bind:checked={onlyInStock} class="accent-[var(--accent)]" />
						In stock only
					</label>
					<span
						class="rounded-full bg-[var(--positive)]/15 px-2.5 py-1 text-[11px] font-semibold text-positive"
					>
						Offline Ready
					</span>
				</div>
			</div>

			<!-- Quick Category Filter Pills -->
			<div class="flex flex-wrap items-center gap-1.5">
				{#each [
					{ id: 'all', label: 'All SKUs' },
					{ id: 'produce', label: 'Produce' },
					{ id: 'livestock', label: 'Eggs & Livestock' },
					{ id: 'weight', label: 'Catch-Weight' }
				] as const as cat (cat.id)}
					<button
						type="button"
						onclick={() => (categoryFilter = cat.id)}
						class="rounded-full px-3 py-1 text-[11px] font-semibold transition {categoryFilter ===
						cat.id
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'bg-[var(--surface-2)] text-muted hover:text-[var(--fg)]'}"
					>
						{cat.label}
					</button>
				{/each}
			</div>
		</GlassCard>

		{#if filteredSkus.length}
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{#each filteredSkus as sku (sku.id)}
					{@const inCart = cart.find((c) => c.skuId === sku.id)}
					{@const price = effectivePrice(sku)}
					{@const primaryLot = sku.linkedLotIds?.[0] ? sales.lotById[sku.linkedLotIds[0]] : null}
					<button
						type="button"
						class="glass stat-card group relative flex h-full flex-col justify-between rounded-2xl p-4 text-left transition {inCart
							? 'ring-2 ring-[var(--accent)]'
							: ''}"
						onclick={() => addToCart(sku)}
					>
						<div>
							<div class="mb-2 flex items-start justify-between gap-2">
								<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]">
									<Icon name={sku.livestockProduct ? 'egg' : 'sprout'} size={17} />
								</div>
								<div class="flex flex-wrap justify-end gap-1">
									{#if sku.sellByWeight}
										<span class="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400">
											Catch-Weight
										</span>
									{/if}
									<span
										class="rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums {sku.availableStock <= 5
											? 'bg-amber-500/15 text-amber-400'
											: 'bg-[var(--surface-2)] text-muted'}"
									>
										{sku.availableStock} {sku.unit}
									</span>
								</div>
							</div>

							<div class="font-semibold leading-snug">{sku.name}</div>
							<div class="text-muted mt-0.5 text-xs">
								{sku.cropId ? sales.cropName(sku.cropId) : (sku.livestockProduct ?? 'Farm Product')}
							</div>

							{#if primaryLot}
								<div class="mt-2 inline-flex items-center gap-1 rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-muted">
									<Icon name="qr-code" size={10} />
									{primaryLot.lotCode}
								</div>
							{/if}
						</div>

						<div class="border-app mt-auto flex items-end justify-between border-t pt-3">
							<div>
								<div class="display-font text-lg font-bold tabular-nums">
									{fmtMoney(price, sku.currency)}
								</div>
								<div class="text-muted-2 text-[10px]">
									per {sku.unit}
									{#if useWholesalePricing && sku.wholesalePrice}
										· <span class="text-accent font-semibold">Wholesale</span>
									{/if}
								</div>
							</div>
							<span
								class="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm transition group-hover:scale-105"
							>
								{#if inCart}
									<span class="text-xs font-bold">{inCart.qty}</span>
								{:else}
									<Icon name="plus" size={14} />
								{/if}
							</span>
						</div>
					</button>
				{/each}
			</div>
		{:else}
			<GlassCard class="p-8">
				<EmptyState
					icon="store"
					title="No matching SKUs"
					description="Adjust your search filter or create a new Product SKU in the Packhouse tab."
				/>
			</GlassCard>
		{/if}
	</div>

	<!-- Right: Cart & Checkout Register -->
	<div id="pos-register-card" class="lg:col-span-5 xl:col-span-4">
		<GlassCard class="sticky top-4 space-y-4 p-5">
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-2">
					<Icon name="shopping-cart" size={17} class="text-accent" />
					<h2 class="display-font text-base font-bold">Farmstand Register</h2>
					<span
						class="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold text-muted tabular-nums"
					>
						{pricedLines.length}
					</span>
				</div>
				{#if cart.length}
					<button
						type="button"
						class="text-muted hover:text-negative text-xs font-medium"
						onclick={() => (cart = [])}
					>
						Clear
					</button>
				{/if}
			</div>

			<!-- Customer & Channel -->
			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
				<label class="block">
					<span class="text-muted text-[11px] font-medium uppercase tracking-wider">Customer</span>
					<select
						bind:value={selectedCustomerId}
						class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-sm"
					>
						<option value="">Walk-in Customer (Retail)</option>
						{#each sales.state.customers as c (c.id)}
							<option value={c.id}>
								{c.name} ({c.priceTier} · Net-{c.paymentTermsDays})
							</option>
						{/each}
					</select>
				</label>

				<div>
					<span class="text-muted text-[11px] font-medium uppercase tracking-wider">Channel</span>
					<div class="mt-1 grid grid-cols-4 gap-1.5">
						{#each CHANNELS as ch (ch.id)}
							<button
								type="button"
								class="rounded-lg px-2 py-1.5 text-xs font-semibold transition {channel === ch.id
									? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
									: 'bg-[var(--surface-2)] text-muted hover:text-[var(--fg)]'}"
								onclick={() => (channel = ch.id)}
							>
								{ch.label}
							</button>
						{/each}
					</div>
				</div>
			</div>

			<!-- Cart Lines -->
			<div class="border-app max-h-[260px] space-y-2.5 overflow-y-auto border-y py-3">
				{#if pricedLines.length}
					{#each pricedLines as { line, sku, unitPrice, lineTotal } (line.skuId)}
						<div class="rounded-xl bg-[var(--surface-2)]/70 p-2.5">
							<div class="flex items-start justify-between gap-2">
								<div class="min-w-0">
									<div class="truncate text-sm font-semibold">{sku.name}</div>
									<div class="text-muted text-[11px]">
										{fmtMoney(unitPrice, sku.currency)} / {sku.unit}
									</div>
								</div>
								<button
									type="button"
									class="text-muted hover:text-negative p-1"
									aria-label="Remove item"
									onclick={() => removeCartLine(line.skuId)}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</div>

							<div class="mt-2 flex flex-wrap items-center justify-between gap-2">
								{#if sku.sellByWeight}
									<div class="flex flex-wrap items-center gap-1.5 text-xs">
										<Icon name="scale" size={13} class="text-sky-400" />
										<input
											type="number"
											min="0.05"
											step="0.05"
											max={sku.availableStock}
											bind:value={line.actualWeight}
											aria-label="Scale weight"
											class="input-glass w-18 rounded-lg px-2 py-1 text-right text-xs font-semibold tabular-nums"
										/>
										<button
											type="button"
											onclick={() =>
												(line.actualWeight = Number(
													Math.min(sku.availableStock, (line.actualWeight || 0) + 0.5).toFixed(2)
												))}
											class="bg-surface-3 hover:text-accent rounded-md px-1.5 py-1 text-[10px] font-bold"
										>
											+0.5
										</button>
										<button
											type="button"
											onclick={() =>
												(line.actualWeight = Number(
													Math.min(sku.availableStock, (line.actualWeight || 0) + 1).toFixed(2)
												))}
											class="bg-surface-3 hover:text-accent rounded-md px-1.5 py-1 text-[10px] font-bold"
										>
											+1
										</button>
									</div>
								{:else}
									<div class="flex items-center gap-1.5">
										<button
											type="button"
											class="bg-surface-3 flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold"
											onclick={() => stepQty(line, -1)}
										>
											-
										</button>
										<span class="w-8 text-center text-xs font-semibold tabular-nums">{line.qty}</span>
										<button
											type="button"
											class="bg-surface-3 flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold"
											onclick={() => stepQty(line, 1)}
										>
											+
										</button>
									</div>
								{/if}

								<div class="text-sm font-bold tabular-nums">
									{fmtMoney(lineTotal, activeCurrency)}
								</div>
							</div>
						</div>
					{/each}
				{:else}
					<div class="text-muted py-4 text-center text-xs">
						Tap any produce SKU on the left to add to the register.
					</div>
				{/if}
			</div>

			<!-- Compact Inline Pill Payment Method Selector (zero orphan rows, keeps Checkout visible) -->
			<div>
				<span class="text-muted text-[11px] font-medium uppercase tracking-wider">Payment Method</span>
				<div class="mt-1.5 flex flex-wrap gap-1.5">
					{#each PAYMENT_METHODS as pm (pm.id)}
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition {paymentMethod ===
							pm.id
								? 'border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--accent)]'
								: 'border-app bg-[var(--surface-2)]/60 text-muted hover:text-[var(--fg)]'}"
							onclick={() => (paymentMethod = pm.id)}
						>
							<Icon name={pm.icon} size={13} />
							<span>{pm.label}</span>
						</button>
					{/each}
				</div>
				{#if isQrPayment && cart.length > 0}
					<button
						type="button"
						onclick={() => (showPaymentQr = true)}
						class="border-accent/40 bg-accent-dim/50 text-accent mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition hover:opacity-90"
					>
						<Icon name="qr-code" size={14} />
						Show Customer Scan QR ({fmtMoney(total, activeCurrency)})
					</button>
				{/if}
			</div>

			<!-- Discount & Cash Change Calculator -->
			<div class="space-y-2.5">
				<div class="flex items-center justify-between gap-2 text-xs">
					<span class="text-muted">Discount ({activeCurrency})</span>
					<input
						type="number"
						min="0"
						step="0.5"
						bind:value={discount}
						class="input-glass w-28 rounded-lg px-2.5 py-1 text-right text-xs tabular-nums"
					/>
				</div>

				{#if paymentMethod === 'cash' && total > 0}
					<div class="rounded-xl bg-[var(--surface-2)]/70 p-3 space-y-2">
						<div class="flex items-center justify-between gap-2 text-xs">
							<span class="text-muted font-medium">Cash Received</span>
							<input
								type="number"
								min="0"
								step="1"
								bind:value={cashTendered}
								placeholder={String(total)}
								class="input-glass w-28 rounded-lg px-2.5 py-1 text-right text-xs font-semibold tabular-nums"
							/>
						</div>
						{#if quickTenderAmounts.length}
							<div class="flex flex-wrap gap-1.5">
								{#each quickTenderAmounts as amt (amt)}
									<button
										type="button"
										class="rounded-md bg-[var(--surface-3)] px-2 py-1 text-[11px] font-semibold tabular-nums hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]"
										onclick={() => (cashTendered = amt)}
									>
										{fmtMoney(amt)}
									</button>
								{/each}
							</div>
						{/if}
						<div class="flex items-center justify-between pt-1 text-xs font-semibold">
							<span class="text-muted">Change Due</span>
							<span class="text-positive tabular-nums">{fmtMoney(changeDue)}</span>
						</div>
					</div>
				{/if}

				<input
					type="text"
					bind:value={orderNotes}
					placeholder="Optional receipt note (e.g., bag swap, pickup)..."
					class="input-glass w-full rounded-xl px-3 py-2 text-xs"
				/>
			</div>

			<!-- Total & Checkout CTA -->
			<div class="border-app space-y-3 border-t pt-3">
				<div class="flex items-baseline justify-between">
					<span class="text-muted text-sm font-medium">Total Due</span>
					<span class="display-font text-2xl font-bold tabular-nums">{fmtMoney(total)}</span>
				</div>

				<button
					type="button"
					disabled={!pricedLines.length}
					class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
					onclick={completeSale}
				>
					<Icon name="check-circle-2" size={16} />
					{paymentMethod === 'credit' ? 'Create Credit Invoice' : 'Complete Sale & Print Receipt'}
				</button>
			</div>
		</GlassCard>
	</div>
</div>

<!-- Mobile/Tablet Sticky Cart Bar (avoids bottom-right QuickLog/Ask AI dock) -->
{#if pricedLines.length > 0}
	<div class="fixed bottom-4 left-3 z-30 lg:hidden">
		<button
			type="button"
			onclick={() =>
				document.getElementById('pos-register-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
			class="btn-accent flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-semibold shadow-lg"
		>
			<span class="flex h-5 min-w-5 items-center justify-center rounded-full bg-black/20 px-1.5 text-[10px] font-bold tabular-nums">
				{pricedLines.length}
			</span>
			<span class="tabular-nums">{fmtMoney(total, activeCurrency)}</span>
			<span class="opacity-85">Checkout</span>
			<Icon name="arrow-down" size={13} />
		</button>
	</div>
{/if}

<ReceiptModal bind:open={receiptOpen} order={lastOrder} cashTendered={lastCashTendered} />

{#if showPaymentQr && paymentQrMatrix}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
	>
		<div
			class="border-app w-full max-w-xs space-y-4 rounded-2xl border bg-[var(--bg)] p-6 text-center shadow-2xl"
		>
			<div class="flex items-center justify-between">
				<span class="text-xs font-semibold tracking-wider text-[var(--accent)] uppercase">
					{paymentMethod.replace('_', ' ')}
				</span>
				<button
					type="button"
					onclick={() => (showPaymentQr = false)}
					class="text-muted hover:text-fg rounded-lg p-1"
				>
					<Icon name="x" size={16} />
				</button>
			</div>
			<div>
				<div class="text-sm font-semibold">{garden.state.farm.name || 'GardenOS Farm'}</div>
				<div class="display-font mt-1 text-2xl font-bold text-[var(--accent)]">
					{fmtMoney(total, activeCurrency)}
				</div>
			</div>
			<div class="mx-auto inline-block rounded-2xl bg-white p-3 shadow-inner">
				<svg
					viewBox={`0 0 ${paymentQrMatrix.size} ${paymentQrMatrix.size}`}
					class="h-48 w-48"
					shape-rendering="crispEdges"
				>
					{#each paymentQrMatrix.modules as row, r (r)}
						{#each row as dark, c (c)}
							{#if dark}
								<rect x={c} y={r} width="1" height="1" fill="#09090b" />
							{/if}
						{/each}
					{/each}
				</svg>
			</div>
			<p class="text-muted text-[11px]">Ask customer to scan QR, then tap Complete Sale.</p>
			<button
				type="button"
				onclick={() => (showPaymentQr = false)}
				class="btn-accent w-full rounded-xl py-2.5 text-sm font-semibold"
			>
				Done
			</button>
		</div>
	</div>
{/if}
