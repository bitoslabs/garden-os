<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import {
		sales,
		type AreaUnit,
		type HarvestQuality,
		type OutgrowerMember,
		type Unit
	} from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, date } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';

	const lang = $derived(locale());
	const activeCurrency = $derived(settings.state.locale.currency || 'USD');

	const AREA_UNITS: AreaUnit[] = ['rai', 'ha', 'm²', 'acre'];
	const UNITS: Unit[] = ['kg', 'ton', 'bunch', 'piece', 'liter'];
	const QUALITIES: HarvestQuality[] = ['A', 'B', 'C'];

	function fmtMoney(amount: number, cur = activeCurrency) {
		return currency(amount, cur, lang, {
			minimumFractionDigits: cur === 'LAK' ? 0 : 2,
			maximumFractionDigits: cur === 'LAK' ? 0 : 2
		});
	}

	// ---- Member Farmer Modal ----
	let memberModalOpen = $state(false);
	let editingMemberId = $state<string | null>(null);
	let memberForm = $state({
		name: '',
		village: '',
		phone: '',
		area: 2,
		areaUnit: 'rai' as AreaUnit,
		primaryCropsCsv: '',
		creditBalance: 0,
		active: true,
		notes: ''
	});

	function openCreateMember() {
		editingMemberId = null;
		memberForm = {
			name: '',
			village: '',
			phone: '',
			area: 2,
			areaUnit: 'rai',
			primaryCropsCsv: '',
			creditBalance: 0,
			active: true,
			notes: ''
		};
		memberModalOpen = true;
	}

	function openEditMember(m: OutgrowerMember) {
		editingMemberId = m.id;
		memberForm = {
			name: m.name,
			village: m.village ?? '',
			phone: m.phone ?? '',
			area: m.area,
			areaUnit: m.areaUnit,
			primaryCropsCsv: (m.primaryCrops ?? []).join(', '),
			creditBalance: m.creditBalance,
			active: m.active,
			notes: m.notes ?? ''
		};
		memberModalOpen = true;
	}

	function saveMember() {
		if (!memberForm.name.trim()) {
			ui.warn('Member farmer name is required');
			return;
		}
		const primaryCrops = memberForm.primaryCropsCsv
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);
		sales.upsertOutgrower({
			id: editingMemberId ?? undefined,
			name: memberForm.name.trim(),
			village: memberForm.village.trim() || null,
			phone: memberForm.phone.trim() || null,
			area: Math.max(0, Number(memberForm.area) || 0),
			areaUnit: memberForm.areaUnit,
			primaryCrops,
			creditBalance: Math.max(0, Number(memberForm.creditBalance) || 0),
			currency: activeCurrency,
			active: memberForm.active,
			notes: memberForm.notes.trim() || null
		});
		ui.success(editingMemberId ? 'Outgrower updated' : 'Outgrower member added');
		memberModalOpen = false;
	}

	// ---- Collection-Center Intake & Settlement Form ----
	let intakeForm = $state({
		memberId: sales.state.outgrowers[0]?.id ?? '',
		cropId: garden.state.crops[0]?.id ?? '',
		cropName: garden.state.crops[0]?.name ?? 'Heirloom Tomato',
		quantity: 50,
		unit: 'kg' as Unit,
		quality: 'A' as HarvestQuality,
		unitPrice: (settings.state.locale.currency || 'USD') === 'LAK' ? 25_000 : 1.8,
		inputCreditDeduction: 0,
		transportFee: 0,
		settled: true,
		notes: ''
	});

	const selectedMember = $derived(
		intakeForm.memberId ? (sales.outgrowerById[intakeForm.memberId] ?? null) : null
	);
	const previewGross = $derived(
		Math.round((Number(intakeForm.quantity) || 0) * (Number(intakeForm.unitPrice) || 0) * 100) / 100
	);
	const previewNet = $derived(
		Math.max(
			0,
			Math.round(
				(previewGross -
					(Number(intakeForm.inputCreditDeduction) || 0) -
					(Number(intakeForm.transportFee) || 0)) *
					100
			) / 100
		)
	);

	function onCropSelect(cropId: string) {
		intakeForm.cropId = cropId;
		const found = garden.state.crops.find((c) => c.id === cropId);
		if (found) intakeForm.cropName = found.name;
	}

	function submitIntake() {
		if (!intakeForm.memberId) {
			ui.warn('Select an outgrower member');
			return;
		}
		if (!intakeForm.cropName.trim() || intakeForm.quantity <= 0) {
			ui.warn('Crop name and positive intake quantity are required');
			return;
		}
		const res = sales.recordOutgrowerIntake({
			memberId: intakeForm.memberId,
			cropId: intakeForm.cropId || null,
			cropName: intakeForm.cropName.trim(),
			quantity: Number(intakeForm.quantity),
			unit: intakeForm.unit,
			quality: intakeForm.quality,
			unitPrice: Number(intakeForm.unitPrice) || 0,
			inputCreditDeduction: Number(intakeForm.inputCreditDeduction) || 0,
			transportFee: Number(intakeForm.transportFee) || 0,
			currency: activeCurrency,
			settled: intakeForm.settled,
			generateFinance: true,
			notes: intakeForm.notes.trim() || null
		});
		if (!res.ok) {
			ui.error('Intake failed', res.error);
			return;
		}
		ui.success(
			res.intake.settled
				? `Intake settled & payout recorded (${fmtMoney(res.intake.netPayout, res.intake.currency)})`
				: `Intake recorded (pending settlement: ${fmtMoney(res.intake.netPayout, res.intake.currency)})`
		);
		intakeForm.inputCreditDeduction = 0;
		intakeForm.transportFee = 0;
		intakeForm.notes = '';
	}

	// ---- Settlement Ledger Filter & CSV Export ----
	let settledFilter = $state<'all' | 'pending' | 'settled'>('all');

	const filteredIntakes = $derived(
		sales.state.outgrowerIntakes.filter((i) => {
			if (settledFilter === 'pending') return !i.settled;
			if (settledFilter === 'settled') return i.settled;
			return true;
		})
	);

	function csvEscape(v: string | number | boolean | null | undefined): string {
		const s = v === null || v === undefined ? '' : String(v);
		return `"${s.replaceAll('"', '""')}"`;
	}

	function exportSettlementCsv() {
		if (typeof window === 'undefined') return;
		const rows: string[][] = [
			[
				'Date',
				'Member Farmer',
				'Village',
				'Crop',
				'Qty',
				'Unit',
				'Grade',
				'Unit Price',
				'Gross Amount',
				'Credit Deduction',
				'Transport Fee',
				'Net Payout',
				'Currency',
				'Status',
				'Finance ID'
			]
		];
		for (const i of filteredIntakes) {
			const m = sales.outgrowerById[i.memberId];
			rows.push([
				i.receivedAt.slice(0, 10),
				m?.name ?? i.memberId,
				m?.village ?? '',
				i.cropName,
				String(i.quantity),
				i.unit,
				i.quality,
				String(i.unitPrice),
				String(i.grossAmount),
				String(i.inputCreditDeduction),
				String(i.transportFee),
				String(i.netPayout),
				i.currency,
				i.settled ? 'SETTLED' : 'PENDING',
				i.financeId ?? ''
			]);
		}
		const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `coop-outgrower-settlements-${new Date().toISOString().slice(0, 10)}.csv`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
		ui.success('Exported cooperative settlement CSV');
	}
</script>

<div class="space-y-6">
	<!-- Summary KPIs -->
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		<GlassCard class="p-4">
			<div class="text-muted text-[11px] font-semibold uppercase tracking-wider">Active Members</div>
			<div class="display-font mt-1 text-2xl font-bold tabular-nums">
				{sales.activeOutgrowerCount}
				<span class="text-muted text-xs font-normal">/ {sales.state.outgrowers.length}</span>
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-muted text-[11px] font-semibold uppercase tracking-wider">Total Intake Volume</div>
			<div class="display-font mt-1 text-2xl font-bold tabular-nums">
				{sales.totalOutgrowerIntakeQty} <span class="text-muted text-xs font-normal">units</span>
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-muted text-[11px] font-semibold uppercase tracking-wider">Pending Payouts</div>
			<div class="display-font mt-1 text-2xl font-bold tabular-nums text-amber-400">
				{fmtMoney(sales.pendingOutgrowerPayouts)}
			</div>
		</GlassCard>
		<GlassCard class="p-4">
			<div class="text-muted text-[11px] font-semibold uppercase tracking-wider">Settled Payouts</div>
			<div class="display-font mt-1 text-2xl font-bold tabular-nums text-positive">
				{fmtMoney(sales.settledOutgrowerPayouts)}
			</div>
		</GlassCard>
	</div>

	<!-- Collection-Center Intake & Settlement Form -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="scale" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Collection-Center Intake & Net Settlement</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Weigh & grade outgrower deliveries, automatically deduct input credit advances and transport fees, and record net payouts.
				</p>
			</div>
			{#if selectedMember}
				<span class="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold">
					Credit Advance Balance:
					<strong class="text-amber-400 tabular-nums">
						{fmtMoney(selectedMember.creditBalance, selectedMember.currency)}
					</strong>
				</span>
			{/if}
		</div>

		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
			<label class="block">
				<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Member Farmer</span>
				<select bind:value={intakeForm.memberId} class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-xs">
					<option value="">Select member...</option>
					{#each sales.state.outgrowers as m (m.id)}
						<option value={m.id}>{m.name} {m.village ? `(${m.village})` : ''}</option>
					{/each}
				</select>
			</label>

			<label class="block">
				<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Crop Name</span>
				<div class="mt-1 flex gap-1.5">
					{#if garden.state.crops.length}
						<select
							value={intakeForm.cropId}
							onchange={(e) => onCropSelect((e.currentTarget as HTMLSelectElement).value)}
							class="input-glass w-1/2 rounded-xl px-2 py-2 text-xs"
						>
							<option value="">Custom</option>
							{#each garden.state.crops as c (c.id)}
								<option value={c.id}>{c.name}</option>
							{/each}
						</select>
					{/if}
					<input
						type="text"
						bind:value={intakeForm.cropName}
						placeholder="Crop name"
						class="input-glass flex-1 rounded-xl px-2.5 py-2 text-xs"
					/>
				</div>
			</label>

			<div class="grid grid-cols-3 gap-2">
				<label class="block">
					<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Qty</span>
					<input
						type="number"
						min="0.1"
						step="1"
						bind:value={intakeForm.quantity}
						class="input-glass mt-1 w-full rounded-xl px-2 py-2 text-xs tabular-nums"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Unit</span>
					<select bind:value={intakeForm.unit} class="input-glass mt-1 w-full rounded-xl px-1.5 py-2 text-xs">
						{#each UNITS as u (u)}
							<option value={u}>{u}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Grade</span>
					<select bind:value={intakeForm.quality} class="input-glass mt-1 w-full rounded-xl px-1.5 py-2 text-xs">
						{#each QUALITIES as q (q)}
							<option value={q}>{q}</option>
						{/each}
					</select>
				</label>
			</div>

			<label class="block">
				<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Unit Price ({activeCurrency})</span>
				<input
					type="number"
					min="0"
					step="0.1"
					bind:value={intakeForm.unitPrice}
					class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-xs tabular-nums"
				/>
			</label>

			<label class="block">
				<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Input Credit Deduction</span>
				<input
					type="number"
					min="0"
					step="0.5"
					bind:value={intakeForm.inputCreditDeduction}
					class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-xs tabular-nums"
				/>
			</label>

			<label class="block">
				<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Transport Fee</span>
				<input
					type="number"
					min="0"
					step="0.5"
					bind:value={intakeForm.transportFee}
					class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-xs tabular-nums"
				/>
			</label>

			<label class="block lg:col-span-2">
				<span class="text-muted text-[11px] font-semibold uppercase tracking-wider">Intake Notes</span>
				<input
					type="text"
					bind:value={intakeForm.notes}
					placeholder="Crate count, moisture, quality remarks..."
					class="input-glass mt-1 w-full rounded-xl px-3 py-2 text-xs"
				/>
			</label>
		</div>

		<!-- Live Net Payout Preview Bar -->
		<div class="border-app mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--surface-2)]/60 p-4">
			<div class="flex flex-wrap items-center gap-5 text-xs">
				<div>
					<div class="text-muted-2 text-[10px] uppercase">Gross Value</div>
					<div class="font-bold tabular-nums">{fmtMoney(previewGross)}</div>
				</div>
				<div class="text-muted">−</div>
				<div>
					<div class="text-muted-2 text-[10px] uppercase">Deductions</div>
					<div class="font-semibold tabular-nums text-amber-400">
						{fmtMoney((Number(intakeForm.inputCreditDeduction) || 0) + (Number(intakeForm.transportFee) || 0))}
					</div>
				</div>
				<div class="text-muted">=</div>
				<div>
					<div class="text-muted-2 text-[10px] uppercase">Net Payout</div>
					<div class="display-font text-lg font-bold tabular-nums text-positive">
						{fmtMoney(previewNet)}
					</div>
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-3">
				<label class="flex cursor-pointer items-center gap-2 text-xs font-medium">
					<input type="checkbox" bind:checked={intakeForm.settled} class="accent-[var(--accent)]" />
					Settle & Record Payout
				</label>
				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
					onclick={submitIntake}
				>
					<Icon name="check-circle-2" size={14} />Record Intake
				</button>
			</div>
		</div>
	</GlassCard>

	<!-- Member Farmer Registry -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<div class="flex items-center gap-2">
					<Icon name="sprout" size={18} class="text-accent" />
					<h2 class="display-font text-lg font-bold">Member Farmer Registry</h2>
				</div>
				<p class="text-muted mt-0.5 text-xs">
					Track cooperative outgrower profiles, contracted land area, primary crops, and seed/fertilizer credit advances.
				</p>
			</div>
			<button
				type="button"
				class="btn-accent flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
				onclick={openCreateMember}
			>
				<Icon name="user-plus" size={14} />Add Member Farmer
			</button>
		</div>

		{#if sales.state.outgrowers.length}
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
				{#each sales.state.outgrowers as m (m.id)}
					<div class="border-app rounded-2xl border bg-[var(--surface-2)]/50 p-4">
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0">
								<div class="font-semibold">{m.name}</div>
								<div class="text-muted text-xs">
									{m.village ?? 'No village set'} · {m.area} {m.areaUnit}
								</div>
								{#if m.phone}
									<div class="text-muted-2 mt-0.5 text-[11px]">{m.phone}</div>
								{/if}
							</div>
							<div class="flex items-center gap-1.5">
								<Toggle
									checked={m.active}
									ariaLabel="Toggle outgrower active status"
									onToggle={() => sales.toggleOutgrowerActive(m.id)}
								/>
								<button
									type="button"
									class="btn-ghost rounded-lg p-1"
									aria-label="Edit member"
									onclick={() => openEditMember(m)}
								>
									<Icon name="pencil" size={13} />
								</button>
								<button
									type="button"
									class="btn-ghost hover:text-negative rounded-lg p-1"
									aria-label="Delete member"
									onclick={() => {
										sales.deleteOutgrower(m.id);
										ui.info('Member removed');
									}}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</div>
						</div>

						{#if m.primaryCrops?.length}
							<div class="mt-2.5 flex flex-wrap gap-1">
								{#each m.primaryCrops as crop (crop)}
									<span class="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-medium">
										{crop}
									</span>
								{/each}
							</div>
						{/if}

						<div class="border-app mt-3 flex items-center justify-between border-t pt-2.5 text-xs">
							<span class="text-muted">Input Credit Balance</span>
							<span class="font-bold tabular-nums {m.creditBalance > 0 ? 'text-amber-400' : 'text-positive'}">
								{fmtMoney(m.creditBalance, m.currency)}
							</span>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<EmptyState
				icon="users"
				title="No outgrower members yet"
				description="Register cooperative member farmers to log collection-center intakes and settle net payouts."
			/>
		{/if}
	</GlassCard>

	<!-- Intake & Settlement Ledger -->
	<GlassCard class="p-5">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div class="flex items-center gap-2">
				<Icon name="landmark" size={18} class="text-accent" />
				<h2 class="display-font text-lg font-bold">Intake & Settlement Ledger</h2>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<div class="flex rounded-xl bg-[var(--surface-2)] p-1 text-xs">
					{#each ['all', 'pending', 'settled'] as st (st)}
						<button
							type="button"
							class="rounded-lg px-2.5 py-1 font-semibold capitalize transition {settledFilter === st
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'text-muted hover:text-[var(--fg)]'}"
							onclick={() => (settledFilter = st as 'all' | 'pending' | 'settled')}
						>
							{st}
						</button>
					{/each}
				</div>

				<button
					type="button"
					class="btn-ghost flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
					onclick={exportSettlementCsv}
				>
					<Icon name="download" size={13} />Export Settlement CSV
				</button>
			</div>
		</div>

		{#if filteredIntakes.length}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs">
					<thead>
						<tr class="border-app text-muted border-b text-[10px] uppercase tracking-wider">
							<th class="pb-2.5 pr-3">Date</th>
							<th class="pb-2.5 pr-3">Member Farmer</th>
							<th class="pb-2.5 pr-3">Crop & Grade</th>
							<th class="pb-2.5 pr-3">Gross</th>
							<th class="pb-2.5 pr-3">Credit / Transport</th>
							<th class="pb-2.5 pr-3">Net Payout</th>
							<th class="pb-2.5 pr-3">Status</th>
							<th class="pb-2.5 text-right">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border)]">
						{#each filteredIntakes as intake (intake.id)}
							{@const m = sales.outgrowerById[intake.memberId]}
							<tr class="hover:bg-[var(--surface-2)]/40">
								<td class="text-muted py-2.5 pr-3">{date(intake.receivedAt, lang)}</td>
								<td class="py-2.5 pr-3 font-semibold">{m?.name ?? intake.memberId}</td>
								<td class="py-2.5 pr-3">
									<span class="font-medium">{intake.cropName}</span>
									<span class="text-muted ml-1 tabular-nums">
										{intake.quantity} {intake.unit} · Gr.{intake.quality}
									</span>
								</td>
								<td class="py-2.5 pr-3 tabular-nums">
									{fmtMoney(intake.grossAmount, intake.currency)}
								</td>
								<td class="text-muted py-2.5 pr-3 tabular-nums">
									−{fmtMoney(intake.inputCreditDeduction, intake.currency)} / −{fmtMoney(intake.transportFee, intake.currency)}
								</td>
								<td class="py-2.5 pr-3 font-bold tabular-nums text-positive">
									{fmtMoney(intake.netPayout, intake.currency)}
								</td>
								<td class="py-2.5 pr-3">
									<span
										class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase {intake.settled
											? 'bg-[var(--positive)]/15 text-positive'
											: 'bg-amber-500/15 text-amber-400'}"
									>
										{intake.settled ? 'Settled' : 'Pending'}
									</span>
								</td>
								<td class="py-2.5 text-right">
									<div class="inline-flex items-center gap-1">
										{#if !intake.settled}
											<button
												type="button"
												class="rounded-lg bg-[var(--positive)]/15 px-2 py-1 text-[11px] font-semibold text-positive"
												onclick={() => {
													sales.markOutgrowerIntakeSettled(intake.id);
													ui.success('Payout settled & recorded in Finance');
												}}
											>
												Mark Settled
											</button>
										{/if}
										<button
											type="button"
											class="btn-ghost hover:text-negative rounded p-1"
											aria-label="Delete intake"
											onclick={() => sales.deleteOutgrowerIntake(intake.id)}
										>
											<Icon name="trash-2" size={12} />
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
				icon="landmark"
				title="No intake records match this filter"
				description="Record a collection-center delivery above to calculate net farmer settlements."
			/>
		{/if}
	</GlassCard>
</div>

<!-- Add / Edit Member Farmer Modal -->
<Modal bind:open={memberModalOpen} title={editingMemberId ? 'Edit Member Farmer' : 'Add Outgrower Member'}>
	<div class="space-y-4">
		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Farmer Name</span>
			<input
				type="text"
				bind:value={memberForm.name}
				placeholder="e.g., Bounmy Xayavong"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>

		<div class="grid grid-cols-2 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Village / District</span>
				<input type="text" bind:value={memberForm.village} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm" />
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Phone</span>
				<input type="text" bind:value={memberForm.phone} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm" />
			</label>
		</div>

		<div class="grid grid-cols-3 gap-3">
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Area</span>
				<input
					type="number"
					min="0"
					step="0.1"
					bind:value={memberForm.area}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Unit</span>
				<select bind:value={memberForm.areaUnit} class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm">
					{#each AREA_UNITS as u (u)}
						<option value={u}>{u}</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="text-muted text-xs uppercase tracking-wider">Credit Balance</span>
				<input
					type="number"
					min="0"
					step="1"
					bind:value={memberForm.creditBalance}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
				/>
			</label>
		</div>

		<label class="block">
			<span class="text-muted text-xs uppercase tracking-wider">Primary Crops (comma-separated)</span>
			<input
				type="text"
				bind:value={memberForm.primaryCropsCsv}
				placeholder="Tomato, Chili, Sweet Corn"
				class="input-glass mt-1 w-full rounded-lg px-3 py-2 text-sm"
			/>
		</label>

		<label class="flex cursor-pointer items-center gap-2 text-xs font-medium">
			<input type="checkbox" bind:checked={memberForm.active} class="accent-[var(--accent)]" />
			Active Cooperative Member
		</label>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button type="button" class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (memberModalOpen = false)}>
				Cancel
			</button>
			<button type="button" class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveMember}>
				Save Member
			</button>
		</div>
	{/snippet}
</Modal>
