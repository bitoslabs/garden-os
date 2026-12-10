<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import {
		sales,
		type Customer,
		type CustomerType,
		type PriceTier,
		type HarvestQuality,
		type Unit
	} from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	const lang = $derived(locale());
	const activeCurrency = $derived(settings.state.locale.currency || 'USD');

	const CUSTOMER_TYPES: CustomerType[] = [
		'retail',
		'restaurant',
		'wholesale',
		'csa',
		'exporter',
		'cooperative'
	];
	const PRICE_TIERS: PriceTier[] = ['farmgate', 'retail', 'wholesale', 'export'];
	const UNITS: Unit[] = ['kg', 'g', 'bunch', 'piece', 'liter', 'ton'];
	const QUALITIES: HarvestQuality[] = ['A', 'B', 'C'];

	let typeFilter = $state<'all' | CustomerType>('all');

	const filteredCustomers = $derived(
		typeFilter === 'all'
			? sales.state.customers
			: sales.state.customers.filter((c) => c.customerType === typeFilter)
	);

	function fmtMoney(amount: number, cur = activeCurrency) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	// ---- Customer Modal ----
	let customerModalOpen = $state(false);
	let editingCustomerId = $state<string | null>(null);
	let customerForm = $state({
		name: '',
		customerType: 'restaurant' as CustomerType,
		phone: '',
		email: '',
		address: '',
		deliveryZone: '',
		priceTier: 'wholesale' as PriceTier,
		paymentTermsDays: 15,
		creditLimit: 0,
		notes: ''
	});

	function openCreateCustomer() {
		editingCustomerId = null;
		customerForm = {
			name: '',
			customerType: 'restaurant',
			phone: '',
			email: '',
			address: '',
			deliveryZone: '',
			priceTier: 'wholesale',
			paymentTermsDays: 15,
			creditLimit: 0,
			notes: ''
		};
		customerModalOpen = true;
	}

	function openEditCustomer(c: Customer) {
		editingCustomerId = c.id;
		customerForm = {
			name: c.name,
			customerType: c.customerType,
			phone: c.phone ?? '',
			email: c.email ?? '',
			address: c.address ?? '',
			deliveryZone: c.deliveryZone ?? '',
			priceTier: c.priceTier,
			paymentTermsDays: c.paymentTermsDays,
			creditLimit: c.creditLimit ?? 0,
			notes: c.notes ?? ''
		};
		customerModalOpen = true;
	}

	function saveCustomer() {
		if (!customerForm.name.trim()) {
			ui.warn('Customer name is required');
			return;
		}
		sales.upsertCustomer({
			id: editingCustomerId ?? undefined,
			name: customerForm.name.trim(),
			customerType: customerForm.customerType,
			phone: customerForm.phone.trim() || null,
			email: customerForm.email.trim() || null,
			address: customerForm.address.trim() || null,
			deliveryZone: customerForm.deliveryZone.trim() || null,
			priceTier: customerForm.priceTier,
			paymentTermsDays: Math.max(0, Math.floor(Number(customerForm.paymentTermsDays) || 0)),
			creditLimit: Number(customerForm.creditLimit) > 0 ? Number(customerForm.creditLimit) : null,
			notes: customerForm.notes.trim() || null
		});
		ui.success(editingCustomerId ? 'Buyer updated' : 'Buyer added to CRM');
		customerModalOpen = false;
	}

	// ---- Price Quote Modal ----
	let quoteModalOpen = $state(false);
	let quoteForm = $state({
		cropId: garden.state.crops[0]?.id ?? 'crop_tomato',
		marketName: '',
		grade: 'A' as HarvestQuality,
		pricePerUnit: 0,
		unit: 'kg' as Unit,
		source: 'Field scout',
		notes: ''
	});

	function openCreateQuote() {
		quoteForm = {
			cropId: garden.state.crops[0]?.id ?? 'crop_tomato',
			marketName: '',
			grade: 'A',
			pricePerUnit: 0,
			unit: 'kg',
			source: 'Field scout',
			notes: ''
		};
		quoteModalOpen = true;
	}

	function saveQuote() {
		if (!quoteForm.marketName.trim() || quoteForm.pricePerUnit <= 0) {
			ui.warn('Market name and positive price are required');
			return;
		}
		sales.addPriceQuote({
			cropId: quoteForm.cropId,
			marketName: quoteForm.marketName.trim(),
			grade: quoteForm.grade,
			pricePerUnit: Number(quoteForm.pricePerUnit),
			unit: quoteForm.unit,
			currency: activeCurrency,
			observedAt: new Date().toISOString(),
			source: quoteForm.source.trim() || null,
			notes: quoteForm.notes.trim() || null
		});
		ui.success('Market price quote logged');
		quoteModalOpen = false;
	}

	const cropOptions = $derived.by(() => {
		const map = new Map<string, string>();
		for (const c of garden.state.crops) map.set(c.id, c.name);
		if (!map.size) {
			map.set('crop_tomato', 'Heirloom Tomato');
			map.set('crop_lettuce', 'Butterhead Lettuce');
			map.set('crop_chili', 'Bird-Eye Chili');
		}
		return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
	});
</script>

<div class="space-y-6">
	<!-- Buyer CRM Directory -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="users" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Buyer CRM & Price Tiers</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Manage Retail, Restaurant, Wholesale, CSA, and Exporter buyers with tiered pricing and payment terms.
				</p>
			</div>
			<button
				type="button"
				class="btn-accent flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
				onclick={openCreateCustomer}
			>
				<Icon name="user-plus" size={14} />Add Buyer
			</button>
		</div>

		<div class="mb-4 flex flex-wrap gap-1.5">
			{#each ['all', ...CUSTOMER_TYPES] as ct (ct)}
				<button
					type="button"
					class="rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition {typeFilter === ct
						? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
						: 'bg-[var(--surface-2)] text-muted hover:text-[var(--fg)]'}"
					onclick={() => (typeFilter = ct as 'all' | CustomerType)}
				>
					{ct}
				</button>
			{/each}
		</div>

		{#if filteredCustomers.length}
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
				{#each filteredCustomers as c (c.id)}
					{@const spend = sales.customerSpend(c.id)}
					<div class="border-app rounded-2xl border bg-[var(--surface-2)]/50 p-4">
						<div class="flex items-start justify-between gap-2">
							<div>
								<div class="font-semibold">{c.name}</div>
								<div class="mt-1 flex flex-wrap items-center gap-1.5">
									<span class="rounded bg-[var(--accent)]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent)]">
										{c.customerType}
									</span>
									<span class="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-semibold capitalize">
										{c.priceTier} tier
									</span>
									<span class="text-muted text-[11px]">
										Net-{c.paymentTermsDays}
									</span>
								</div>
							</div>
							<div class="flex items-center gap-1">
								<button
									type="button"
									class="btn-ghost rounded-lg p-1.5"
									aria-label="Edit customer"
									onclick={() => openEditCustomer(c)}
								>
									<Icon name="pencil" size={13} />
								</button>
								<button
									type="button"
									class="btn-ghost hover:text-negative rounded-lg p-1.5"
									aria-label="Delete customer"
									onclick={() => {
										sales.deleteCustomer(c.id);
										ui.info('Buyer removed');
									}}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</div>
						</div>

						<div class="text-muted mt-3 space-y-1 text-xs">
							{#if c.phone}
								<div class="flex items-center gap-1.5">
									<Icon name="phone" size={12} />{c.phone}
								</div>
							{/if}
							{#if c.deliveryZone || c.address}
								<div class="flex items-center gap-1.5">
									<Icon name="map-pin" size={12} />{c.deliveryZone || c.address}
								</div>
							{/if}
						</div>

						<div class="border-app mt-3 flex items-center justify-between border-t pt-2.5 text-xs">
							<span class="text-muted">Lifetime Spend</span>
							<span class="font-bold tabular-nums">{fmtMoney(spend)}</span>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<EmptyState
				icon="users"
				title="No buyers in this category"
				description="Add restaurants, wholesalers, CSA members, or retail regulars to apply automatic price tiers."
			/>
		{/if}
	</GlassCard>

	<!-- Market Price Intelligence & Realized vs Market Benchmark -->
	<div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
		<!-- Realized Farmgate vs Market Average -->
		<GlassCard class="p-5 lg:col-span-5">
			<div class="mb-4 flex items-center justify-between">
				<div>
					<div class="flex items-center gap-2">
						<Icon name="trending-up" size={18} class="text-accent" />
						<h2 class="display-font text-base font-bold">Realized vs. Market Avg</h2>
					</div>
					<p class="text-muted mt-0.5 text-xs">Compare your actual sale prices against regional quotes.</p>
				</div>
			</div>

			{#if sales.marketComparisons.length}
				<div class="space-y-3">
					{#each sales.marketComparisons as row (row.cropId)}
						<div class="border-app rounded-xl border bg-[var(--surface-2)]/50 p-3.5">
							<div class="flex items-center justify-between gap-2">
								<div class="font-semibold text-sm">{row.cropName}</div>
								{#if row.diffPct !== null}
									<span
										class="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums {row.diffPct >= 0
											? 'bg-[var(--positive)]/15 text-positive'
											: 'bg-amber-500/15 text-amber-400'}"
									>
										{row.diffPct >= 0 ? '+' : ''}{row.diffPct}% vs market
									</span>
								{:else}
									<span class="text-muted-2 text-[11px]">No sales yet</span>
								{/if}
							</div>
							<div class="mt-2 grid grid-cols-2 gap-2 text-xs">
								<div>
									<div class="text-muted-2 text-[10px] uppercase">Market Avg ({row.quoteCount})</div>
									<div class="font-bold tabular-nums">
										{fmtMoney(row.marketAvg, row.currency)} / {row.unit}
									</div>
								</div>
								<div>
									<div class="text-muted-2 text-[10px] uppercase">Your Realized Avg</div>
									<div class="font-bold tabular-nums">
										{row.realizedAvg !== null
											? `${fmtMoney(row.realizedAvg, row.currency)} / ${row.unit}`
											: '—'}
									</div>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<p class="text-muted py-6 text-center text-xs">Log market price quotes to compare farmgate margins.</p>
			{/if}
		</GlassCard>

		<!-- Regional Market Price Quotes Log -->
		<GlassCard class="p-5 lg:col-span-7">
			<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
				<div>
					<div class="flex items-center gap-2">
						<Icon name="bar-chart-3" size={18} class="text-accent" />
						<h2 class="display-font text-base font-bold">Regional Market Price Quotes</h2>
					</div>
					<p class="text-muted mt-0.5 text-xs">Track wholesale and farmgate benchmark prices across local markets.</p>
				</div>
				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
					onclick={openCreateQuote}
				>
					<Icon name="plus" size={14} />Log Price Quote
				</button>
			</div>

			{#if sales.state.priceQuotes.length}
				<div class="overflow-x-auto">
					<table class="w-full text-left text-xs">
						<thead>
							<tr class="border-app text-muted border-b text-[10px] uppercase tracking-wider">
								<th class="pb-2 pr-3">Crop</th>
								<th class="pb-2 pr-3">Market</th>
								<th class="pb-2 pr-3">Grade</th>
								<th class="pb-2 pr-3">Price</th>
								<th class="pb-2 pr-3">Date</th>
								<th class="pb-2 text-right"></th>
							</tr>
						</thead>
						<tbody class="divide-y divide-[var(--border)]">
							{#each sales.state.priceQuotes as q (q.id)}
								<tr class="hover:bg-[var(--surface-2)]/40">
									<td class="py-2.5 pr-3 font-semibold">{sales.cropName(q.cropId)}</td>
									<td class="py-2.5 pr-3">
										<div>{q.marketName}</div>
										{#if q.source}
											<div class="text-muted-2 text-[10px]">{q.source}</div>
										{/if}
									</td>
									<td class="py-2.5 pr-3">
										<span class="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-semibold">
											{q.grade ?? '—'}
										</span>
									</td>
									<td class="py-2.5 pr-3 font-bold tabular-nums">
										{fmtMoney(q.pricePerUnit, q.currency)} / {q.unit}
									</td>
									<td class="text-muted py-2.5 pr-3">{date(q.observedAt, lang)}</td>
									<td class="py-2.5 text-right">
										<button
											type="button"
											class="btn-ghost hover:text-negative rounded p-1"
											aria-label="Delete quote"
											onclick={() => sales.deletePriceQuote(q.id)}
										>
											<Icon name="trash-2" size={12} />
										</button>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<EmptyState
					icon="bar-chart-3"
					title="No price quotes logged"
					description="Record regional wholesale or district market prices to benchmark your sales."
				/>
			{/if}
		</GlassCard>
	</div>
</div>

<!-- Add / Edit Customer Modal -->
<Modal bind:open={customerModalOpen} title={editingCustomerId ? 'Edit Buyer' : 'Add Buyer to CRM'}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Buyer / Business Name</span>
			<input
				type="text"
				bind:value={customerForm.name}
				placeholder="e.g., Mekong Fresh Bistro"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Buyer Type</span>
				<select bind:value={customerForm.customerType} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each CUSTOMER_TYPES as ct (ct)}
						<option value={ct}>{ct}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Price Tier</span>
				<select bind:value={customerForm.priceTier} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each PRICE_TIERS as pt (pt)}
						<option value={pt}>{pt}</option>
					{/each}
				</select>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Phone</span>
				<input type="text" bind:value={customerForm.phone} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm" />
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Delivery Zone</span>
				<input
					type="text"
					bind:value={customerForm.deliveryZone}
					placeholder="e.g., Central Vientiane"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Payment Terms (Net Days)</span>
				<input
					type="number"
					min="0"
					step="1"
					bind:value={customerForm.paymentTermsDays}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Credit Limit ({activeCurrency})</span>
				<input
					type="number"
					min="0"
					step="10"
					bind:value={customerForm.creditLimit}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
		</div>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Notes</span>
			<input
				type="text"
				bind:value={customerForm.notes}
				placeholder="Delivery window, packaging preference..."
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (customerModalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveCustomer}>
				Save Buyer
			</button>
		</div>
	{/snippet}
</Modal>

<!-- Log Price Quote Modal -->
<Modal bind:open={quoteModalOpen} title="Log Market Price Quote">
	<div class="space-y-4">
		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Crop</span>
				<select bind:value={quoteForm.cropId} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each cropOptions as c (c.id)}
						<option value={c.id}>{c.name}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Grade</span>
				<select bind:value={quoteForm.grade} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each QUALITIES as q (q)}
						<option value={q}>Grade {q}</option>
					{/each}
				</select>
			</label>
		</div>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Market Name</span>
			<input
				type="text"
				bind:value={quoteForm.marketName}
				placeholder="e.g., Vientiane Morning Market / Bangkok Wholesale"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Price ({activeCurrency})</span>
				<input
					type="number"
					min="0"
					step="0.05"
					bind:value={quoteForm.pricePerUnit}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Unit</span>
				<select bind:value={quoteForm.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each UNITS as u (u)}
						<option value={u}>{u}</option>
					{/each}
				</select>
			</label>
		</div>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Source</span>
			<input
				type="text"
				bind:value={quoteForm.source}
				placeholder="e.g., Wholesale board, Nostr feed, Field scout"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (quoteModalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveQuote}>
				Log Quote
			</button>
		</div>
	{/snippet}
</Modal>
