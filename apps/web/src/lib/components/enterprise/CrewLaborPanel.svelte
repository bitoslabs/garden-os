<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency } from '$lib/utils/format';
	import { locale } from '$lib/utils/i18n.svelte';
	import {
		enterprise,
		type WorkerProfile,
		type WorkerRole
	} from '$lib/stores/enterprise.svelte';

	const lang = $derived(locale());
	const curr = $derived(settings.state.locale.currency || 'USD');

	const ROLE_META: Record<WorkerRole, { label: string; badge: string; scope: string }> = {
		owner: {
			label: 'Owner',
			badge: 'bg-[var(--accent-dim)] text-accent border-[var(--accent)]/35',
			scope: 'Full access + finance + keys'
		},
		agronomist: {
			label: 'Agronomist',
			badge: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.3)]',
			scope: 'Plans, scouting, treatments & PHI'
		},
		field_crew: {
			label: 'Field Crew',
			badge: 'bg-[rgba(96,165,250,0.14)] text-info border-[rgba(96,165,250,0.3)]',
			scope: 'Tasks, watering & harvest logs'
		},
		packhouse: {
			label: 'Packhouse',
			badge: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.3)]',
			scope: 'Grading, lots & cold room'
		},
		sales: {
			label: 'Sales',
			badge: 'bg-[rgba(192,132,252,0.15)] text-[#c084fc] border-[rgba(192,132,252,0.3)]',
			scope: 'POS, orders, CRM & invoices'
		},
		auditor: {
			label: 'Auditor',
			badge: 'bg-surface-2 text-muted border-[var(--border)]',
			scope: 'Read-only compliance & trace exports'
		}
	};

	const ALL_ROLES: WorkerRole[] = [
		'owner',
		'agronomist',
		'field_crew',
		'packhouse',
		'sales',
		'auditor'
	];

	function formatShortDate(iso: string): string {
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}

	// ---- Worker Modal ----
	let workerModalOpen = $state(false);
	let editingWorkerId = $state<string | null>(null);
	let workerForm = $state({
		name: '',
		role: 'field_crew' as WorkerRole,
		hourlyRate: 5,
		phone: '',
		pubkey: '',
		active: true,
		notes: ''
	});

	function openCreateWorker() {
		editingWorkerId = null;
		workerForm = {
			name: '',
			role: 'field_crew',
			hourlyRate: 5,
			phone: '',
			pubkey: '',
			active: true,
			notes: ''
		};
		workerModalOpen = true;
	}

	function openEditWorker(w: WorkerProfile) {
		editingWorkerId = w.id;
		workerForm = {
			name: w.name,
			role: w.role,
			hourlyRate: w.hourlyRate ?? 0,
			phone: w.phone ?? '',
			pubkey: w.pubkey ?? '',
			active: w.active,
			notes: w.notes ?? ''
		};
		workerModalOpen = true;
	}

	function saveWorker() {
		if (!workerForm.name.trim()) {
			ui.warn('Please enter worker name');
			return;
		}
		const payload = {
			name: workerForm.name.trim(),
			role: workerForm.role,
			hourlyRate: Number(workerForm.hourlyRate) > 0 ? Number(workerForm.hourlyRate) : null,
			currency: curr,
			phone: workerForm.phone.trim() || null,
			pubkey: workerForm.pubkey.trim() || null,
			active: workerForm.active,
			notes: workerForm.notes.trim() || null
		};
		if (editingWorkerId) {
			enterprise.updateWorker(editingWorkerId, payload);
			ui.success('Worker profile updated');
		} else {
			enterprise.addWorker(payload);
			ui.success('Worker added to crew directory');
		}
		workerModalOpen = false;
	}

	// ---- Labor Log Modal ----
	let laborModalOpen = $state(false);
	let laborForm = $state({
		workerId: '',
		plotId: '',
		cropId: '',
		date: new Date().toISOString().slice(0, 10),
		hours: 4,
		pieceQty: '',
		totalCost: 20,
		generateFinance: true,
		notes: ''
	});

	function openLaborModal(prefillWorkerId?: string) {
		const wid = prefillWorkerId || enterprise.state.workers[0]?.id || '';
		const w = wid ? enterprise.workerById[wid] : undefined;
		const rate = w?.hourlyRate ?? 5;
		laborForm = {
			workerId: wid,
			plotId: garden.state.plots[0]?.id ?? '',
			cropId: '',
			date: new Date().toISOString().slice(0, 10),
			hours: 4,
			pieceQty: '',
			totalCost: Number((4 * rate).toFixed(2)),
			generateFinance: true,
			notes: ''
		};
		laborModalOpen = true;
	}

	function recalcLaborCost() {
		const w = laborForm.workerId ? enterprise.workerById[laborForm.workerId] : undefined;
		if (w?.hourlyRate && laborForm.hours > 0) {
			laborForm.totalCost = Number((w.hourlyRate * laborForm.hours).toFixed(2));
		}
	}

	function saveLabor() {
		if (!laborForm.workerId) {
			ui.warn('Add a crew member first before logging labor');
			return;
		}
		const piece = String(laborForm.pieceQty).trim() ? Number(laborForm.pieceQty) : null;
		enterprise.logLabor(
			{
				workerId: laborForm.workerId,
				taskId: null,
				plotId: laborForm.plotId || null,
				cropId: laborForm.cropId || null,
				date: new Date(laborForm.date || Date.now()).toISOString(),
				hours: Math.max(0, Number(laborForm.hours) || 0),
				pieceQty: piece !== null && !Number.isNaN(piece) ? piece : null,
				totalCost: Math.max(0, Number(laborForm.totalCost) || 0),
				currency: curr,
				notes: laborForm.notes.trim() || null
			},
			laborForm.generateFinance
		);
		ui.success(
			laborForm.generateFinance ? 'Labor logged & recorded in Finance' : 'Labor logged'
		);
		laborModalOpen = false;
	}
</script>

<div class="space-y-6">
	<!-- KPI Strip -->
	<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="users" size={14} class="text-accent" />
				<span class="text-muted text-xs tracking-wider uppercase">Active Crew</span>
			</div>
			<AnimatedMetric value={enterprise.activeWorkersCount} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="clock" size={14} class="text-info" />
				<span class="text-muted text-xs tracking-wider uppercase">Logged Hours</span>
			</div>
			<AnimatedMetric value={enterprise.totalLaborHours} suffix=" h" decimals={1} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="banknote" size={14} class="text-warning" />
				<span class="text-muted text-xs tracking-wider uppercase">Labor Payroll</span>
			</div>
			<div class="display-font text-xl font-bold">
				{currency(enterprise.totalLaborCost, curr, lang)}
			</div>
		</GlassCard>
		<GlassCard class="p-4" delay={0.2}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="clipboard-list" size={14} class="text-positive" />
				<span class="text-muted text-xs tracking-wider uppercase">Labor Entries</span>
			</div>
			<AnimatedMetric value={enterprise.state.laborLogs.length} />
		</GlassCard>
	</div>

	<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
		<!-- Crew Directory & RBAC -->
		<GlassCard class="p-6" delay={0.22}>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="mb-0.5 text-base font-semibold">Crew Directory &amp; RBAC Roles</h2>
					<p class="text-muted text-xs">Assign operational roles and hourly rates per worker</p>
				</div>
				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
					onclick={openCreateWorker}
				>
					<Icon name="user-plus" size={13} />
					<span>Add Worker</span>
				</button>
			</div>

			{#if enterprise.state.workers.length > 0}
				<div class="space-y-2.5">
					{#each enterprise.state.workers as w (w.id)}
						<div
							class="transaction-row flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3.5 {w.active
								? ''
								: 'opacity-60'}"
						>
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="truncate text-sm font-semibold">{w.name}</span>
									<span
										class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {ROLE_META[
											w.role
										].badge}"
									>
										{ROLE_META[w.role].label}
									</span>
								</div>
								<div class="text-muted mt-0.5 text-xs">
									{ROLE_META[w.role].scope}
									{#if w.hourlyRate}
										· <strong class="text-[var(--fg)]"
											>{currency(w.hourlyRate, w.currency, lang, { maximumFractionDigits: 2 })}/hr</strong
										>
									{/if}
									{#if w.phone}
										· {w.phone}
									{/if}
								</div>
							</div>

							<div class="flex items-center gap-2">
								<button
									type="button"
									class="bg-surface-2 hover:bg-surface-3 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium"
									onclick={() => openLaborModal(w.id)}
								>
									Log Hours
								</button>
								<Toggle
									checked={w.active}
									ariaLabel="Toggle worker active"
									onToggle={(next) => enterprise.updateWorker(w.id, { active: next })}
								/>
								<button
									type="button"
									class="text-muted hover:text-[var(--fg)] flex h-7 w-7 items-center justify-center rounded-lg"
									aria-label="Edit worker"
									onclick={() => openEditWorker(w)}
								>
									<Icon name="pencil" size={13} />
								</button>
								<button
									type="button"
									class="text-muted hover:text-negative flex h-7 w-7 items-center justify-center rounded-lg"
									aria-label="Remove worker"
									onclick={() => {
										enterprise.removeWorker(w.id);
										ui.success('Worker removed');
									}}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState
					icon="users"
					title="No crew members yet"
					description="Add workers with RBAC roles (Owner, Agronomist, Field Crew, Packhouse, Sales, Auditor) to track labor."
				>
					<button
						type="button"
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCreateWorker}
					>
						Add First Worker
					</button>
				</EmptyState>
			{/if}
		</GlassCard>

		<!-- Labor & Piece-Rate Logs -->
		<GlassCard class="p-6" delay={0.26}>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="mb-0.5 text-base font-semibold">Time-Clock &amp; Piece-Rate Labor Logs</h2>
					<p class="text-muted text-xs">Allocate hours &amp; harvest piece-rates to plots/crops</p>
				</div>
				<button
					type="button"
					class="bg-surface-2 hover:bg-surface-3 flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
					onclick={() => openLaborModal()}
					disabled={enterprise.state.workers.length === 0}
				>
					<Icon name="plus" size={13} />
					<span>Log Labor</span>
				</button>
			</div>

			{#if enterprise.state.laborLogs.length > 0}
				<div class="space-y-2">
					{#each enterprise.state.laborLogs as log (log.id)}
						{@const worker = enterprise.workerById[log.workerId]}
						{@const plot = log.plotId ? garden.plotById[log.plotId] : undefined}
						{@const crop = log.cropId ? garden.cropById[log.cropId] : undefined}
						<div
							class="transaction-row flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
						>
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-semibold">{worker?.name ?? 'Worker'}</span>
									<span class="bg-surface-2 rounded-md px-2 py-0.5 text-[11px] font-medium">
										{log.hours}h
									</span>
									{#if log.pieceQty}
										<span class="bg-surface-2 rounded-md px-2 py-0.5 text-[11px] font-medium">
											{log.pieceQty} units
										</span>
									{/if}
									{#if log.financeId}
										<span
											class="rounded-full bg-[rgba(74,222,128,0.12)] px-2 py-0.5 text-[10px] font-semibold text-positive"
										>
											Finance synced
										</span>
									{/if}
								</div>
								<div class="text-muted mt-0.5 text-xs">
									{formatShortDate(log.date)}
									{#if plot}· {plot.name}{/if}
									{#if crop}· {crop.name}{/if}
								</div>
								{#if log.notes}
									<div class="text-muted mt-0.5 truncate text-[11px]">{log.notes}</div>
								{/if}
							</div>
							<div class="flex items-center gap-2">
								<span class="display-font text-sm font-bold">
									{currency(log.totalCost, log.currency, lang)}
								</span>
								<button
									type="button"
									class="text-muted hover:text-negative flex h-7 w-7 items-center justify-center rounded-lg"
									aria-label="Delete labor log"
									onclick={() => {
										enterprise.removeLaborLog(log.id);
										ui.success('Labor log removed');
									}}
								>
									<Icon name="trash-2" size={13} />
								</button>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState
					icon="clock"
					title="No labor logged yet"
					description="Record crew hours or piece-rate harvest units and optionally post payroll expenses directly to Finance."
				/>
			{/if}
		</GlassCard>
	</div>

	<!-- Modal: Add / Edit Worker -->
	<Modal
		bind:open={workerModalOpen}
		title={editingWorkerId ? 'Edit Worker Profile' : 'Add Crew Member'}
	>
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Full Name</span>
				<input
					bind:value={workerForm.name}
					placeholder="e.g. Somchai P."
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">RBAC Role</span>
					<select
						bind:value={workerForm.role}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#each ALL_ROLES as r (r)}
							<option value={r}>{ROLE_META[r].label}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Hourly Rate ({curr})</span>
					<input
						type="number"
						min="0"
						step="0.5"
						bind:value={workerForm.hourlyRate}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Phone (Optional)</span>
					<input
						bind:value={workerForm.phone}
						placeholder="+856 20 ..."
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Nostr npub (Optional)</span>
					<input
						bind:value={workerForm.pubkey}
						placeholder="npub1..."
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 font-mono text-xs"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<textarea
					bind:value={workerForm.notes}
					rows="2"
					class="input-glass mt-1 w-full resize-none rounded-lg px-3 py-2"
				></textarea>
			</label>
		</div>
		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (workerModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveWorker}
				>
					Save Worker
				</button>
			</div>
		{/snippet}
	</Modal>

	<!-- Modal: Log Labor -->
	<Modal bind:open={laborModalOpen} title="Log Crew Labor / Piece-Rate">
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Worker</span>
					<select
						bind:value={laborForm.workerId}
						onchange={recalcLaborCost}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#each enterprise.state.workers as w (w.id)}
							<option value={w.id}>{w.name} ({ROLE_META[w.role].label})</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Date</span>
					<input
						type="date"
						bind:value={laborForm.date}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Plot (Optional)</span>
					<select
						bind:value={laborForm.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">General Farm</option>
						{#each garden.state.plots as p (p.id)}
							<option value={p.id}>{p.name}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Crop (Optional)</span>
					<select
						bind:value={laborForm.cropId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">None</option>
						{#each garden.state.crops as c (c.id)}
							<option value={c.id}>{c.name}</option>
						{/each}
					</select>
				</label>
			</div>

			<div class="grid grid-cols-3 gap-3">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Hours</span>
					<input
						type="number"
						min="0"
						step="0.5"
						bind:value={laborForm.hours}
						oninput={recalcLaborCost}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Piece Qty</span>
					<input
						type="number"
						min="0"
						step="1"
						placeholder="kg/crates"
						bind:value={laborForm.pieceQty}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Total Cost ({curr})</span>
					<input
						type="number"
						min="0"
						step="0.5"
						bind:value={laborForm.totalCost}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<label class="flex items-center gap-2 text-xs">
				<input type="checkbox" bind:checked={laborForm.generateFinance} class="rounded" />
				<span>Also record as Labor Expense in Farm Finance</span>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<textarea
					bind:value={laborForm.notes}
					rows="2"
					placeholder="Harvesting, pruning, weeding..."
					class="input-glass mt-1 w-full resize-none rounded-lg px-3 py-2"
				></textarea>
			</label>
		</div>
		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (laborModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveLabor}
				>
					Save Labor Log
				</button>
			</div>
		{/snippet}
	</Modal>
</div>
