<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import {
		enterprise,
		SENSOR_METRIC_META,
		evaluateSensorMetric,
		type SensorMetric,
		type TelemetryTone
	} from '$lib/stores/enterprise.svelte';

	const ALL_METRICS: SensorMetric[] = [
		'temp_c',
		'rh_pct',
		'vpd_kpa',
		'soil_moisture',
		'ec_ms',
		'ph',
		'do_mg_l',
		'co2_ppm'
	];

	const TONE_CLASS: Record<TelemetryTone, string> = {
		positive: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.28)]',
		warning: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.28)]',
		negative: 'bg-[rgba(248,113,113,0.16)] text-negative border-[rgba(248,113,113,0.34)]'
	};

	let modalOpen = $state(false);
	let form = $state({
		deviceId: 'gh-sensor-01',
		plotId: '',
		metric: 'temp_c' as SensorMetric,
		value: 25.5,
		notes: ''
	});

	function openLogModal(metric: SensorMetric = 'temp_c') {
		const m = SENSOR_METRIC_META[metric];
		form = {
			deviceId: 'gh-sensor-01',
			plotId: garden.state.plots[0]?.id ?? '',
			metric,
			value: Number(((m.minOptimal + m.maxOptimal) / 2).toFixed(1)),
			notes: ''
		};
		modalOpen = true;
	}

	function saveReading() {
		if (!form.deviceId.trim()) {
			ui.warn('Please enter a sensor device ID');
			return;
		}
		const val = Number(form.value);
		if (Number.isNaN(val)) {
			ui.warn('Please enter a valid numeric reading');
			return;
		}
		enterprise.logSensorReading({
			deviceId: form.deviceId.trim(),
			plotId: form.plotId || null,
			metric: form.metric,
			value: val,
			recordedAt: new Date().toISOString(),
			notes: form.notes.trim() || null
		});
		const evalRes = evaluateSensorMetric(form.metric, val);
		if (evalRes.tone === 'negative') {
			ui.warn(
				`Telemetry alert: ${SENSOR_METRIC_META[form.metric].label} ${evalRes.label}`,
				`${val} ${SENSOR_METRIC_META[form.metric].unit}`
			);
		} else {
			ui.success('Sensor reading logged');
		}
		modalOpen = false;
	}

	function formatTime(iso: string): string {
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleString('en-US', {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
</script>

<GlassCard class="p-6" delay={0.38}>
	<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="mb-0.5 text-base font-semibold">
				IoT &amp; Greenhouse / Hydroponics Telemetry (CEA)
			</h2>
			<p class="text-muted text-xs">
				Monitor climate (Temp, RH, VPD, CO₂), soil moisture, hydroponic EC/pH, and aquaculture dissolved oxygen
			</p>
		</div>
		<button
			type="button"
			class="btn-accent flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
			onclick={() => openLogModal()}
		>
			<Icon name="cpu" size={14} />
			<span>Log Sensor Reading</span>
		</button>
	</div>

	<!-- Latest Sensor Metric Cards -->
	<div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
		{#each ALL_METRICS as metric (metric)}
			{@const meta = SENSOR_METRIC_META[metric]}
			{@const latest = enterprise.latestByMetric[metric]}
			{@const badge = latest ? evaluateSensorMetric(metric, latest.value) : null}
			<button
				type="button"
				class="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5 text-left transition hover:border-[var(--accent)]/50"
				onclick={() => openLogModal(metric)}
			>
				<div class="flex items-center justify-between gap-1">
					<span class="text-muted text-[10px] font-semibold tracking-wider uppercase">
						{meta.label}
					</span>
					<Icon name={meta.icon} size={13} class="text-info" />
				</div>
				<div class="my-1.5 flex items-baseline gap-1">
					<span class="display-font text-xl font-bold">
						{latest ? latest.value : '—'}
					</span>
					<span class="text-muted text-xs">{meta.unit}</span>
				</div>
				<div class="flex items-center justify-between gap-1">
					{#if badge}
						<span
							class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {TONE_CLASS[
								badge.tone
							]}"
						>
							{badge.label}
						</span>
					{:else}
						<span class="text-muted text-[10px]">{meta.hint}</span>
					{/if}
				</div>
			</button>
		{/each}
	</div>

	<!-- Recent Telemetry History -->
	{#if enterprise.state.sensorReadings.length > 0}
		<div class="border-app border-t pt-4">
			<div class="text-muted mb-2 text-xs font-semibold tracking-wider uppercase">
				Recent Telemetry Readings ({enterprise.state.sensorReadings.length})
			</div>
			<div class="space-y-1.5">
				{#each enterprise.state.sensorReadings.slice(0, 8) as r (r.id)}
					{@const meta = SENSOR_METRIC_META[r.metric]}
					{@const badge = evaluateSensorMetric(r.metric, r.value)}
					<div
						class="transaction-row flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2 text-xs"
					>
						<div class="flex min-w-0 items-center gap-2.5">
							<Icon name={meta.icon} size={14} class="text-info shrink-0" />
							<span class="font-semibold">{meta.label}:</span>
							<span class="display-font font-bold">{r.value} {meta.unit}</span>
							<span
								class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {TONE_CLASS[
									badge.tone
								]}"
							>
								{badge.label}
							</span>
							<span class="text-muted hidden sm:inline">
								· {r.deviceId}
								{#if r.plotId && garden.plotById[r.plotId]}
									({garden.plotById[r.plotId].name})
								{/if}
							</span>
						</div>
						<div class="flex items-center gap-2">
							<span class="text-muted text-[11px]">{formatTime(r.recordedAt)}</span>
							<button
								type="button"
								class="text-muted hover:text-negative flex h-6 w-6 items-center justify-center rounded"
								aria-label="Delete reading"
								onclick={() => enterprise.removeSensorReading(r.id)}
							>
								<Icon name="trash-2" size={12} />
							</button>
						</div>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<Modal bind:open={modalOpen} title="Log IoT / CEA Sensor Reading">
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Metric</span>
					<select
						bind:value={form.metric}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#each ALL_METRICS as m (m)}
							<option value={m}
								>{SENSOR_METRIC_META[m].label} ({SENSOR_METRIC_META[m].unit})</option
							>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">
						Value ({SENSOR_METRIC_META[form.metric].unit})
					</span>
					<input
						type="number"
						step="0.05"
						bind:value={form.value}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Device / Sensor ID</span>
					<input
						bind:value={form.deviceId}
						placeholder="gh-sensor-01"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Plot / Greenhouse</span>
					<select
						bind:value={form.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">General</option>
						{#each garden.state.plots as p (p.id)}
							<option value={p.id}>{p.name}</option>
						{/each}
					</select>
				</label>
			</div>
			<div class="text-muted text-xs">{SENSOR_METRIC_META[form.metric].hint}</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<input
					bind:value={form.notes}
					placeholder="Reservoir A, midday check..."
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>
		</div>
		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (modalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveReading}
				>
					Save Reading
				</button>
			</div>
		{/snippet}
	</Modal>
</GlassCard>
