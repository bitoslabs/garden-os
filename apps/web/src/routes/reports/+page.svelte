<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import CompliancePanel from '$lib/components/enterprise/CompliancePanel.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { sales } from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, number } from '$lib/utils/format';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import type { CropEconomics } from '$lib/core/generated/CropEconomics';

	type ProfitAreaUnit = 'm²' | 'rai' | 'ha';
	let activeReportTab = $state<'economics' | 'compliance'>('economics');
	let areaUnit = $state<ProfitAreaUnit>('m²');

	const lang = $derived(locale());
	const curr = $derived(settings.state.locale.currency || 'USD');

	const chartLabels = $derived(garden.financeTrend.map((m) => m.label));
	const chartIncome = $derived(garden.financeTrend.map((m) => m.income));
	const chartExpense = $derived(garden.financeTrend.map((m) => m.expense));

	interface CropEconomicsRow extends CropEconomics {
		family: string;
		areaM2: number;
		gradeAPct: number | null;
		hasRevenue: boolean;
		hasHarvest: boolean;
		hasArea: boolean;
	}

	function areaDivisor(unit: ProfitAreaUnit): number {
		if (unit === 'ha') return 10_000;
		if (unit === 'rai') return 1_600;
		return 1;
	}

	function toKg(qty: number, unit: string): number {
		if (unit === 'kg') return qty;
		if (unit === 'g') return qty / 1000;
		if (unit === 'ton') return qty * 1000;
		return qty;
	}

	// Build per-crop unit economics combining garden state & sales store
	const cropRows = $derived.by<CropEconomicsRow[]>(() => {
		const skuById = Object.fromEntries(sales.state.productSkus.map((s) => [s.id, s]));
		const invById = Object.fromEntries(garden.state.inventory.map((i) => [i.id, i]));
		const plotById = garden.plotById;

		// Collect all known crop IDs across catalog, plantings, harvests, lots, and SKUs
		const cropIds = new Set<string>();
		for (const c of garden.state.crops) cropIds.add(c.id);
		for (const p of garden.state.plantings) cropIds.add(p.cropId);
		for (const h of garden.state.harvests) cropIds.add(h.cropId);
		for (const l of sales.state.harvestLots) cropIds.add(l.cropId);
		for (const s of sales.state.productSkus) {
			if (s.cropId) cropIds.add(s.cropId);
		}

		const rows: CropEconomicsRow[] = [];

		for (const cropId of cropIds) {
			const crop = garden.cropById[cropId];
			const cropName = crop?.name ?? cropId;
			const family = crop?.family ?? '—';

			// 1. Cultivated area (m²) from unique plots with plantings or harvests of this crop
			const plotIds = new Set<string>();
			const cropPlantings = garden.state.plantings.filter((p) => p.cropId === cropId);
			for (const p of cropPlantings) plotIds.add(p.plotId);
			const cropHarvests = garden.state.harvests.filter((h) => h.cropId === cropId);
			for (const h of cropHarvests) plotIds.add(h.plotId);
			for (const pl of garden.state.plots) {
				if (pl.activeCropId === cropId) plotIds.add(pl.id);
			}

			let areaM2 = 0;
			for (const pid of plotIds) {
				const pl = plotById[pid];
				if (!pl) continue;
				areaM2 += pl.areaUnit === 'ha' ? pl.area * 10_000 : pl.area;
			}

			// 2. Harvested kg & Grade A %
			let harvestedKg = 0;
			let gradeAKg = 0;
			for (const h of cropHarvests) {
				const kg = toKg(h.quantity, h.unit);
				harvestedKg += kg;
				if (h.quality === 'A') gradeAKg += kg;
			}
			// Include harvest lots that aren't backed by a garden.state.harvests record
			const harvestIds = new Set(cropHarvests.map((h) => h.id));
			for (const lot of sales.state.harvestLots) {
				if (lot.cropId === cropId && !harvestIds.has(lot.harvestId)) {
					const kg = toKg(lot.initialQty, lot.unit);
					harvestedKg += kg;
					if (lot.quality === 'A') gradeAKg += kg;
				}
			}
			const gradeAPct = harvestedKg > 0 ? (gradeAKg / harvestedKg) * 100 : null;

			// 3. Direct Revenue from non-refunded SaleOrders matching this crop's SKUs
			let revenue = 0;
			for (const order of sales.state.saleOrders) {
				if (order.paymentStatus === 'refunded') continue;
				for (const item of order.items) {
					const sku = skuById[item.skuId];
					if (sku?.cropId === cropId) {
						const billable = item.actualWeight ?? item.qty;
						revenue += billable * item.unitPrice;
					}
				}
			}

			// 4. Direct COGS from planting activities consuming inventory inputs
			const plantingIds = new Set(cropPlantings.map((p) => p.id));
			let cogs = 0;
			for (const act of garden.state.activities) {
				if (!plantingIds.has(act.plantingId) || !act.inputId || !act.inputQty) continue;
				const inv = invById[act.inputId];
				if (!inv) continue;
				let qtyInInvUnit = act.inputQty;
				if (act.inputUnit === 'g' && inv.unit === 'kg') qtyInInvUnit = act.inputQty / 1000;
				if (String(act.inputUnit) === 'ml' && inv.unit === 'liter') qtyInInvUnit = act.inputQty / 1000;
				cogs += qtyInInvUnit * inv.costPerUnit;
			}

			// Also include direct finance expense records mentioning this crop name
			const lowerName = cropName.toLowerCase();
			for (const f of garden.state.finance) {
				if (
					f.type === 'expense' &&
					f.description &&
					lowerName.length >= 3 &&
					f.description.toLowerCase().includes(lowerName)
				) {
					cogs += f.amount;
				}
			}

			const grossMargin = revenue - cogs;
			const marginPct = revenue > 0 ? (grossMargin / revenue) * 100 : 0;
			const costPerKg = harvestedKg > 0 ? cogs / harvestedKg : 0;
			const profitPerM2 = areaM2 > 0 ? grossMargin / areaM2 : 0;

			rows.push({
				cropId,
				cropName,
				family,
				areaM2,
				harvestedKg,
				gradeAPct,
				revenue,
				cogs,
				grossMargin,
				marginPct,
				costPerKg,
				profitPerM2,
				hasRevenue: revenue > 0,
				hasHarvest: harvestedKg > 0,
				hasArea: areaM2 > 0
			});
		}

		return rows.sort((a, b) => b.revenue - a.revenue || b.harvestedKg - a.harvestedKg);
	});

	// Aggregate KPIs (avoid double counting orders that already created a financeId)
	const linkedFinanceIds = $derived(
		new Set(
			sales.state.saleOrders
				.map((o) => o.financeId)
				.filter((id): id is string => Boolean(id))
		)
	);

	const unlinkedOrderRevenue = $derived(
		sales.state.saleOrders
			.filter((o) => o.paymentStatus !== 'refunded' && !o.financeId)
			.reduce((sum, o) => sum + o.total, 0)
	);

	const totalRevenue = $derived(garden.totalIncome + unlinkedOrderRevenue);

	const directInputCogs = $derived(cropRows.reduce((sum, r) => sum + r.cogs, 0));
	const totalCogs = $derived(Math.max(garden.totalExpense, directInputCogs));
	const totalGrossMargin = $derived(totalRevenue - totalCogs);
	const grossMarginPct = $derived(totalRevenue > 0 ? (totalGrossMargin / totalRevenue) * 100 : 0);

	const totalCultivatedM2 = $derived(
		garden.state.plots.reduce((s, p) => s + (p.areaUnit === 'ha' ? p.area * 10_000 : p.area), 0)
	);

	const avgProfitPerSelectedUnit = $derived.by(() => {
		if (totalCultivatedM2 <= 0) return 0;
		const units = totalCultivatedM2 / areaDivisor(areaUnit);
		return units > 0 ? totalGrossMargin / units : 0;
	});

	const packhouseTotals = $derived.by(() => {
		const initial = sales.state.harvestLots.reduce((s, l) => s + l.initialQty, 0);
		const shrinkage = sales.state.harvestLots.reduce((s, l) => s + l.shrinkageQty, 0);
		const pct = initial > 0 ? (shrinkage / initial) * 100 : 0;
		return { initial, shrinkage, pct, lots: sales.state.harvestLots.length };
	});

	function profitForUnit(row: CropEconomicsRow): number | null {
		if (!row.hasArea) return null;
		return row.profitPerM2 * areaDivisor(areaUnit);
	}

	function marginToneClass(pct: number | null): string {
		if (pct === null) return 'bg-surface-2 text-muted';
		if (pct >= 40) return 'bg-[rgba(74,222,128,0.14)] text-positive';
		if (pct >= 15) return 'bg-[rgba(251,191,36,0.14)] text-warning';
		return 'bg-[rgba(248,113,113,0.16)] text-negative';
	}

	function exportCsv() {
		const headers = [
			'Crop',
			'Family',
			'Area (m2)',
			'Harvested (kg)',
			'Grade A (%)',
			`Revenue (${curr})`,
			`Direct COGS (${curr})`,
			`Cost per kg (${curr})`,
			`Gross Margin (${curr})`,
			'Gross Margin (%)',
			`Profit per ${areaUnit} (${curr})`
		];

		const csvCell = (v: string | number | null) => {
			if (v === null || v === undefined) return '';
			const s = String(v);
			return s.includes(',') || s.includes('"') || s.includes('\n')
				? `"${s.replace(/"/g, '""')}"`
				: s;
		};

		const lines = [
			headers.join(','),
			...cropRows.map((r) => {
				const pUnit = profitForUnit(r);
				return [
					r.cropName,
					r.family,
					r.areaM2.toFixed(1),
					r.harvestedKg.toFixed(2),
					r.gradeAPct !== null ? r.gradeAPct.toFixed(1) : '',
					r.revenue.toFixed(2),
					r.cogs.toFixed(2),
					r.hasHarvest ? r.costPerKg.toFixed(2) : '',
					r.grossMargin.toFixed(2),
					r.hasRevenue ? r.marginPct.toFixed(1) : '',
					pUnit !== null ? pUnit.toFixed(2) : ''
				]
					.map(csvCell)
					.join(',');
			})
		];

		const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gardenos-crop-unit-economics-${new Date().toISOString().slice(0, 10)}.csv`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
		ui.success('Crop unit economics CSV exported');
	}
</script>

<svelte:head><title>Crop Unit Economics &amp; Reports · GardenOS</title></svelte:head>

<div class="space-y-6">
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('reports.title')}
		subtitle="True Crop Unit Economics, direct COGS, gross margins, and packhouse shrinkage"
	>
		{#snippet actions()}
			<div class="bg-surface-2 flex items-center rounded-xl border border-[var(--border)] p-1 text-xs">
				{#each ['m²', 'rai', 'ha'] as u (u)}
					<button
						type="button"
						class="rounded-lg px-2.5 py-1.5 font-semibold transition {areaUnit === u
							? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
							: 'text-muted hover:text-[var(--fg)]'}"
						onclick={() => (areaUnit = u as ProfitAreaUnit)}
					>
						/{u}
					</button>
				{/each}
			</div>
			<button
				type="button"
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
				onclick={exportCsv}
			>
				<Icon name="download" size={14} />
				<span>Export CSV</span>
			</button>
		{/snippet}
	</PageHeader>

	<!-- Report Mode Switcher -->
	<div class="flex flex-wrap items-center gap-2">
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeReportTab ===
			'economics'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeReportTab = 'economics')}
		>
			<Icon name="bar-chart-3" size={15} />
			<span>Unit Economics</span>
		</button>
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeReportTab ===
			'compliance'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeReportTab = 'compliance')}
		>
			<Icon name="shield-check" size={15} />
			<span>GAP &amp; Certifications</span>
		</button>
	</div>

	{#if activeReportTab === 'compliance'}
		<CompliancePanel />
	{:else}
	<!-- 5-Card Unit Economics KPI Strip -->
	<div class="grid grid-cols-2 gap-4 md:grid-cols-5">
		<GlassCard class="p-4" delay={0.05}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="trending-up" size={14} class="text-positive" />
				<span class="text-muted text-[11px] tracking-wider uppercase">Total Revenue</span>
			</div>
			<div class="display-font text-xl font-bold text-positive">
				{currency(totalRevenue, curr, lang)}
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				{sales.state.saleOrders.length} orders ({linkedFinanceIds.size} synced)
			</div>
		</GlassCard>

		<GlassCard class="p-4" delay={0.1}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="receipt" size={14} class="text-negative" />
				<span class="text-muted text-[11px] tracking-wider uppercase">Direct COGS</span>
			</div>
			<div class="display-font text-xl font-bold">
				{currency(totalCogs, curr, lang)}
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				Inputs &amp; operating spend
			</div>
		</GlassCard>

		<GlassCard class="p-4" delay={0.15}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="percent" size={14} class="text-accent" />
				<span class="text-muted text-[11px] tracking-wider uppercase">Gross Margin</span>
			</div>
			<div
				class="display-font text-xl font-bold {grossMarginPct >= 0 ? 'text-positive' : 'text-negative'}"
			>
				<AnimatedMetric value={grossMarginPct} suffix="%" decimals={1} />
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				Net {currency(totalGrossMargin, curr, lang)}
			</div>
		</GlassCard>

		<GlassCard class="p-4" delay={0.2}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="grid-2x2" size={14} class="text-info" />
				<span class="text-muted text-[11px] tracking-wider uppercase">Avg Profit / {areaUnit}</span>
			</div>
			<div class="display-font text-xl font-bold">
				{currency(avgProfitPerSelectedUnit, curr, lang, { maximumFractionDigits: 2 })}
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				Across {number(totalCultivatedM2, lang)} m²
			</div>
		</GlassCard>

		<GlassCard class="col-span-2 p-4 md:col-span-1" delay={0.25}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="package-x" size={14} class="text-warning" />
				<span class="text-muted text-[11px] tracking-wider uppercase">Shrinkage</span>
			</div>
			<div
				class="display-font text-xl font-bold {packhouseTotals.pct > 10
					? 'text-negative'
					: packhouseTotals.pct > 5
						? 'text-warning'
						: 'text-positive'}"
			>
				<AnimatedMetric value={packhouseTotals.pct} suffix="%" decimals={1} />
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				{packhouseTotals.shrinkage.toFixed(1)} culled · {packhouseTotals.lots} lots
			</div>
		</GlassCard>
	</div>

	<!-- Per-Crop Unit Economics Table -->
	<GlassCard class="p-6" delay={0.28}>
		<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="mb-0.5 text-base font-semibold">Per-Crop Unit Economics &amp; Profitability</h2>
				<p class="text-muted text-xs">
					Yield, Grade A quality, sales revenue, direct input COGS, break-even cost/kg, and profit per {areaUnit}
				</p>
			</div>
			<div class="text-muted text-xs">
				{cropRows.length} crop{cropRows.length === 1 ? '' : 's'} tracked
			</div>
		</div>

		{#if cropRows.length > 0}
			<div class="overflow-x-auto">
				<table class="w-full min-w-[780px] text-left text-sm">
					<thead>
						<tr class="border-app text-muted border-b text-[11px] tracking-wider uppercase">
							<th class="pb-3 pr-4 font-semibold">Crop</th>
							<th class="pb-3 px-3 text-right font-semibold">Harvested</th>
							<th class="pb-3 px-3 text-right font-semibold">Grade A</th>
							<th class="pb-3 px-3 text-right font-semibold">Revenue</th>
							<th class="pb-3 px-3 text-right font-semibold">COGS</th>
							<th class="pb-3 px-3 text-right font-semibold">Cost / kg</th>
							<th class="pb-3 px-3 text-right font-semibold">Gross Margin</th>
							<th class="pb-3 pl-3 text-right font-semibold">Profit / {areaUnit}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border)]">
						{#each cropRows as row (row.cropId)}
							{@const pUnit = profitForUnit(row)}
							<tr class="transition hover:bg-[var(--surface-2)]/50">
								<td class="py-3.5 pr-4">
									<div class="font-semibold">{row.cropName}</div>
									<div class="text-muted text-[11px]">
										{row.family}
										{#if row.areaM2 > 0}
											· {number(row.areaM2, lang)} m²
										{/if}
									</div>
								</td>
								<td class="px-3 py-3.5 text-right font-medium">
									{row.harvestedKg > 0 ? `${row.harvestedKg.toFixed(1)} kg` : '—'}
								</td>
								<td class="px-3 py-3.5 text-right">
									{#if row.gradeAPct !== null}
										<span class="bg-surface-2 rounded-full px-2 py-0.5 text-xs font-medium">
											{row.gradeAPct.toFixed(0)}%
										</span>
									{:else}
										<span class="text-muted">—</span>
									{/if}
								</td>
								<td class="px-3 py-3.5 text-right font-semibold text-positive">
									{currency(row.revenue, curr, lang)}
								</td>
								<td class="px-3 py-3.5 text-right">
									{currency(row.cogs, curr, lang)}
								</td>
								<td class="text-muted px-3 py-3.5 text-right">
									{row.hasHarvest
										? currency(row.costPerKg, curr, lang, { maximumFractionDigits: 2 })
										: '—'}
								</td>
								<td class="px-3 py-3.5 text-right">
									<div class="inline-flex flex-col items-end gap-0.5">
										<span class="font-semibold">
											{currency(row.grossMargin, curr, lang)}
										</span>
										<span
											class="rounded-full px-2 py-0.5 text-[10px] font-semibold {marginToneClass(
												row.hasRevenue ? row.marginPct : null
											)}"
										>
											{row.hasRevenue ? `${row.marginPct.toFixed(1)}%` : 'No sales'}
										</span>
									</div>
								</td>
								<td class="py-3.5 pl-3 text-right font-semibold">
									{#if pUnit !== null}
										<span class={pUnit >= 0 ? 'text-positive' : 'text-negative'}>
											{currency(pUnit, curr, lang, { maximumFractionDigits: 2 })}
										</span>
									{:else}
										<span class="text-muted">—</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState
				icon="bar-chart-3"
				title="No crop economics data yet"
				description="Add crops, record harvests, and log POS/wholesale sales to see per-crop margins and cost per kg."
			/>
		{/if}
	</GlassCard>

	<!-- Season Cashflow Overview (Preserved) -->
	<GlassCard class="p-6" delay={0.32}>
		<div class="mb-6 flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="mb-1 text-base font-semibold">Cashflow overview</h2>
				<p class="text-muted text-xs">Income vs spending across the season</p>
			</div>
			<div class="flex items-center gap-6">
				<div class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[var(--accent)]"></span>
					<span class="text-muted text-xs">{t('finance.income')}</span>
				</div>
				<div class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[var(--negative)]"></span>
					<span class="text-muted text-xs">{t('finance.expense')}</span>
				</div>
			</div>
		</div>
		{#if garden.state.finance.length}
			<AreaChart income={chartIncome} expense={chartExpense} labels={chartLabels} height={300} />
		{:else}
			<p class="text-muted-2 py-16 text-center text-sm">{t('common.noData')}</p>
		{/if}
	</GlassCard>
	{/if}
</div>
