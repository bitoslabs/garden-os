<script lang="ts">
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { encodeQrMatrix } from './qr';
	import { garden } from '$lib/stores/garden.svelte';
	import { sales, type HarvestLot } from '$lib/stores/sales.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	let {
		open = $bindable(false),
		lot = null
	}: {
		open?: boolean;
		lot?: HarvestLot | null;
	} = $props();

	const lang = $derived(locale());

	const payload = $derived.by(() => {
		if (!lot) return '';
		const farmName = (garden.farm.name || 'GardenOS Farm').slice(0, 24);
		const cropName = sales.cropName(lot.cropId).slice(0, 24);
		return JSON.stringify({
			lot: lot.lotCode,
			farm: farmName,
			crop: cropName,
			date: lot.harvestedAt.slice(0, 10),
			grade: lot.quality,
			phi: lot.phiVerified
		});
	});

	const qr = $derived(payload ? encodeQrMatrix(payload) : null);

	async function copyPayload() {
		if (!payload) return;
		try {
			await navigator.clipboard.writeText(payload);
			ui.success('Passport payload copied');
		} catch {
			ui.warn('Could not access clipboard');
		}
	}

	function printPassport() {
		if (typeof window !== 'undefined') window.print();
	}
</script>

<Modal bind:open title="Farm-to-Fork QR Passport" maxWidth="max-w-md">
	{#if lot && qr}
		<div class="space-y-4">
			<!-- Printable Consumer Passport Card -->
			<div class="border-app rounded-2xl border bg-[var(--surface-2)]/60 p-5">
				<div class="flex items-start justify-between gap-3">
					<div>
						<div class="text-accent text-[10px] font-bold uppercase tracking-widest">
							GardenOS Traceability Passport
						</div>
						<h3 class="display-font mt-0.5 text-lg font-bold">
							{sales.cropName(lot.cropId)}
						</h3>
						<p class="text-muted text-xs">
							{garden.farm.name || 'GardenOS Farm'} · {sales.plotName(lot.plotId)}
						</p>
					</div>
					<span class="rounded-lg bg-[var(--surface-3)] px-2 py-1 text-xs font-bold">
						Grade {lot.quality}
					</span>
				</div>

				<!-- Offline SVG QR Code -->
				<div class="my-4 flex flex-col items-center">
					<div class="rounded-2xl bg-white p-3.5 shadow-sm">
						<svg
							viewBox="0 0 {qr.size + 4} {qr.size + 4}"
							class="h-44 w-44"
							role="img"
							aria-label="QR Code for {lot.lotCode}"
							shape-rendering="crispEdges"
						>
							<rect width={qr.size + 4} height={qr.size + 4} fill="#ffffff" />
							{#each qr.modules as row, r (r)}
								{#each row as dark, c (c)}
									{#if dark}
										<rect x={c + 2} y={r + 2} width="1" height="1" fill="#0f172a" />
									{/if}
								{/each}
							{/each}
						</svg>
					</div>
					<div class="mt-2 font-mono text-xs font-bold tracking-wider text-[var(--accent)]">
						{lot.lotCode}
					</div>
				</div>

				<!-- Traceability Details -->
				<div class="border-app grid grid-cols-2 gap-2.5 border-t pt-3 text-xs">
					<div>
						<div class="text-muted-2 text-[10px] uppercase">Harvested</div>
						<div class="font-semibold">{date(lot.harvestedAt, lang)}</div>
					</div>
					<div>
						<div class="text-muted-2 text-[10px] uppercase">Best By</div>
						<div class="font-semibold">
							{lot.expiresAt ? date(lot.expiresAt, lang) : 'Fresh / Seasonal'}
						</div>
					</div>
					<div>
						<div class="text-muted-2 text-[10px] uppercase">Storage</div>
						<div class="font-semibold">{lot.storageLocation ?? 'Packhouse'}</div>
					</div>
					<div>
						<div class="text-muted-2 text-[10px] uppercase">Chemical Safety</div>
						{#if lot.phiVerified}
							<div class="text-positive inline-flex items-center gap-1 font-semibold">
								<Icon name="shield-check" size={13} />PHI Verified Clean
							</div>
						{:else}
							<div class="inline-flex items-center gap-1 font-semibold text-amber-400">
								<Icon name="alert-triangle" size={13} />Pending Check
							</div>
						{/if}
					</div>
				</div>
			</div>

			<!-- Raw Payload Preview -->
			<div class="rounded-xl bg-[var(--surface-2)]/50 p-3">
				<div class="text-muted-2 mb-1 text-[10px] font-semibold uppercase tracking-wider">
					Offline QR Payload (No CDN)
				</div>
				<code class="text-muted block break-all font-mono text-[11px]">{payload}</code>
			</div>
		</div>
	{/if}

	{#snippet footer()}
		<div class="flex w-full items-center justify-between gap-2">
			<button
				type="button"
				class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
				onclick={copyPayload}
			>
				<Icon name="copy" size={14} />Copy JSON
			</button>
			<div class="flex items-center gap-2">
				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
					onclick={printPassport}
				>
					<Icon name="printer" size={14} />Print Label / Passport
				</button>
				<button
					type="button"
					class="btn-ghost rounded-lg px-3 py-2 text-xs font-medium"
					onclick={() => (open = false)}
				>
					Close
				</button>
			</div>
		</div>
	{/snippet}
</Modal>
