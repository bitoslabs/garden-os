<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import {
		sales,
		type CsaSubscription,
		type CsaFrequency,
		type CsaStatus
	} from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	const lang = $derived(locale());
	const activeCurrency = $derived(settings.state.locale.currency || 'USD');

	const FREQUENCIES: { id: CsaFrequency; label: string }[] = [
		{ id: 'weekly', label: 'Weekly' },
		{ id: 'biweekly', label: 'Bi-weekly' },
		{ id: 'monthly', label: 'Monthly' }
	];

	const STATUS_BADGE: Record<CsaStatus, string> = {
		active: 'bg-[var(--positive)]/15 text-positive',
		paused: 'bg-amber-500/15 text-amber-400',
		cancelled: 'bg-[var(--negative)]/15 text-negative'
	};

	let statusFilter = $state<'all' | CsaStatus>('all');
	let skipInputs = $state<Record<string, string>>({});

	const filteredSubs = $derived(
		statusFilter === 'all'
			? sales.state.csaSubscriptions
			: sales.state.csaSubscriptions.filter((s) => s.status === statusFilter)
	);

	// Group active non-skipped boxes by upcoming delivery date
	const upcomingByDate = $derived.by(() => {
		const groups = new Map<
			string,
			{ deliveryDate: string; count: number; revenue: number; currency: string; plans: string[] }
		>();
		for (const sub of sales.state.csaSubscriptions) {
			if (sub.status !== 'active') continue;
			const day = sub.nextDeliveryAt.slice(0, 10);
			if ((sub.skipDates ?? []).includes(day)) continue;
			const existing = groups.get(day) ?? {
				deliveryDate: day,
				count: 0,
				revenue: 0,
				currency: sub.currency,
				plans: []
			};
			existing.count += 1;
			existing.revenue = Math.round((existing.revenue + sub.pricePerBox) * 100) / 100;
			if (!existing.plans.includes(sub.planName)) existing.plans.push(sub.planName);
			groups.set(day, existing);
		}
		return Array.from(groups.values()).sort((a, b) =>
			a.deliveryDate.localeCompare(b.deliveryDate)
		);
	});

	function fmtMoney(amount: number, cur = activeCurrency) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	function freqLabel(f: CsaFrequency): string {
		return FREQUENCIES.find((x) => x.id === f)?.label ?? f;
	}

	// ---- Create / Edit CSA Modal ----
	let modalOpen = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		customerId: '',
		planName: '',
		frequency: 'weekly' as CsaFrequency,
		pricePerBox: 0,
		nextDeliveryAt: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
		status: 'active' as CsaStatus,
		notes: ''
	});

	function openCreate() {
		editingId = null;
		form = {
			customerId: sales.state.customers[0]?.id ?? '',
			planName: 'Weekly Seasonal Harvest Box',
			frequency: 'weekly',
			pricePerBox: activeCurrency === 'LAK' ? 250_000 : 20,
			nextDeliveryAt: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
			status: 'active',
			notes: ''
		};
		modalOpen = true;
	}

	function openEdit(sub: CsaSubscription) {
		editingId = sub.id;
		form = {
			customerId: sub.customerId,
			planName: sub.planName,
			frequency: sub.frequency,
			pricePerBox: sub.pricePerBox,
			nextDeliveryAt: sub.nextDeliveryAt.slice(0, 10),
			status: sub.status,
			notes: sub.notes ?? ''
		};
		modalOpen = true;
	}

	function saveSubscription() {
		if (!form.customerId) {
			ui.warn('Select a customer for this CSA share');
			return;
		}
		if (!form.planName.trim() || form.pricePerBox <= 0) {
			ui.warn('Plan name and positive price per box are required');
			return;
		}
		const existing = editingId
			? sales.state.csaSubscriptions.find((s) => s.id === editingId)
			: null;
		sales.upsertCsaSubscription({
			id: editingId ?? undefined,
			customerId: form.customerId,
			planName: form.planName.trim(),
			frequency: form.frequency,
			pricePerBox: Number(form.pricePerBox),
			currency: existing?.currency ?? activeCurrency,
			nextDeliveryAt: form.nextDeliveryAt,
			status: form.status,
			skipDates: existing?.skipDates ?? [],
			notes: form.notes.trim() || null
		});
		ui.success(editingId ? 'CSA subscription updated' : 'CSA subscription created');
		modalOpen = false;
	}

	function addSkipDate(subId: string) {
		const val = skipInputs[subId];
		if (!val) return;
		sales.toggleSkipDate(subId, val);
		skipInputs[subId] = '';
		ui.info(`Updated vacation skip date (${val})`);
	}
</script>

<div class="space-y-6">
	<!-- Upcoming Delivery Box Summary -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="calendar-check" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Upcoming CSA Delivery Cycle</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Active boxes scheduled for packing (automatically excludes paused members and vacation skip dates).
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<span class="rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
					{sales.upcomingCsaDueCount} box{sales.upcomingCsaDueCount === 1 ? '' : 'es'} due next cycle
				</span>
				<span class="rounded-full bg-[var(--positive)]/15 px-3 py-1 text-xs font-semibold text-positive tabular-nums">
					Est. MRR: {fmtMoney(sales.csaMonthlyRecurringRevenue)}
				</span>
			</div>
		</div>

		{#if upcomingByDate.length}
			<div class="grid grid-cols-1 gap-3 md:grid-cols-3">
				{#each upcomingByDate as bucket (bucket.deliveryDate)}
					<div class="border-app rounded-2xl border bg-[var(--surface-2)]/50 p-4">
						<div class="flex items-center justify-between">
							<span class="text-muted text-xs font-semibold uppercase tracking-wider">
								{date(bucket.deliveryDate, lang)}
							</span>
							<span class="font-bold tabular-nums text-[var(--accent)]">
								{bucket.count} box{bucket.count === 1 ? '' : 'es'}
							</span>
						</div>
						<div class="display-font mt-1 text-lg font-bold tabular-nums">
							{fmtMoney(bucket.revenue, bucket.currency)}
						</div>
						<div class="text-muted mt-1.5 truncate text-[11px]">
							{bucket.plans.join(' · ')}
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="text-muted rounded-2xl bg-[var(--surface-2)]/40 py-5 text-center text-xs">
				No active CSA boxes scheduled for the upcoming cycle.
			</div>
		{/if}
	</GlassCard>

	<!-- CSA Subscriptions Directory -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="repeat" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">CSA Share Plans & Subscriptions</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Manage weekly, bi-weekly, and monthly farm box memberships, status holds, and vacation skip dates.
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<div class="flex rounded-xl bg-[var(--surface-2)] p-1 text-xs">
					{#each ['all', 'active', 'paused', 'cancelled'] as st (st)}
						<button
							type="button"
							class="rounded-lg px-2.5 py-1 font-semibold capitalize transition {statusFilter === st
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'text-muted hover:text-[var(--fg)]'}"
							onclick={() => (statusFilter = st as 'all' | CsaStatus)}
						>
							{st}
						</button>
					{/each}
				</div>

				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
					onclick={openCreate}
				>
					<Icon name="plus" size={14} />New CSA Plan
				</button>
			</div>
		</div>

		{#if filteredSubs.length}
			<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
				{#each filteredSubs as sub (sub.id)}
					{@const customer = sales.customerById[sub.customerId]}
					{@const isNextSkipped = (sub.skipDates ?? []).includes(sub.nextDeliveryAt.slice(0, 10))}
					<div class="border-app rounded-2xl border bg-[var(--surface-2)]/50 p-4">
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0">
								<div class="flex flex-wrap items-center gap-1.5">
									<span class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase {STATUS_BADGE[sub.status]}">
										{sub.status}
									</span>
									<span class="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-semibold">
										{freqLabel(sub.frequency)}
									</span>
									{#if isNextSkipped && sub.status === 'active'}
										<span class="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
											Next Cycle Skipped
										</span>
									{/if}
								</div>
								<div class="mt-1 font-semibold">{sub.planName}</div>
								<div class="text-muted text-xs">
									{customer?.name ?? 'Unknown Member'}
									{#if customer?.deliveryZone}· {customer.deliveryZone}{/if}
								</div>
							</div>

							<div class="text-right">
								<div class="display-font text-base font-bold tabular-nums">
									{fmtMoney(sub.pricePerBox, sub.currency)}
								</div>
								<div class="text-muted-2 text-[10px]">per box</div>
							</div>
						</div>

						<!-- Next Delivery & Status Actions -->
						<div class="border-app mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
							<div class="text-muted flex items-center gap-1.5">
								<Icon name="calendar" size={13} />
								Next delivery: <strong class="text-[var(--fg)]">{date(sub.nextDeliveryAt, lang)}</strong>
							</div>
							<div class="flex items-center gap-1">
								{#if sub.status === 'active'}
									<button
										type="button"
										class="btn-ghost rounded-lg px-2 py-1 text-[11px] font-semibold text-amber-400"
										onclick={() => {
											sales.setCsaStatus(sub.id, 'paused');
											ui.info('Subscription paused');
										}}
									>
										Pause
									</button>
								{:else if sub.status === 'paused'}
									<button
										type="button"
										class="btn-ghost rounded-lg px-2 py-1 text-[11px] font-semibold text-positive"
										onclick={() => {
											sales.setCsaStatus(sub.id, 'active');
											ui.success('Subscription resumed');
										}}
									>
										Resume
									</button>
								{/if}
								{#if sub.status !== 'cancelled'}
									<button
										type="button"
										class="btn-ghost hover:text-negative rounded-lg px-2 py-1 text-[11px] font-semibold"
										onclick={() => {
											sales.setCsaStatus(sub.id, 'cancelled');
											ui.warn('Subscription cancelled');
										}}
									>
										Cancel
									</button>
								{/if}
								<button
									type="button"
									class="btn-ghost rounded-lg p-1.5"
									aria-label="Edit CSA subscription"
									onclick={() => openEdit(sub)}
								>
									<Icon name="pencil" size={13} />
								</button>
								<button
									type="button"
									class="btn-ghost hover:text-negative rounded-lg p-1.5"
									aria-label="Delete CSA subscription"
									onclick={() => {
										sales.deleteCsaSubscription(sub.id);
										ui.info('Subscription deleted');
									}}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</div>
						</div>

						<!-- Vacation Skip-Date Picker -->
						<div class="border-app mt-3 border-t pt-3">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<span class="text-muted text-[11px] font-medium">Vacation Skip Dates</span>
								<div class="flex items-center gap-1.5">
									<input
										type="date"
										bind:value={skipInputs[sub.id]}
										class="input-glass rounded-lg px-2 py-1 text-[11px]"
									/>
									<button
										type="button"
										class="btn-ghost rounded-lg border border-[var(--border)] px-2 py-1 text-[11px] font-semibold"
										onclick={() => addSkipDate(sub.id)}
									>
										Skip Date
									</button>
								</div>
							</div>

							{#if sub.skipDates?.length}
								<div class="mt-2 flex flex-wrap gap-1.5">
									{#each sub.skipDates as sd (sd)}
										<button
											type="button"
											class="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-400 hover:bg-amber-500/25"
											title="Click to remove skip date"
											onclick={() => sales.toggleSkipDate(sub.id, sd)}
										>
											<span>{sd}</span>
											<Icon name="x" size={11} />
										</button>
									{/each}
								</div>
							{:else}
								<p class="text-muted-2 mt-1 text-[11px]">No vacation holds scheduled.</p>
							{/if}
						</div>

						{#if sub.notes}
							<p class="text-muted mt-2 text-[11px] italic">{sub.notes}</p>
						{/if}
					</div>
				{/each}
			</div>
		{:else}
			<EmptyState
				icon="repeat"
				title="No CSA subscriptions found"
				description="Create a recurring weekly, bi-weekly, or monthly produce box subscription for your farm members."
			/>
		{/if}
	</GlassCard>
</div>

<!-- Create / Edit CSA Subscription Modal -->
<Modal bind:open={modalOpen} title={editingId ? 'Edit CSA Subscription' : 'New CSA Subscription'}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Member / Customer</span>
			<select bind:value={form.customerId} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
				<option value="">Select customer...</option>
				{#each sales.state.customers as c (c.id)}
					<option value={c.id}>{c.name} ({c.customerType})</option>
				{/each}
			</select>
		</label>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Box Plan Name</span>
			<input
				type="text"
				bind:value={form.planName}
				placeholder="e.g., Family Organic Produce Share (5 kg)"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Frequency</span>
				<select bind:value={form.frequency} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each FREQUENCIES as f (f.id)}
						<option value={f.id}>{f.label}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Price / Box ({activeCurrency})</span>
				<input
					type="number"
					min="0"
					step="0.5"
					bind:value={form.pricePerBox}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
		</div>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Next Delivery Date</span>
				<input
					type="date"
					bind:value={form.nextDeliveryAt}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Status</span>
				<select bind:value={form.status} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					<option value="active">Active</option>
					<option value="paused">Paused</option>
					<option value="cancelled">Cancelled</option>
				</select>
			</label>
		</div>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Preferences / Box Notes</span>
			<input
				type="text"
				bind:value={form.notes}
				placeholder="Item swaps, allergies, pickup drop-off point..."
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (modalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveSubscription}>
				Save Plan
			</button>
		</div>
	{/snippet}
</Modal>
