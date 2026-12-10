<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import QrPassportModal from './QrPassportModal.svelte';
	import TraceReportModal from './TraceReportModal.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import {
		sales,
		generateLotCode,
		type HarvestLot,
		type ProductSku,
		type Unit,
		type HarvestQuality,
		type ProductType
	} from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	const lang = $derived(locale());
	const activeCurrency = $derived(settings.state.locale.currency || 'USD');

	const UNITS: Unit[] = ['kg', 'g', 'bunch', 'piece', 'liter', 'ml', 'ton'];
	const QUALITIES: HarvestQuality[] = ['A', 'B', 'C'];
	const LIVESTOCK_PRODUCTS: { value: '' | ProductType; label: string }[] = [
		{ value: '', label: 'Crop / Produce' },
		{ value: 'eggs', label: 'Eggs' },
		{ value: 'milk', label: 'Milk / Dairy' },
		{ value: 'meat', label: 'Meat' },
		{ value: 'wool', label: 'Wool / Fiber' },
		{ value: 'other', label: 'Other Farm Product' }
	];

	function fmtMoney(amount: number, cur = activeCurrency) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	// ---- Create / Edit SKU Modal ----
	let skuModalOpen = $state(false);
	let editingSkuId = $state<string | null>(null);
	let skuForm = $state({
		name: '',
		cropId: '',
		livestockProduct: '' as '' | ProductType,
		unit: 'kg' as Unit,
		sellByWeight: true,
		retailPrice: 0,
		wholesalePrice: 0,
		availableStock: 0,
		published: true,
		notes: ''
	});

	function openCreateSku() {
		editingSkuId = null;
		skuForm = {
			name: '',
			cropId: garden.state.crops[0]?.id ?? '',
			livestockProduct: '',
			unit: 'kg',
			sellByWeight: true,
			retailPrice: 0,
			wholesalePrice: 0,
			availableStock: 0,
			published: true,
			notes: ''
		};
		skuModalOpen = true;
	}

	function openEditSku(sku: ProductSku) {
		editingSkuId = sku.id;
		skuForm = {
			name: sku.name,
			cropId: sku.cropId ?? '',
			livestockProduct: sku.livestockProduct ?? '',
			unit: sku.unit,
			sellByWeight: sku.sellByWeight,
			retailPrice: sku.retailPrice,
			wholesalePrice: sku.wholesalePrice ?? 0,
			availableStock: sku.availableStock,
			published: sku.published,
			notes: sku.notes ?? ''
		};
		skuModalOpen = true;
	}

	function saveSku() {
		if (!skuForm.name.trim()) {
			ui.warn('SKU name is required');
			return;
		}
		const existing = editingSkuId ? sales.skuById[editingSkuId] : null;
		sales.upsertSku({
			id: editingSkuId ?? undefined,
			name: skuForm.name.trim(),
			cropId: skuForm.livestockProduct ? null : skuForm.cropId || null,
			livestockProduct: skuForm.livestockProduct || null,
			unit: skuForm.unit,
			sellByWeight: skuForm.sellByWeight,
			retailPrice: Number(skuForm.retailPrice) || 0,
			wholesalePrice: Number(skuForm.wholesalePrice) > 0 ? Number(skuForm.wholesalePrice) : null,
			currency: activeCurrency,
			availableStock: Math.max(0, Number(skuForm.availableStock) || 0),
			linkedLotIds: existing?.linkedLotIds ?? [],
			published: skuForm.published,
			notes: skuForm.notes.trim() || null
		});
		ui.success(editingSkuId ? 'SKU updated' : 'Product SKU created');
		skuModalOpen = false;
	}

	// ---- Mint Harvest Lot Modal ----
	let lotModalOpen = $state(false);
	let lotForm = $state({
		harvestId: '',
		cropId: '',
		plotId: '',
		lotCode: '',
		initialQty: 25,
		unit: 'kg' as Unit,
		quality: 'A' as HarvestQuality,
		storageLocation: 'Cold Room A',
		phiVerified: true,
		expiresAt: '',
		notes: ''
	});

	function openMintLot() {
		const firstHarvest = garden.state.harvests[0];
		const cropId = firstHarvest?.cropId ?? garden.state.crops[0]?.id ?? 'crop_tomato';
		const plotId = firstHarvest?.plotId ?? garden.state.plots[0]?.id ?? 'plot_1';
		const exp = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
		lotForm = {
			harvestId: firstHarvest?.id ?? '',
			cropId,
			plotId,
			lotCode: generateLotCode(sales.cropName(cropId), sales.plotName(plotId)),
			initialQty: firstHarvest?.quantity ?? 25,
			unit: (firstHarvest?.unit as Unit) ?? 'kg',
			quality: (firstHarvest?.quality as HarvestQuality) ?? 'A',
			storageLocation: 'Cold Room A',
			phiVerified: true,
			expiresAt: exp,
			notes: ''
		};
		lotModalOpen = true;
	}

	function onSelectHarvest(harvestId: string) {
		lotForm.harvestId = harvestId;
		const h = garden.state.harvests.find((x) => x.id === harvestId);
		if (h) {
			lotForm.cropId = h.cropId;
			lotForm.plotId = h.plotId;
			lotForm.initialQty = h.quantity;
			lotForm.unit = h.unit as Unit;
			lotForm.quality = h.quality as HarvestQuality;
			lotForm.lotCode = generateLotCode(sales.cropName(h.cropId), sales.plotName(h.plotId));
		}
	}

	function saveLot() {
		if (!lotForm.lotCode.trim() || lotForm.initialQty <= 0) {
			ui.warn('Lot code and positive initial quantity are required');
			return;
		}
		sales.createHarvestLot({
			lotCode: lotForm.lotCode.trim(),
			harvestId: lotForm.harvestId || `hv_${Date.now().toString(36)}`,
			cropId: lotForm.cropId || 'crop_tomato',
			plotId: lotForm.plotId || 'plot_1',
			initialQty: Number(lotForm.initialQty),
			unit: lotForm.unit,
			quality: lotForm.quality,
			harvestedAt: new Date().toISOString(),
			expiresAt: lotForm.expiresAt ? new Date(lotForm.expiresAt).toISOString() : null,
			phiVerified: lotForm.phiVerified,
			storageLocation: lotForm.storageLocation.trim() || null,
			notes: lotForm.notes.trim() || null
		});
		ui.success(`Minted lot ${lotForm.lotCode}`);
		lotModalOpen = false;
	}

	// ---- QR Passport & 24h Trace Modals ----
	let passportOpen = $state(false);
	let passportLot = $state<HarvestLot | null>(null);
	let traceOpen = $state(false);
	let traceLotId = $state<string | null>(null);

	function openPassport(lot: HarvestLot) {
		passportLot = lot;
		passportOpen = true;
	}

	function openTrace(lotId: string) {
		traceLotId = lotId;
		traceOpen = true;
	}

	// ---- Cold Chain Quick-Log Form ----
	let ccForm = $state({
		storageLocation: 'Cold Room A · Rack 2',
		lotId: '',
		tempC: 4.5,
		maxTempC: 8.0,
		humidityPct: 88,
		notes: ''
	});

	function submitColdChain() {
		if (!ccForm.storageLocation.trim()) {
			ui.warn('Storage location is required');
			return;
		}
		const log = sales.logColdChain({
			storageLocation: ccForm.storageLocation.trim(),
			lotId: ccForm.lotId || null,
			tempC: Number(ccForm.tempC),
			maxTempC: Number(ccForm.maxTempC),
			humidityPct: Number.isFinite(Number(ccForm.humidityPct)) ? Number(ccForm.humidityPct) : null,
			notes: ccForm.notes.trim() || null
		});
		if (log.alertTriggered) {
			ui.warn(
				'Cold-Chain Break Alert',
				`${log.storageLocation} recorded ${log.tempC}°C (max safe ${log.maxTempC}°C)`
			);
		} else {
			ui.success(`Cold-chain check logged (${log.tempC}°C)`);
		}
		ccForm.notes = '';
	}

	// ---- Pack Harvest Lot Modal ----
	let packModalOpen = $state(false);
	let packingLot = $state<HarvestLot | null>(null);
	let packForm = $state({
		skuId: '',
		packedQty: 0,
		shrinkageQty: 0
	});

	function openPackLot(lot: HarvestLot) {
		packingLot = lot;
		const matchingSku =
			sales.state.productSkus.find((s) => s.cropId === lot.cropId) ?? sales.state.productSkus[0];
		packForm = {
			skuId: matchingSku?.id ?? '',
			packedQty: Math.max(0, Math.round(lot.remainingQty * 0.9 * 10) / 10),
			shrinkageQty: Math.max(0, Math.round(lot.remainingQty * 0.1 * 10) / 10)
		};
		packModalOpen = true;
	}

	function submitPackLot() {
		if (!packingLot) return;
		const res = sales.packHarvestLot({
			lotId: packingLot.id,
			skuId: packForm.skuId,
			packedQty: Number(packForm.packedQty) || 0,
			shrinkageQty: Number(packForm.shrinkageQty) || 0
		});
		if (!res.ok) {
			ui.error('Packhouse error', res.error);
			return;
		}
		ui.success(`Packed ${packForm.packedQty} ${packingLot.unit} into SKU stock`);
		packModalOpen = false;
	}
</script>

<div class="space-y-6">
	<!-- Section 1: Harvest Lots & Shrinkage Tracking -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="package-check" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Harvest Lots & Packhouse Traceability</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Mint traceable lot codes from field harvests, pack into sellable SKUs, and track post-harvest shrinkage ({sales.avgShrinkagePct}% avg).
				</p>
			</div>
			<button
				type="button"
				class="btn-accent flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
				onclick={openMintLot}
			>
				<Icon name="plus" size={14} />Mint Harvest Lot
			</button>
		</div>

		{#if sales.state.harvestLots.length}
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
				{#each sales.state.harvestLots as lot (lot.id)}
					{@const packedPct = lot.initialQty > 0 ? Math.round((lot.packedQty / lot.initialQty) * 100) : 0}
					{@const shrinkPct = lot.initialQty > 0 ? Math.round((lot.shrinkageQty / lot.initialQty) * 1000) / 10 : 0}
					<div class="border-app rounded-2xl border bg-[var(--surface-2)]/50 p-4">
						<div class="flex items-start justify-between gap-2">
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-mono text-xs font-bold text-[var(--accent)]">{lot.lotCode}</span>
									<span class="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-bold">
										Grade {lot.quality}
									</span>
									{#if lot.phiVerified}
										<span class="inline-flex items-center gap-1 rounded bg-[var(--positive)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-positive">
											<Icon name="shield-check" size={10} />PHI Clean
										</span>
									{/if}
								</div>
								<div class="mt-1 font-semibold">
									{sales.cropName(lot.cropId)} · <span class="text-muted text-xs font-normal">{sales.plotName(lot.plotId)}</span>
								</div>
								<div class="text-muted mt-0.5 text-[11px]">
									Harvested {date(lot.harvestedAt, lang)}
									{#if lot.storageLocation}· {lot.storageLocation}{/if}
								</div>
							</div>

							<div class="flex shrink-0 flex-wrap items-center gap-1.5">
								<button
									type="button"
									class="btn-ghost flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold"
									onclick={() => openTrace(lot.id)}
								>
									<Icon name="shield-alert" size={13} />24h Trace
								</button>
								<button
									type="button"
									class="btn-ghost flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold"
									onclick={() => openPassport(lot)}
								>
									<Icon name="qr-code" size={13} />QR Passport
								</button>
								<button
									type="button"
									disabled={lot.remainingQty <= 0 || !sales.state.productSkus.length}
									class="btn-ghost flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
									onclick={() => openPackLot(lot)}
								>
									<Icon name="box" size={13} />Pack
								</button>
							</div>
						</div>

						<!-- Progress bar: Packed + Shrinkage vs Initial -->
						<div class="mt-3">
							<div class="mb-1 flex justify-between text-[11px]">
								<span class="text-muted">
									Packed <strong class="text-[var(--fg)] tabular-nums">{lot.packedQty}</strong> / {lot.initialQty} {lot.unit}
								</span>
								<span class="tabular-nums {shrinkPct > 10 ? 'text-negative font-semibold' : 'text-muted'}">
									Shrinkage: {lot.shrinkageQty} {lot.unit} ({shrinkPct}%)
								</span>
							</div>
							<div class="bg-surface-3 flex h-2 overflow-hidden rounded-full">
								<div class="bg-[var(--accent)] h-full" style="width: {packedPct}%"></div>
								<div class="bg-amber-500 h-full" style="width: {shrinkPct}%"></div>
							</div>
							<div class="text-muted mt-1 flex justify-between text-[11px]">
								<span>Remaining unpackaged: <strong class="text-[var(--fg)] tabular-nums">{lot.remainingQty} {lot.unit}</strong></span>
								{#if lot.expiresAt}
									<span>Best by {date(lot.expiresAt, lang)}</span>
								{/if}
							</div>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<EmptyState
				icon="package"
				title="No harvest lots yet"
				description="Mint a Harvest Lot from your farm harvests to track lot codes, packing, and shrinkage."
			/>
		{/if}
	</GlassCard>

	<!-- Section 2: Cold Chain Monitor -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="thermometer" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Cold Chain & Storage Monitor</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Log cold-room temperatures & humidity against safe thresholds; temperature breaks auto-flag FSMA 204 lot traceability reports.
				</p>
			</div>
			{#if sales.coldChainBreakLogs.length}
				<span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--negative)]/15 px-3 py-1 text-xs font-bold text-negative">
					<Icon name="alert-triangle" size={13} />
					{sales.coldChainBreakLogs.length} Cold-Chain Break{sales.coldChainBreakLogs.length === 1 ? '' : 's'}
				</span>
			{:else}
				<span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--positive)]/15 px-3 py-1 text-xs font-semibold text-positive">
					<Icon name="check-circle-2" size={13} />All Cold Rooms Safe
				</span>
			{/if}
		</div>

		{#if sales.coldChainBreakLogs.length}
			<div class="mb-4 rounded-2xl border border-[var(--negative)]/40 bg-[var(--negative)]/10 p-3.5 text-xs">
				<div class="font-bold text-negative flex items-center gap-1.5">
					<Icon name="alert-octagon" size={15} />
					Active Cold-Chain Temperature Break Alert
				</div>
				<div class="mt-1 space-y-1">
					{#each sales.coldChainBreakLogs.slice(0, 3) as brk (brk.id)}
						<div class="flex flex-wrap items-center justify-between gap-2">
							<span>
								<strong>{brk.storageLocation}</strong>
								{#if brk.lotId && sales.lotById[brk.lotId]}
									· <span class="font-mono">{sales.lotById[brk.lotId].lotCode}</span>
								{/if}
							</span>
							<span class="font-bold tabular-nums text-negative">
								{brk.tempC}°C exceeded max {brk.maxTempC}°C ({date(brk.recordedAt, lang)})
							</span>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Quick-Log Cold Chain Form -->
		<div class="border-app mb-4 grid grid-cols-1 gap-3 rounded-2xl border bg-[var(--surface-2)]/50 p-4 sm:grid-cols-2 lg:grid-cols-6">
			<label class="block lg:col-span-2">
				<span class="text-muted text-[10px] font-semibold uppercase tracking-wider">Storage / Cold Room</span>
				<input
					type="text"
					bind:value={ccForm.storageLocation}
					placeholder="Cold Room A"
					class="input-glass mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-[10px] font-semibold uppercase tracking-wider">Harvest Lot (Opt)</span>
				<select bind:value={ccForm.lotId} class="input-glass mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs">
					<option value="">Room-wide</option>
					{#each sales.state.harvestLots as l (l.id)}
						<option value={l.id}>{l.lotCode}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-[10px] font-semibold uppercase tracking-wider">Temp (°C)</span>
				<input
					type="number"
					step="0.1"
					bind:value={ccForm.tempC}
					class="input-glass mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-[10px] font-semibold uppercase tracking-wider">Max Safe (°C)</span>
				<input
					type="number"
					step="0.1"
					bind:value={ccForm.maxTempC}
					class="input-glass mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
				/>
			</label>
			<div class="flex items-end gap-2">
				<label class="block w-20">
					<span class="text-muted text-[10px] font-semibold uppercase tracking-wider">RH %</span>
					<input
						type="number"
						min="0"
						max="100"
						bind:value={ccForm.humidityPct}
						class="input-glass mt-1 w-full rounded-lg px-2 py-1.5 text-xs tabular-nums"
					/>
				</label>
				<button
					type="button"
					class="btn-accent flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
					onclick={submitColdChain}
				>
					Log
				</button>
			</div>
		</div>

		{#if sales.state.coldChainLogs.length}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs">
					<thead>
						<tr class="border-app text-muted border-b text-[10px] uppercase tracking-wider">
							<th class="pb-2 pr-3">Storage Location</th>
							<th class="pb-2 pr-3">Linked Lot</th>
							<th class="pb-2 pr-3">Temp / Max</th>
							<th class="pb-2 pr-3">Humidity</th>
							<th class="pb-2 pr-3">Status</th>
							<th class="pb-2 pr-3">Recorded</th>
							<th class="pb-2 text-right"></th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border)]">
						{#each sales.state.coldChainLogs.slice(0, 8) as cc (cc.id)}
							<tr class="hover:bg-[var(--surface-2)]/40">
								<td class="py-2 pr-3 font-semibold">{cc.storageLocation}</td>
								<td class="py-2 pr-3 font-mono text-[11px] text-muted">
									{cc.lotId ? (sales.lotById[cc.lotId]?.lotCode ?? cc.lotId) : 'Room-wide'}
								</td>
								<td class="py-2 pr-3 font-bold tabular-nums {cc.alertTriggered ? 'text-negative' : ''}">
									{cc.tempC}°C / {cc.maxTempC}°C
								</td>
								<td class="text-muted py-2 pr-3 tabular-nums">
									{cc.humidityPct !== null ? `${cc.humidityPct}%` : '—'}
								</td>
								<td class="py-2 pr-3">
									<span
										class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase {cc.alertTriggered
											? 'bg-[var(--negative)]/15 text-negative'
											: 'bg-[var(--positive)]/15 text-positive'}"
									>
										{cc.alertTriggered ? 'Break Alert' : 'Optimal'}
									</span>
								</td>
								<td class="text-muted py-2 pr-3">{date(cc.recordedAt, lang)}</td>
								<td class="py-2 text-right">
									<button
										type="button"
										class="btn-ghost hover:text-negative rounded p-1"
										aria-label="Delete cold chain log"
										onclick={() => sales.deleteColdChainLog(cc.id)}
									>
										<Icon name="trash-2" size={12} />
									</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</GlassCard>

	<!-- Section 3: Product SKUs & Marketplace Visibility -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="tags" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Packhouse Product SKUs</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Manage Retail vs. Wholesale pricing, catch-weight settings, stock levels, and public marketplace storefront visibility.
				</p>
			</div>
			<button
				type="button"
				class="btn-accent flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
				onclick={openCreateSku}
			>
				<Icon name="plus" size={14} />New Product SKU
			</button>
		</div>

		{#if sales.state.productSkus.length}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead>
						<tr class="border-app text-muted border-b text-[11px] uppercase tracking-wider">
							<th class="pb-2.5 pr-4">Product SKU</th>
							<th class="pb-2.5 pr-4">Stock</th>
							<th class="pb-2.5 pr-4">Retail</th>
							<th class="pb-2.5 pr-4">Wholesale</th>
							<th class="pb-2.5 pr-4">Linked Lots</th>
							<th class="pb-2.5 pr-4">Public Store</th>
							<th class="pb-2.5 text-right">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border)]">
						{#each sales.state.productSkus as sku (sku.id)}
							<tr class="hover:bg-[var(--surface-2)]/40">
								<td class="py-3 pr-4">
									<div class="font-semibold">{sku.name}</div>
									<div class="text-muted flex items-center gap-1.5 text-xs">
										<span>{sku.cropId ? sales.cropName(sku.cropId) : (sku.livestockProduct ?? 'Farm Product')}</span>
										{#if sku.sellByWeight}
											<span class="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400">
												Catch-Weight
											</span>
										{/if}
									</div>
								</td>
								<td class="py-3 pr-4 tabular-nums">
									<span class="font-semibold {sku.availableStock <= 5 ? 'text-amber-400' : ''}">
										{sku.availableStock} {sku.unit}
									</span>
								</td>
								<td class="py-3 pr-4 font-semibold tabular-nums">
									{fmtMoney(sku.retailPrice, sku.currency)}
								</td>
								<td class="text-muted py-3 pr-4 tabular-nums">
									{sku.wholesalePrice ? fmtMoney(sku.wholesalePrice, sku.currency) : '—'}
								</td>
								<td class="py-3 pr-4">
									{#if sku.linkedLotIds?.length}
										<div class="flex flex-wrap gap-1">
											{#each sku.linkedLotIds as lid (lid)}
												<span class="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px]">
													{sales.lotById[lid]?.lotCode ?? lid}
												</span>
											{/each}
										</div>
									{:else}
										<span class="text-muted-2 text-xs">Unlinked</span>
									{/if}
								</td>
								<td class="py-3 pr-4">
									<div class="flex items-center gap-2">
										<Toggle
											checked={sku.published}
											ariaLabel="Toggle public marketplace visibility"
											onToggle={() => sales.toggleSkuPublished(sku.id)}
										/>
										<span class="text-xs {sku.published ? 'text-positive font-medium' : 'text-muted'}">
											{sku.published ? 'Listed' : 'Private'}
										</span>
									</div>
								</td>
								<td class="py-3 text-right">
									<div class="inline-flex items-center gap-1">
										<button
											type="button"
											class="btn-ghost rounded-lg p-1.5 text-xs"
											aria-label="Edit SKU"
											onclick={() => openEditSku(sku)}
										>
											<Icon name="pencil" size={14} />
										</button>
										<button
											type="button"
											class="btn-ghost hover:text-negative rounded-lg p-1.5 text-xs"
											aria-label="Delete SKU"
											onclick={() => {
												sales.deleteSku(sku.id);
												ui.info('SKU removed');
											}}
										>
											<Icon name="trash-2" size={14} />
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
				icon="tags"
				title="No product SKUs yet"
				description="Create your first sellable SKU with retail and wholesale pricing."
			/>
		{/if}
	</GlassCard>
</div>

<!-- Create / Edit SKU Modal -->
<Modal bind:open={skuModalOpen} title={editingSkuId ? 'Edit Product SKU' : 'New Product SKU'}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Product Name</span>
			<input
				type="text"
				bind:value={skuForm.name}
				placeholder="e.g., Organic Roma Tomatoes (500g Clamshell)"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Source Type</span>
				<select bind:value={skuForm.livestockProduct} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each LIVESTOCK_PRODUCTS as opt (opt.value)}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</label>

			{#if !skuForm.livestockProduct}
				<label class="block">
					<span class="text-muted text-xs uppercase tracking-wider">Linked Crop</span>
					<select bind:value={skuForm.cropId} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
						<option value="">None / General</option>
						{#each garden.state.crops as crop (crop.id)}
							<option value={crop.id}>{crop.name}</option>
						{/each}
					</select>
				</label>
			{/if}
		</div>

		<div class="grid grid-cols-3 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Unit</span>
				<select bind:value={skuForm.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each UNITS as u (u)}
						<option value={u}>{u}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Retail ({activeCurrency})</span>
				<input
					type="number"
					min="0"
					step="0.05"
					bind:value={skuForm.retailPrice}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Wholesale ({activeCurrency})</span>
				<input
					type="number"
					min="0"
					step="0.05"
					bind:value={skuForm.wholesalePrice}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Available Stock</span>
				<input
					type="number"
					min="0"
					step="0.1"
					bind:value={skuForm.availableStock}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<div class="flex flex-col justify-end gap-2 pb-1">
				<label class="flex cursor-pointer items-center gap-2 text-xs font-medium">
					<input type="checkbox" bind:checked={skuForm.sellByWeight} class="accent-[var(--accent)]" />
					Sell by catch-weight (scale input at POS)
				</label>
				<label class="flex cursor-pointer items-center gap-2 text-xs font-medium">
					<input type="checkbox" bind:checked={skuForm.published} class="accent-[var(--accent)]" />
					Publish to public marketplace
				</label>
			</div>
		</div>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Notes</span>
			<input
				type="text"
				bind:value={skuForm.notes}
				placeholder="Pack size, storage instructions..."
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (skuModalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveSku}>
				Save SKU
			</button>
		</div>
	{/snippet}
</Modal>

<!-- Mint Harvest Lot Modal -->
<Modal bind:open={lotModalOpen} title="Mint Harvest Lot">
	<div class="space-y-4">
		{#if garden.state.harvests.length}
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Link Existing Farm Harvest (Optional)</span>
				<select
					value={lotForm.harvestId}
					onchange={(e) => onSelectHarvest((e.currentTarget as HTMLSelectElement).value)}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				>
					<option value="">Manual Lot Entry</option>
					{#each garden.state.harvests as h (h.id)}
						<option value={h.id}>
							{sales.cropName(h.cropId)} · {h.quantity} {h.unit} (Grade {h.quality}) · {h.harvestedAt.slice(0, 10)}
						</option>
					{/each}
				</select>
			</label>
		{/if}

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Traceability Lot Code</span>
				<input
					type="text"
					bind:value={lotForm.lotCode}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 font-mono text-xs"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Storage / Cold Room</span>
				<input
					type="text"
					bind:value={lotForm.storageLocation}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
		</div>

		<div class="grid grid-cols-3 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Initial Qty</span>
				<input
					type="number"
					min="0.1"
					step="0.5"
					bind:value={lotForm.initialQty}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Unit</span>
				<select bind:value={lotForm.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each UNITS as u (u)}
						<option value={u}>{u}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Quality</span>
				<select bind:value={lotForm.quality} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each QUALITIES as q (q)}
						<option value={q}>Grade {q}</option>
					{/each}
				</select>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Best By / Expiry Date</span>
				<input
					type="date"
					bind:value={lotForm.expiresAt}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="flex cursor-pointer items-end gap-2 pb-2 text-xs font-medium">
				<input type="checkbox" bind:checked={lotForm.phiVerified} class="accent-[var(--accent)]" />
				PHI / Chemical Safety Verified
			</label>
		</div>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (lotModalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveLot}>
				Mint Lot
			</button>
		</div>
	{/snippet}
</Modal>

<!-- Pack Harvest Lot into SKU Modal -->
<Modal bind:open={packModalOpen} title="Pack Harvest Lot into SKU">
	{#if packingLot}
		<div class="space-y-4">
			<div class="rounded-xl bg-[var(--surface-2)] p-3 text-xs">
				<div class="font-mono font-bold text-[var(--accent)]">{packingLot.lotCode}</div>
				<div class="mt-0.5">
					{sales.cropName(packingLot.cropId)} · Remaining unpackaged:
					<strong>{packingLot.remainingQty} {packingLot.unit}</strong>
				</div>
			</div>

			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Target Product SKU</span>
				<select bind:value={packForm.skuId} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each sales.state.productSkus as sku (sku.id)}
						<option value={sku.id}>{sku.name} (Stock: {sku.availableStock} {sku.unit})</option>
					{/each}
				</select>
			</label>

			<div class="grid grid-cols-2 gap-3">
				<label class="block">
					<span class="text-muted text-xs uppercase tracking-wider">Packed Qty ({packingLot.unit})</span>
					<input
						type="number"
						min="0"
						step="0.5"
						max={packingLot.remainingQty}
						bind:value={packForm.packedQty}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs uppercase tracking-wider">Shrinkage / Cull ({packingLot.unit})</span>
					<input
						type="number"
						min="0"
						step="0.5"
						max={packingLot.remainingQty}
						bind:value={packForm.shrinkageQty}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
					/>
				</label>
			</div>
		</div>
	{/if}

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (packModalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={submitPackLot}>
				Confirm Pack & Add Stock
			</button>
		</div>
	{/snippet}
</Modal>

<QrPassportModal bind:open={passportOpen} lot={passportLot} />
<TraceReportModal bind:open={traceOpen} lotId={traceLotId} />
