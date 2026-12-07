<script lang="ts">
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { sales } from '$lib/stores/sales.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	let {
		open = $bindable(false),
		lotId = null
	}: {
		open?: boolean;
		lotId?: string | null;
	} = $props();

	const lang = $derived(locale());
	const report = $derived(lotId ? sales.buildLotTraceReport(lotId) : null);

	const linkedOrders = $derived.by(() => {
		if (!report) return [];
		return sales.state.saleOrders.filter((o) => report.saleOrderIds.includes(o.id));
	});

	function downloadFile(filename: string, content: string, mime: string) {
		if (typeof window === 'undefined') return;
		const blob = new Blob([content], { type: mime });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
	}

	function csvEscape(v: string | number | boolean | null | undefined): string {
		const s = v === null || v === undefined ? '' : String(v);
		return `"${s.replaceAll('"', '""')}"`;
	}

	function exportJson() {
		if (!report) return;
		downloadFile(
			`trace-${report.lot.lotCode}.json`,
			JSON.stringify(report, null, 2),
			'application/json'
		);
		ui.success(`Exported ${report.lot.lotCode} trace JSON`);
	}

	function exportCsv() {
		if (!report) return;
		const rows: string[][] = [
			['Section', 'Field / Event', 'Value / Detail', 'Timestamp', 'Status']
		];
		rows.push([
			'BACKWARD',
			'Harvest Lot',
			`${report.lot.lotCode} · ${report.cropName ?? ''} · ${report.plotName ?? ''} · Grade ${report.lot.quality}`,
			report.lot.harvestedAt,
			report.phiVerified ? 'PHI_VERIFIED' : 'PHI_UNVERIFIED'
		]);
		rows.push([
			'BACKWARD',
			'Quantities',
			`Initial ${report.lot.initialQty} ${report.lot.unit}, Packed ${report.lot.packedQty}, Shrinkage ${report.lot.shrinkageQty}, Remaining ${report.lot.remainingQty}`,
			report.lot.harvestedAt,
			report.lot.storageLocation ?? ''
		]);
		for (const tr of report.treatments) {
			rows.push([
				'BACKWARD_TREATMENT',
				tr.productName ?? 'Treatment',
				`Dosage ${tr.dosage} ${tr.unit} · PHI ${tr.phiDays}d / REI ${tr.reiHours}h`,
				tr.appliedAt,
				tr.safeHarvestAt ? `SafeHarvest ${tr.safeHarvestAt}` : 'OK'
			]);
		}
		for (const cc of report.coldChainLogs) {
			rows.push([
				'COLD_CHAIN',
				cc.storageLocation,
				`${cc.tempC}°C (max ${cc.maxTempC}°C)${cc.humidityPct !== null ? ` · RH ${cc.humidityPct}%` : ''}`,
				cc.recordedAt,
				cc.alertTriggered ? 'BREAK_ALERT' : 'OK'
			]);
		}
		for (const skuId of report.linkedSkuIds) {
			const sku = sales.skuById[skuId];
			rows.push([
				'FORWARD_SKU',
				sku?.name ?? skuId,
				`Stock ${sku?.availableStock ?? 0} ${sku?.unit ?? ''}`,
				'',
				sku?.published ? 'PUBLISHED' : 'PRIVATE'
			]);
		}
		for (const ord of linkedOrders) {
			const buyer = ord.customerId
				? (sales.customerById[ord.customerId]?.name ?? 'Customer')
				: 'Walk-in Customer';
			rows.push([
				'FORWARD_ORDER',
				ord.orderNumber,
				`Buyer: ${buyer} · Channel: ${ord.channel.toUpperCase()} · Total: ${ord.total} ${ord.currency}`,
				ord.orderedAt,
				`${ord.fulfillmentStatus}/${ord.paymentStatus}`
			]);
		}

		const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
		downloadFile(`trace-${report.lot.lotCode}.csv`, csv, 'text/csv;charset=utf-8');
		ui.success(`Exported ${report.lot.lotCode} 24h audit CSV`);
	}
</script>

<Modal bind:open title="24-Hour FSMA 204 / GAP Traceability Report" maxWidth="max-w-2xl">
	{#if report}
		<div class="space-y-5">
			<!-- Header Banner -->
			<div class="border-app flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--surface-2)]/60 p-4">
				<div>
					<div class="font-mono text-sm font-bold text-[var(--accent)]">{report.lot.lotCode}</div>
					<div class="mt-0.5 text-sm font-semibold">
						{report.cropName} · <span class="text-muted font-normal">{report.plotName}</span>
					</div>
					<div class="text-muted text-xs">
						Harvested {date(report.lot.harvestedAt, lang)} · Grade {report.lot.quality} · {report.lot.initialQty} {report.lot.unit}
					</div>
				</div>
				<div class="flex flex-wrap gap-1.5">
					<span
						class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold {report.phiVerified
							? 'bg-[var(--positive)]/15 text-positive'
							: 'bg-amber-500/15 text-amber-400'}"
					>
						<Icon name={report.phiVerified ? 'shield-check' : 'alert-triangle'} size={13} />
						{report.phiVerified ? 'PHI Verified' : 'PHI Unverified'}
					</span>
					<span
						class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold {report.coldChainBreaks > 0
							? 'bg-[var(--negative)]/15 text-negative'
							: 'bg-[var(--positive)]/15 text-positive'}"
					>
						<Icon name="thermometer" size={13} />
						{report.coldChainBreaks > 0
							? `${report.coldChainBreaks} Cold-Chain Break${report.coldChainBreaks === 1 ? '' : 's'}`
							: 'Cold Chain Intact'}
					</span>
				</div>
			</div>

			<!-- Backward Lineage (Field -> Packhouse -> Cold Chain) -->
			<div class="space-y-3">
				<div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
					<Icon name="arrow-left-circle" size={14} />
					<span>Backward Trace (Field & Cold Chain)</span>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<!-- Field Treatments -->
					<div class="border-app rounded-xl border bg-[var(--surface-2)]/40 p-3.5">
						<div class="mb-2 flex items-center justify-between text-xs font-semibold">
							<span>Field Treatments ({report.treatments.length})</span>
							<Icon name="spray-can" size={13} class="text-muted" />
						</div>
						{#if report.treatments.length}
							<ul class="space-y-1.5 text-xs">
								{#each report.treatments as tr (tr.id)}
									<li class="border-app border-b pb-1.5 last:border-0 last:pb-0">
										<div class="font-medium">{tr.productName ?? 'Field Treatment'}</div>
										<div class="text-muted text-[11px]">
											{tr.dosage} {tr.unit} · PHI {tr.phiDays}d · {date(tr.appliedAt, lang)}
										</div>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="text-muted text-xs">No chemical/organic treatments logged on this plot.</p>
						{/if}
					</div>

					<!-- Cold Chain Logs -->
					<div class="border-app rounded-xl border bg-[var(--surface-2)]/40 p-3.5">
						<div class="mb-2 flex items-center justify-between text-xs font-semibold">
							<span>Cold Chain Logs ({report.coldChainLogs.length})</span>
							<Icon name="thermometer" size={13} class="text-muted" />
						</div>
						{#if report.coldChainLogs.length}
							<ul class="space-y-1.5 text-xs">
								{#each report.coldChainLogs.slice(0, 5) as cc (cc.id)}
									<li class="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-1.5 last:border-0 last:pb-0">
										<div class="min-w-0">
											<div class="truncate font-medium">{cc.storageLocation}</div>
											<div class="text-muted text-[10px]">{date(cc.recordedAt, lang)}</div>
										</div>
										<span
											class="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums {cc.alertTriggered
												? 'bg-[var(--negative)]/15 text-negative'
												: 'bg-[var(--positive)]/15 text-positive'}"
										>
											{cc.tempC}°C / {cc.maxTempC}°C
										</span>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="text-muted text-xs">No cold-room temperature checks linked to this lot.</p>
						{/if}
					</div>
				</div>
			</div>

			<!-- Forward Lineage (Packhouse SKUs -> Orders -> Buyers) -->
			<div class="space-y-3">
				<div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
					<Icon name="arrow-right-circle" size={14} />
					<span>Forward Trace (SKUs, Orders & Buyers)</span>
				</div>

				<div class="border-app rounded-xl border bg-[var(--surface-2)]/40 p-4 space-y-3">
					<div class="grid grid-cols-3 gap-3 text-center text-xs">
						<div class="rounded-lg bg-[var(--surface-3)]/50 p-2.5">
							<div class="text-muted-2 text-[10px] uppercase">Linked SKUs</div>
							<div class="display-font mt-0.5 text-base font-bold tabular-nums">{report.linkedSkuIds.length}</div>
						</div>
						<div class="rounded-lg bg-[var(--surface-3)]/50 p-2.5">
							<div class="text-muted-2 text-[10px] uppercase">Affected Buyers</div>
							<div class="display-font mt-0.5 text-base font-bold tabular-nums">{report.customerNames.length}</div>
						</div>
						<div class="rounded-lg bg-[var(--surface-3)]/50 p-2.5">
							<div class="text-muted-2 text-[10px] uppercase">Total Sold</div>
							<div class="display-font mt-0.5 text-base font-bold tabular-nums">
								{report.totalSoldQty} {report.lot.unit}
							</div>
						</div>
					</div>

					{#if linkedOrders.length}
						<div class="space-y-1.5 text-xs">
							<div class="text-muted font-semibold">Orders & Recipients ({linkedOrders.length})</div>
							{#each linkedOrders as ord (ord.id)}
								{@const buyer = ord.customerId
									? (sales.customerById[ord.customerId]?.name ?? 'Customer')
									: 'Walk-in Customer'}
								<div class="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2">
									<div class="flex items-center gap-2">
										<span class="font-mono font-bold">{ord.orderNumber}</span>
										<span>{buyer}</span>
										<span class="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] uppercase">
											{ord.channel}
										</span>
									</div>
									<span class="text-muted text-[11px]">{date(ord.orderedAt, lang)}</span>
								</div>
							{/each}
						</div>
					{:else}
						<p class="text-muted text-xs">No sales orders have been fulfilled from this lot yet.</p>
					{/if}
				</div>
			</div>
		</div>
	{/if}

	{#snippet footer()}
		<div class="flex w-full flex-wrap items-center justify-between gap-2">
			<div class="flex items-center gap-2">
				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
					onclick={exportCsv}
				>
					<Icon name="download" size={14} />Export CSV
				</button>
				<button
					type="button"
					class="btn-ghost flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold"
					onclick={exportJson}
				>
					<Icon name="file-json" size={14} />Export JSON
				</button>
			</div>
			<button
				type="button"
				class="btn-ghost rounded-lg px-3.5 py-2 text-xs font-medium"
				onclick={() => (open = false)}
			>
				Close
			</button>
		</div>
	{/snippet}
</Modal>
