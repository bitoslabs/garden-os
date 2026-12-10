<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import {
		enterprise,
		type CertificationStandard,
		type CertificationStatus,
		type ComplianceStatus
	} from '$lib/stores/enterprise.svelte';

	const STANDARD_LABEL: Record<CertificationStandard, string> = {
		asean_gap: 'ASEAN GAP',
		globalgap: 'GLOBALG.A.P.',
		organic: 'Organic',
		pgs: 'PGS Organic',
		fairtrade: 'FairTrade'
	};

	const CERT_STATUS_CLASS: Record<CertificationStatus, string> = {
		active: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.3)]',
		expiring_soon: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.3)]',
		expired: 'bg-[rgba(248,113,113,0.16)] text-negative border-[rgba(248,113,113,0.34)]',
		pending: 'bg-[rgba(96,165,250,0.14)] text-info border-[rgba(96,165,250,0.3)]'
	};

	const COMP_STATUS_CLASS: Record<ComplianceStatus, string> = {
		pass: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.3)]',
		action_required: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.3)]',
		fail: 'bg-[rgba(248,113,113,0.16)] text-negative border-[rgba(248,113,113,0.34)]'
	};

	const passRate = $derived.by(() => {
		const total = enterprise.state.complianceLogs.length;
		if (total === 0) return 100;
		const passed = enterprise.state.complianceLogs.filter((l) => l.status === 'pass').length;
		return (passed / total) * 100;
	});

	const actionCount = $derived(
		enterprise.state.complianceLogs.filter((l) => l.status !== 'pass').length
	);

	function formatShortDate(iso: string): string {
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}

	// ---- Certification Modal ----
	let certModalOpen = $state(false);
	let certForm = $state({
		standard: 'asean_gap' as CertificationStandard,
		certificateNo: '',
		issuer: '',
		validFrom: new Date().toISOString().slice(0, 10),
		validUntil: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
		status: 'active' as CertificationStatus,
		notes: ''
	});

	function openCertModal() {
		certForm = {
			standard: 'asean_gap',
			certificateNo: '',
			issuer: '',
			validFrom: new Date().toISOString().slice(0, 10),
			validUntil: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
			status: 'active',
			notes: ''
		};
		certModalOpen = true;
	}

	function saveCert() {
		if (!certForm.certificateNo.trim() || !certForm.issuer.trim()) {
			ui.warn('Enter certificate number and issuer');
			return;
		}
		enterprise.addCertification({
			standard: certForm.standard,
			certificateNo: certForm.certificateNo.trim(),
			issuer: certForm.issuer.trim(),
			validFrom: new Date(certForm.validFrom || Date.now()).toISOString(),
			validUntil: new Date(certForm.validUntil || Date.now()).toISOString(),
			plotIds: [],
			status: certForm.status,
			notes: certForm.notes.trim() || null
		});
		ui.success('Certification saved to vault');
		certModalOpen = false;
	}

	// ---- Compliance Log Modal ----
	let logModalOpen = $state(false);
	let logForm = $state({
		certificationId: '',
		clause: '',
		status: 'pass' as ComplianceStatus,
		checkedAt: new Date().toISOString().slice(0, 10),
		evidenceRef: '',
		notes: ''
	});

	function openLogModal(certId?: string) {
		logForm = {
			certificationId: certId || enterprise.state.certifications[0]?.id || '',
			clause: '',
			status: 'pass',
			checkedAt: new Date().toISOString().slice(0, 10),
			evidenceRef: '',
			notes: ''
		};
		logModalOpen = true;
	}

	function saveLog() {
		if (!logForm.clause.trim()) {
			ui.warn('Enter an audit clause or checkpoint');
			return;
		}
		enterprise.logCompliance({
			certificationId: logForm.certificationId || 'general',
			clause: logForm.clause.trim(),
			status: logForm.status,
			checkedAt: new Date(logForm.checkedAt || Date.now()).toISOString(),
			evidenceRef: logForm.evidenceRef.trim() || null,
			notes: logForm.notes.trim() || null
		});
		ui.success('Compliance check recorded');
		logModalOpen = false;
	}

	function exportAuditCsv() {
		const headers = [
			'Standard',
			'Certificate No',
			'Clause',
			'Status',
			'Checked At',
			'Evidence Ref',
			'Notes'
		];
		const cell = (v: string | null | undefined) => {
			const s = String(v ?? '');
			return s.includes(',') || s.includes('"') || s.includes('\n')
				? `"${s.replace(/"/g, '""')}"`
				: s;
		};
		const lines = [
			headers.join(','),
			...enterprise.state.complianceLogs.map((l) => {
				const c = enterprise.certificationById[l.certificationId];
				return [
					c ? STANDARD_LABEL[c.standard] : 'General',
					c?.certificateNo ?? '',
					l.clause,
					l.status,
					l.checkedAt,
					l.evidenceRef ?? '',
					l.notes ?? ''
				]
					.map(cell)
					.join(',');
			})
		];
		const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gardenos-gap-compliance-audit-${new Date().toISOString().slice(0, 10)}.csv`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
		ui.success('Compliance audit CSV exported');
	}
</script>

<div class="space-y-6">
	<!-- Compliance KPI Strip -->
	<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="award" size={14} class="text-accent" />
				<span class="text-muted text-xs tracking-wider uppercase">Certifications</span>
			</div>
			<AnimatedMetric value={enterprise.state.certifications.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.1}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="shield-check" size={14} class="text-positive" />
				<span class="text-muted text-xs tracking-wider uppercase">Audit Pass Rate</span>
			</div>
			<AnimatedMetric value={passRate} suffix="%" decimals={0} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.15}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="clipboard-check" size={14} class="text-info" />
				<span class="text-muted text-xs tracking-wider uppercase">Audit Checks</span>
			</div>
			<AnimatedMetric value={enterprise.state.complianceLogs.length} />
		</GlassCard>
		<GlassCard class="p-4" delay={0.2}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="alert-triangle" size={14} class="text-warning" />
				<span class="text-muted text-xs tracking-wider uppercase">Open Actions</span>
			</div>
			<AnimatedMetric value={actionCount} />
		</GlassCard>
	</div>

	<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
		<!-- Certification Vault -->
		<GlassCard class="p-6" delay={0.22}>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="mb-0.5 text-base font-semibold">Certification Vault</h2>
					<p class="text-muted text-xs">ASEAN GAP, GLOBALG.A.P., Organic, PGS &amp; FairTrade</p>
				</div>
				<button
					type="button"
					class="btn-accent flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
					onclick={openCertModal}
				>
					<Icon name="plus" size={13} />
					<span>Add Certificate</span>
				</button>
			</div>

			{#if enterprise.state.certifications.length > 0}
				<div class="space-y-2.5">
					{#each enterprise.state.certifications as cert (cert.id)}
						<div
							class="transaction-row flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--border)] p-3.5"
						>
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-bold">{STANDARD_LABEL[cert.standard]}</span>
									<span class="bg-surface-2 rounded-md px-2 py-0.5 font-mono text-[11px]">
										{cert.certificateNo}
									</span>
									<span
										class="rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize {CERT_STATUS_CLASS[
											cert.status
										]}"
									>
										{cert.status.replace('_', ' ')}
									</span>
								</div>
								<div class="text-muted mt-1 text-xs">
									Issuer: {cert.issuer} · Valid {formatShortDate(cert.validFrom)} → {formatShortDate(
										cert.validUntil
									)}
								</div>
								{#if cert.notes}
									<p class="text-muted mt-1 text-xs">{cert.notes}</p>
								{/if}
							</div>
							<div class="flex items-center gap-1.5">
								<button
									type="button"
									class="bg-surface-2 hover:bg-surface-3 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium"
									onclick={() => openLogModal(cert.id)}
								>
									Audit
								</button>
								<button
									type="button"
									class="text-muted hover:text-negative flex h-7 w-7 items-center justify-center rounded-lg"
									aria-label="Delete certificate"
									onclick={() => {
										enterprise.removeCertification(cert.id);
										ui.success('Certificate removed');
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
					icon="award"
					title="No certifications in vault"
					description="Store ASEAN GAP, GLOBALG.A.P., Organic, PGS, or FairTrade certificates with renewal tracking."
				>
					<button
						type="button"
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCertModal}
					>
						Add First Certificate
					</button>
				</EmptyState>
			{/if}
		</GlassCard>

		<!-- Compliance Audit Checklist Logs -->
		<GlassCard class="p-6" delay={0.26}>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="mb-0.5 text-base font-semibold">GAP &amp; Organic Audit Checklists</h2>
					<p class="text-muted text-xs">Log self-assessment clause results &amp; export audit CSV</p>
				</div>
				<div class="flex items-center gap-2">
					<button
						type="button"
						class="bg-surface-2 hover:bg-surface-3 flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
						onclick={exportAuditCsv}
					>
						<Icon name="download" size={13} />
						<span>Export Audit CSV</span>
					</button>
					<button
						type="button"
						class="btn-accent flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
						onclick={() => openLogModal()}
					>
						<Icon name="plus" size={13} />
						<span>Log Check</span>
					</button>
				</div>
			</div>

			{#if enterprise.state.complianceLogs.length > 0}
				<div class="space-y-2">
					{#each enterprise.state.complianceLogs as l (l.id)}
						{@const cert = enterprise.certificationById[l.certificationId]}
						<div
							class="transaction-row flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
						>
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-semibold">{l.clause}</span>
									<span
										class="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase {COMP_STATUS_CLASS[
											l.status
										]}"
									>
										{l.status.replace('_', ' ')}
									</span>
								</div>
								<div class="text-muted mt-0.5 text-xs">
									{cert ? `${STANDARD_LABEL[cert.standard]} (${cert.certificateNo})` : 'General'} · {formatShortDate(
										l.checkedAt
									)}
									{#if l.evidenceRef}
										· Ref: {l.evidenceRef}
									{/if}
								</div>
								{#if l.notes}
									<div class="text-muted mt-0.5 text-xs">{l.notes}</div>
								{/if}
							</div>
							<button
								type="button"
								class="text-muted hover:text-negative flex h-7 w-7 items-center justify-center rounded-lg"
								aria-label="Delete audit check"
								onclick={() => {
									enterprise.removeComplianceLog(l.id);
									ui.success('Audit check removed');
								}}
							>
								<Icon name="trash-2" size={13} />
							</button>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState
					icon="clipboard-check"
					title="No audit checks logged"
					description="Log pass/fail/action-required clause checks for GAP, Organic, or FSMA 204 inspections."
				/>
			{/if}
		</GlassCard>
	</div>

	<!-- Modal: Add Certification -->
	<Modal bind:open={certModalOpen} title="Add Certification">
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Standard</span>
					<select
						bind:value={certForm.standard}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="asean_gap">ASEAN GAP</option>
						<option value="globalgap">GLOBALG.A.P.</option>
						<option value="organic">Organic</option>
						<option value="pgs">PGS Organic</option>
						<option value="fairtrade">FairTrade</option>
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Status</span>
					<select
						bind:value={certForm.status}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="active">Active</option>
						<option value="expiring_soon">Expiring Soon</option>
						<option value="pending">Pending</option>
						<option value="expired">Expired</option>
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Certificate / GGN No</span>
					<input
						bind:value={certForm.certificateNo}
						placeholder="GAP-LA-2026-0042"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Issuer</span>
					<input
						bind:value={certForm.issuer}
						placeholder="DOA / Control Union"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Valid From</span>
					<input
						type="date"
						bind:value={certForm.validFrom}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Valid Until</span>
					<input
						type="date"
						bind:value={certForm.validUntil}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Scope &amp; Notes</span>
				<textarea
					bind:value={certForm.notes}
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
					onclick={() => (certModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveCert}
				>
					Save Certificate
				</button>
			</div>
		{/snippet}
	</Modal>

	<!-- Modal: Log Compliance Audit Check -->
	<Modal bind:open={logModalOpen} title="Log Compliance Audit Check">
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Certification</span>
					<select
						bind:value={logForm.certificationId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">General Audit</option>
						{#each enterprise.state.certifications as c (c.id)}
							<option value={c.id}>{STANDARD_LABEL[c.standard]} ({c.certificateNo})</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Result</span>
					<select
						bind:value={logForm.status}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="pass">Pass</option>
						<option value="action_required">Action Required</option>
						<option value="fail">Fail</option>
					</select>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Clause / Checkpoint</span>
				<input
					bind:value={logForm.clause}
					placeholder="e.g. PHI Spray Record Verification, Water Source Safety"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Checked Date</span>
					<input
						type="date"
						bind:value={logForm.checkedAt}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Evidence Ref (Optional)</span>
					<input
						bind:value={logForm.evidenceRef}
						placeholder="Photo/doc ID or URL"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<textarea
					bind:value={logForm.notes}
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
					onclick={() => (logModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveLog}
				>
					Save Check
				</button>
			</div>
		{/snippet}
	</Modal>
</div>
