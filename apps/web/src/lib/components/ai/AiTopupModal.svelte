<script lang="ts">
	import { untrack } from 'svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { encodeQrMatrix } from '$lib/components/sales/qr';
	import {
		bdgoAi,
		type BdgoPaymentOrder
	} from '$lib/stores/bdgo-ai-client.svelte';
	import { ui } from '$lib/stores/ui.svelte';

	type PayRail = 'lightning' | 'lak' | 'thb';

	let rail = $state<PayRail>('lightning');
	let selectedPackId = $state<string>('');
	let customAmount = $state<string>('');
	let loadingPacks = $state(false);
	let creating = $state(false);
	let checking = $state(false);
	let uploadingSlip = $state(false);
	let copied = $state(false);
	let errorMsg = $state<string | null>(null);
	let slipResult = $state<{ status: string; autoApproved: boolean; reason?: string } | null>(null);
	let slipInputEl = $state<HTMLInputElement | null>(null);

	let activeOrder = $state<BdgoPaymentOrder | null>(null);
	let activeQrPayload = $state<string>('');
	let activeProvider = $state<string>('');

	const qr = $derived(activeQrPayload ? encodeQrMatrix(activeQrPayload) : null);

	interface RailOption {
		id: PayRail;
		label: string;
		sub?: string;
		icon: string;
		iconClass: string;
	}

	/** Dynamically resolved payment rails from GET /v1/billing/payment-methods & /packs */
	const availableRails = $derived.by<RailOption[]>(() => {
		const pm = bdgoAi.paymentMethods;
		if (!pm) return [];
		const list: RailOption[] = [];
		if (pm.lightning?.enabled) {
			list.push({
				id: 'lightning',
				label: 'Lightning',
				sub: pm.lightning.provider ? `${pm.lightning.provider} · sats` : 'sats',
				icon: 'zap',
				iconClass: 'text-amber-400'
			});
		}
		if (pm.bankQr?.enabled) {
			const currencies = pm.bankQr.currencies ?? [];
			if (currencies.includes('LAK')) {
				list.push({
					id: 'lak',
					label: 'LaoQR (LAK)',
					sub: pm.bankQr.schemes?.LAK === 'mock' ? 'test mode' : 'BCEL / LaoQR',
					icon: 'qr-code',
					iconClass: 'text-[var(--accent)]'
				});
			}
			if (currencies.includes('THB')) {
				list.push({
					id: 'thb',
					label: 'PromptPay (THB)',
					sub: pm.bankQr.schemes?.THB === 'mock' ? 'test mode' : 'Thai QR',
					icon: 'qr-code',
					iconClass: 'text-sky-400'
				});
			}
		}
		return list;
	});

	// Keep selected rail synced to an actually enabled server rail
	$effect(() => {
		if (availableRails.length > 0 && !availableRails.some((r) => r.id === rail)) {
			rail = availableRails[0].id;
		}
	});

	// Load packs, payment methods, balance & recent orders whenever modal opens
	$effect(() => {
		if (!bdgoAi.topupOpen) return;
		untrack(() => {
			errorMsg = null;
			slipResult = null;
			loadingPacks = true;
			void Promise.allSettled([
				bdgoAi.refreshBalance(),
				bdgoAi.fetchPaymentMethods(),
				bdgoAi.fetchPacks(),
				bdgoAi.fetchOrders()
			]).finally(() => {
				loadingPacks = false;
				if (!selectedPackId && bdgoAi.packs.length > 0) {
					selectedPackId = bdgoAi.packs[0].id;
				}
			});
		});
	});

	// Auto-poll Lightning order every 4s while pending and modal is open
	$effect(() => {
		if (!bdgoAi.topupOpen || !activeOrder || activeOrder.status !== 'pending') return;
		if (activeOrder.rail !== 'lightning') return;
		const orderId = activeOrder.id;
		const timer = setInterval(() => {
			void bdgoAi
				.checkOrder(orderId)
				.then((updated) => {
					activeOrder = updated;
					if (updated.status === 'paid') {
						ui.toast({
							title: `Payment received! +${formatUnits(updated.creditsToGrant)} AI credits added.`
						});
						void bdgoAi.fetchOrders();
					}
				})
				.catch(() => {
					/* ignore transient poll errors */
				});
		}, 4000);
		return () => clearInterval(timer);
	});

	function formatUnits(v: string | number | undefined): string {
		const n = Number(v ?? 0);
		return Number.isFinite(n) ? n.toLocaleString() : String(v ?? '0');
	}

	function formatPackPrice(pack: (typeof bdgoAi.packs)[number], activeRail: PayRail): string {
		if (!pack.prices) return '';
		if (activeRail === 'lightning' && pack.prices.SAT) {
			return `${formatUnits(pack.prices.SAT)} sats`;
		}
		if (activeRail === 'lak' && pack.prices.LAK) {
			return `${formatUnits(pack.prices.LAK)} LAK`;
		}
		if (activeRail === 'thb' && pack.prices.THB) {
			return `${formatUnits(pack.prices.THB)} THB`;
		}
		return '';
	}

	function formatResetLocal(iso?: string): string {
		if (!iso) return '';
		try {
			return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
		} catch {
			return '';
		}
	}

	async function startTopup() {
		errorMsg = null;
		slipResult = null;
		creating = true;
		try {
			const customNum = Number(customAmount.trim());
			const useCustom = customAmount.trim().length > 0 && Number.isFinite(customNum) && customNum > 0;

			if (rail === 'lightning') {
				const res = await bdgoAi.createLightningTopup(
					useCustom ? { amountSats: Math.floor(customNum) } : { packId: selectedPackId || undefined }
				);
				activeOrder = res.order;
				activeQrPayload = res.invoice;
				activeProvider = res.provider;
			} else {
				const currency = rail === 'lak' ? 'LAK' : 'THB';
				const res = await bdgoAi.createBankQrTopup(
					useCustom
						? { currency, amountMinor: Math.floor(customNum) }
						: { currency, packId: selectedPackId || undefined }
				);
				activeOrder = res.order;
				activeQrPayload = res.qrString;
				activeProvider = res.provider;
			}
			void bdgoAi.fetchOrders();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Could not create top-up order';
		} finally {
			creating = false;
		}
	}

	async function manualCheckStatus() {
		if (!activeOrder || checking) return;
		checking = true;
		errorMsg = null;
		try {
			const updated = await bdgoAi.checkOrder(activeOrder.id);
			activeOrder = updated;
			if (updated.status === 'paid') {
				ui.toast({ title: `Paid! +${formatUnits(updated.creditsToGrant)} AI credits added.` });
				void bdgoAi.fetchOrders();
			} else {
				ui.toast({ title: `Order status: ${updated.status}` });
			}
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Status check failed';
		} finally {
			checking = false;
		}
	}

	async function copyPayload() {
		if (!activeQrPayload) return;
		try {
			await navigator.clipboard.writeText(activeQrPayload);
			copied = true;
			setTimeout(() => (copied = false), 1800);
		} catch {
			/* ignore */
		}
	}

	function fileToDataUrl(file: File): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result ?? ''));
			reader.onerror = reject;
			reader.readAsDataURL(file);
		});
	}

	async function handleSlipSelected(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file || !activeOrder) return;
		uploadingSlip = true;
		errorMsg = null;
		slipResult = null;
		try {
			const dataUrl = await fileToDataUrl(file);
			const res = await bdgoAi.uploadOrderSlip(activeOrder.id, dataUrl);
			slipResult = {
				status: res.status,
				autoApproved: res.autoApproved,
				reason: res.verification?.reason
			};
			activeOrder = { ...activeOrder, status: res.status };
			if (res.autoApproved || res.status === 'paid') {
				ui.toast({ title: 'Bank slip verified! Credits added.' });
			} else {
				ui.toast({ title: 'Slip submitted for verification.' });
			}
			void bdgoAi.fetchOrders();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Slip upload failed';
		} finally {
			uploadingSlip = false;
			input.value = '';
		}
	}

	function resetOrder() {
		activeOrder = null;
		activeQrPayload = '';
		activeProvider = '';
		slipResult = null;
		errorMsg = null;
	}
</script>

<Modal bind:open={bdgoAi.topupOpen} title="Top Up AI Credits" maxWidth="max-w-lg">
	<div class="space-y-4">
		<!-- Live Balance Strip -->
		<div
			class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-4 py-3"
		>
			<div>
				<div class="text-muted text-[10px] font-semibold tracking-wider uppercase">
					Current Balance
				</div>
				<div class="mt-0.5 flex items-baseline gap-1.5">
					<span class="text-lg font-bold text-[var(--fg)]">
						{formatUnits(bdgoAi.balanceUnits ?? '0')}
					</span>
					<span class="text-muted text-xs">credits (sats)</span>
				</div>
			</div>
			{#if bdgoAi.freeTier && typeof bdgoAi.freeTier.remaining === 'number'}
				<div class="text-right">
					<span
						class="inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold {bdgoAi.freeTier
							.remaining > 0
							? 'bg-[var(--accent-dim)] text-[var(--accent)]'
							: 'bg-amber-500/15 text-amber-500'}"
					>
						{#if bdgoAi.freeTier.remaining > 0}
							Free today: {bdgoAi.freeTier.remaining}/{bdgoAi.freeTier.limit ?? 2}
						{:else}
							Free quota used
						{/if}
					</span>
					{#if bdgoAi.freeTier.resetsAt}
						<div class="text-muted mt-0.5 text-[10px]">
							Resets at {formatResetLocal(bdgoAi.freeTier.resetsAt)}
						</div>
					{/if}
				</div>
			{/if}
		</div>

		{#if errorMsg}
			<div
				class="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
			>
				{errorMsg}
			</div>
		{/if}

		{#if activeOrder}
			<!-- Active Payment QR / Invoice View -->
			<div class="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
				<div class="flex items-center justify-between gap-2">
					<div>
						<div class="text-xs font-semibold text-[var(--fg)]">
							{activeOrder.rail === 'lightning'
								? 'Bitcoin Lightning Invoice'
								: `Bank QR (${activeOrder.currency})`}
						</div>
						<div class="text-muted text-[11px]">
							+{formatUnits(activeOrder.creditsToGrant)} credits • {formatUnits(
								activeOrder.amountMinor
							)}
							{activeOrder.currency}
						</div>
					</div>
					<span
						class="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase {activeOrder.status ===
						'paid'
							? 'bg-emerald-500/15 text-emerald-500'
							: activeOrder.status === 'pending'
								? 'bg-amber-500/15 text-amber-500'
								: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
					>
						{activeOrder.status}
					</span>
				</div>

				{#if activeOrder.status === 'paid'}
					<div
						class="flex flex-col items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-6 text-center"
					>
						<Icon name="check-circle-2" size={28} class="text-emerald-500" />
						<div class="text-sm font-bold text-emerald-500">Payment Confirmed</div>
						<p class="text-muted text-xs">
							+{formatUnits(activeOrder.creditsToGrant)} credits have been added to your account.
						</p>
						<button
							type="button"
							onclick={resetOrder}
							class="btn-accent mt-1 rounded-full px-4 py-1.5 text-xs font-semibold"
						>
							Done
						</button>
					</div>
				{:else}
					<!-- Offline Scannable SVG QR -->
					{#if qr}
						<div class="flex flex-col items-center gap-2 py-1">
							<div class="rounded-2xl bg-white p-3 shadow-sm">
								<svg
									viewBox={`0 0 ${qr.size} ${qr.size}`}
									class="h-48 w-48"
									role="img"
									aria-label="Payment QR Code"
								>
									<rect width={qr.size} height={qr.size} fill="#ffffff" />
									{#each qr.modules as row, y (y)}
										{#each row as cell, x (x)}
											{#if cell}
												<rect {x} {y} width="1" height="1" fill="#111114" />
											{/if}
										{/each}
									{/each}
								</svg>
							</div>
							<span class="text-muted text-[10px]">
								Provider: {activeProvider || activeOrder.rail}
							</span>
						</div>
					{/if}

					<!-- Copy Invoice / QR Payload + Refresh Status -->
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							onclick={copyPayload}
							class="btn-ghost inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
						>
							<Icon name={copied ? 'check' : 'copy'} size={13} />
							{copied
								? 'Copied!'
								: activeOrder.rail === 'lightning'
									? 'Copy BOLT11 Invoice'
									: 'Copy QR Payload'}
						</button>
						<button
							type="button"
							onclick={manualCheckStatus}
							disabled={checking}
							class="btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50"
						>
							<Icon name="refresh-cw" size={13} class={checking ? 'animate-spin' : ''} />
							Check Status
						</button>
					</div>

					<!-- Bank QR Slip Upload for Instant Verification -->
					{#if activeOrder.rail === 'bank_qr'}
						<div
							class="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3"
						>
							<input
								bind:this={slipInputEl}
								type="file"
								accept="image/*"
								onchange={handleSlipSelected}
								class="hidden"
							/>
							<div class="flex items-center justify-between gap-2">
								<div>
									<div class="text-xs font-semibold text-[var(--fg)]">Already transferred?</div>
									<div class="text-muted text-[11px]">
										Upload your bank slip screenshot for instant auto-verification.
									</div>
								</div>
								<button
									type="button"
									onclick={() => slipInputEl?.click()}
									disabled={uploadingSlip}
									class="btn-accent shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
								>
									{uploadingSlip ? 'Verifying…' : 'Upload Slip'}
								</button>
							</div>
							{#if slipResult}
								<div class="text-muted text-[11px]">
									Status: <strong class="text-[var(--fg)]">{slipResult.status}</strong>
									{#if slipResult.reason}
										— {slipResult.reason}
									{/if}
								</div>
							{/if}
						</div>
					{:else}
						<div class="text-muted flex items-center justify-center gap-1.5 text-[11px]">
							<span class="h-2 w-2 animate-pulse rounded-full bg-amber-400"></span>
							Waiting for Lightning payment (auto-checking every 4s)…
						</div>
					{/if}

					<button
						type="button"
						onclick={resetOrder}
						class="text-muted hover:text-fg w-full text-center text-[11px] underline-offset-2 hover:underline"
					>
						← Choose a different pack or payment method
					</button>
				{/if}
			</div>
		{:else}
			<!-- Step 1: Dynamic Payment Rail Picker (driven by /v1/billing/payment-methods) -->
			<div class="space-y-2">
				<div class="text-muted text-[10px] font-semibold tracking-wider uppercase">
					1. Payment Method
				</div>
				{#if loadingPacks && availableRails.length === 0}
					<div class="text-muted py-2 text-center text-xs">Loading available payment methods…</div>
				{:else if availableRails.length === 0}
					<div
						class="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-500"
					>
						No payment methods are currently enabled on this <code class="text-[11px]"
							>bdgo-ai-service</code
						> server.
					</div>
				{:else}
					<div
						class="grid gap-2 {availableRails.length === 1
							? 'grid-cols-1'
							: availableRails.length === 2
								? 'grid-cols-2'
								: 'grid-cols-3'}"
					>
						{#each availableRails as opt (opt.id)}
							<button
								type="button"
								onclick={() => (rail = opt.id)}
								class="flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 text-xs font-semibold transition {rail ===
								opt.id
									? 'border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--fg)]'
									: 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-2)]'}"
							>
								<Icon name={opt.icon} size={15} class={opt.iconClass} />
								<span>{opt.label}</span>
								{#if opt.sub}
									<span class="text-muted text-[10px] font-normal">{opt.sub}</span>
								{/if}
							</button>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Step 2: Credit Packs -->
			<div class="space-y-2">
				<div class="text-muted text-[10px] font-semibold tracking-wider uppercase">
					2. Select Credit Pack
				</div>
				{#if loadingPacks && bdgoAi.packs.length === 0}
					<div class="text-muted py-4 text-center text-xs">Loading packs from bdgo-ai-service…</div>
				{:else if bdgoAi.packs.length > 0}
					<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
						{#each bdgoAi.packs as pack (pack.id)}
							{@const active = !customAmount.trim() && selectedPackId === pack.id}
							<button
								type="button"
								onclick={() => {
									selectedPackId = pack.id;
									customAmount = '';
								}}
								class="flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition {active
									? 'border-[var(--accent)] bg-[var(--accent-dim)]/70'
									: 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]'}"
							>
								<span class="text-xs font-bold text-[var(--fg)]">
									{pack.label ?? pack.name ?? pack.id}
								</span>
								<span class="text-accent text-sm font-bold">
									{formatUnits(pack.credits)} <span class="text-[10px] font-normal">credits</span>
								</span>
								{#if formatPackPrice(pack, rail)}
									<span class="text-muted text-[11px] font-medium">
										{formatPackPrice(pack, rail)}
									</span>
								{/if}
							</button>
						{/each}
					</div>
				{/if}

				<!-- Optional Custom Amount -->
				<label class="block pt-1">
					<span class="text-muted text-[11px]">
						Or custom amount ({rail === 'lightning'
							? 'sats'
							: rail === 'lak'
								? 'LAK'
								: 'THB satang/minor'})
					</span>
					<input
						type="number"
						min="1"
						bind:value={customAmount}
						placeholder={rail === 'lightning' ? 'e.g. 5000 sats' : 'Leave blank to use pack'}
						class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-xs"
					/>
				</label>
			</div>

			<button
				type="button"
				onclick={startTopup}
				disabled={creating ||
					availableRails.length === 0 ||
					(!selectedPackId && !customAmount.trim())}
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold disabled:opacity-50"
			>
				<Icon name={rail === 'lightning' ? 'zap' : 'qr-code'} size={14} />
				{creating
					? 'Generating invoice…'
					: rail === 'lightning'
						? 'Generate Lightning Invoice'
						: `Generate ${rail.toUpperCase()} Bank QR`}
			</button>
		{/if}

		<!-- Recent Orders -->
		{#if bdgoAi.orders.length > 0}
			<div class="space-y-1.5 border-t border-[var(--border)] pt-3">
				<div class="text-muted text-[10px] font-semibold tracking-wider uppercase">
					Recent Top-Up Orders
				</div>
				<div class="max-h-32 space-y-1 overflow-y-auto">
					{#each bdgoAi.orders.slice(0, 5) as ord (ord.id)}
						<div
							class="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-2)]/60 px-2.5 py-1.5 text-[11px]"
						>
							<span class="truncate font-medium text-[var(--fg)]">
								+{formatUnits(ord.creditsToGrant)} credits ({ord.rail})
							</span>
							<span
								class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize {ord.status ===
								'paid'
									? 'bg-emerald-500/15 text-emerald-500'
									: 'bg-[var(--surface)] text-[var(--muted)]'}"
							>
								{ord.status}
							</span>
						</div>
					{/each}
				</div>
			</div>
		{/if}
	</div>
</Modal>
