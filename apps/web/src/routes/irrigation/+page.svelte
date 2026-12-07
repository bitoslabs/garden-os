<script lang="ts">
	import { onMount } from 'svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import IotCeaPanel from '$lib/components/enterprise/IotCeaPanel.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import {
		agronomy,
		DEFAULT_COORDS,
		wmoWeatherInfo,
		evaluateSoilPh,
		evaluateSoilEc,
		evaluateSoilN,
		evaluateSoilP,
		evaluateSoilK,
		evaluateSoilOm,
		type IrrigationMethod,
		type IrrigationSchedule,
		type SoilTone
	} from '$lib/stores/agronomy.svelte';

	// Coordinates from farm profile or default Vientiane (17.9757, 102.6331)
	const coords = $derived({
		lat: typeof garden.state.farm.lat === 'number' ? garden.state.farm.lat : DEFAULT_COORDS.lat,
		lng: typeof garden.state.farm.lng === 'number' ? garden.state.farm.lng : DEFAULT_COORDS.lng,
		isDefault:
			typeof garden.state.farm.lat !== 'number' || typeof garden.state.farm.lng !== 'number',
		label: garden.state.farm.location?.trim() || DEFAULT_COORDS.label
	});

	// Watering activities from the planting care log (preserved)
	const wateringLogs = $derived(
		[...garden.state.activities]
			.filter((a) => a.type === 'watering')
			.sort((a, b) => b.date.localeCompare(a.date))
	);

	const currentWeatherInfo = $derived(
		agronomy.weather ? wmoWeatherInfo(agronomy.weather.current.weatherCode) : null
	);

	const todayRainProb = $derived(agronomy.weather?.daily[0]?.precipitationProbMax ?? null);

	const totalWeeklyLiters = $derived(
		agronomy.state.irrigationSchedules
			.filter((s) => s.active)
			.reduce((sum, s) => sum + (s.volumeLiters * 7) / Math.max(1, s.frequencyDays), 0)
	);

	onMount(() => {
		agronomy.fetchWeather(coords.lat, coords.lng, false);
	});

	function refreshWeather() {
		agronomy.fetchWeather(coords.lat, coords.lng, true);
	}

	function plotLabel(plotId: string): string {
		if (!plotId || plotId === 'general') return 'General Farm';
		return garden.plotById[plotId]?.name ?? plotId;
	}

	function formatDayLabel(isoDate: string, idx: number): string {
		if (idx === 0) return 'Today';
		const d = new Date(`${isoDate}T12:00:00`);
		if (Number.isNaN(d.getTime())) return isoDate;
		return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
	}

	function formatShortDate(iso: string | null): string {
		if (!iso) return '—';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}

	const METHOD_META: Record<IrrigationMethod, { label: string; icon: string }> = {
		drip: { label: 'Drip', icon: 'droplets' },
		sprinkler: { label: 'Sprinkler', icon: 'cloud-drizzle' },
		flood: { label: 'Flood / Furrow', icon: 'waves' },
		manual: { label: 'Manual', icon: 'sprout' },
		hydroponic: { label: 'Hydroponic', icon: 'flask-conical' }
	};

	const SOIL_TONE_CLASS: Record<SoilTone, string> = {
		positive: 'bg-[rgba(74,222,128,0.14)] text-positive border-[rgba(74,222,128,0.28)]',
		warning: 'bg-[rgba(251,191,36,0.14)] text-warning border-[rgba(251,191,36,0.28)]',
		negative: 'bg-[rgba(248,113,113,0.16)] text-negative border-[rgba(248,113,113,0.34)]',
		info: 'bg-[rgba(96,165,250,0.14)] text-info border-[rgba(96,165,250,0.28)]'
	};

	// ---- Irrigation Schedule Modal ----
	let scheduleModalOpen = $state(false);
	let editingScheduleId = $state<string | null>(null);
	let scheduleForm = $state({
		plotId: '',
		method: 'drip' as IrrigationMethod,
		frequencyDays: 2,
		volumeLiters: 150,
		active: true,
		nextRunAt: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
		notes: ''
	});

	function openCreateSchedule() {
		editingScheduleId = null;
		scheduleForm = {
			plotId: garden.state.plots[0]?.id ?? 'general',
			method: 'drip',
			frequencyDays: 2,
			volumeLiters: 150,
			active: true,
			nextRunAt: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
			notes: ''
		};
		scheduleModalOpen = true;
	}

	function openEditSchedule(s: IrrigationSchedule) {
		editingScheduleId = s.id;
		scheduleForm = {
			plotId: s.plotId,
			method: s.method,
			frequencyDays: s.frequencyDays,
			volumeLiters: s.volumeLiters,
			active: s.active,
			nextRunAt: s.nextRunAt ? s.nextRunAt.slice(0, 10) : '',
			notes: s.notes ?? ''
		};
		scheduleModalOpen = true;
	}

	function saveSchedule() {
		const payload = {
			plotId: scheduleForm.plotId || 'general',
			method: scheduleForm.method,
			frequencyDays: Math.max(1, Math.round(Number(scheduleForm.frequencyDays) || 1)),
			volumeLiters: Math.max(1, Number(scheduleForm.volumeLiters) || 1),
			active: scheduleForm.active,
			nextRunAt: scheduleForm.nextRunAt
				? new Date(`${scheduleForm.nextRunAt}T06:00:00`).toISOString()
				: null,
			notes: scheduleForm.notes.trim() || null
		};
		if (editingScheduleId) {
			agronomy.updateIrrigationSchedule(editingScheduleId, payload);
			ui.success('Irrigation schedule updated');
		} else {
			agronomy.addIrrigationSchedule(payload);
			ui.success('Irrigation schedule added');
		}
		scheduleModalOpen = false;
	}

	// ---- Soil Lab Test Modal ----
	let soilModalOpen = $state(false);
	let soilForm = $state({
		plotId: '',
		testedAt: new Date().toISOString().slice(0, 10),
		ph: 6.5,
		ecMs: '0.8',
		nPpm: '35',
		pPpm: '30',
		kPpm: '180',
		organicMatterPct: '3.2',
		labName: '',
		notes: ''
	});

	const previewPhBadge = $derived(evaluateSoilPh(Number(soilForm.ph) || 6.5));

	function openSoilModal() {
		soilForm = {
			plotId: garden.state.plots[0]?.id ?? 'general',
			testedAt: new Date().toISOString().slice(0, 10),
			ph: 6.5,
			ecMs: '0.8',
			nPpm: '35',
			pPpm: '30',
			kPpm: '180',
			organicMatterPct: '3.2',
			labName: '',
			notes: ''
		};
		soilModalOpen = true;
	}

	function parseOptionalNum(val: string | number): number | null {
		const str = String(val ?? '').trim();
		if (!str) return null;
		const n = Number(str);
		return Number.isNaN(n) ? null : n;
	}

	function saveSoilTest() {
		const phVal = Number(soilForm.ph);
		if (Number.isNaN(phVal) || phVal < 0 || phVal > 14) {
			ui.warn('Please enter a valid soil pH between 0 and 14');
			return;
		}
		agronomy.addSoilTest({
			plotId: soilForm.plotId || 'general',
			testedAt: new Date(soilForm.testedAt || Date.now()).toISOString(),
			ph: phVal,
			ecMs: parseOptionalNum(soilForm.ecMs),
			nPpm: parseOptionalNum(soilForm.nPpm),
			pPpm: parseOptionalNum(soilForm.pPpm),
			kPpm: parseOptionalNum(soilForm.kPpm),
			organicMatterPct: parseOptionalNum(soilForm.organicMatterPct),
			labName: soilForm.labName.trim() || null,
			notes: soilForm.notes.trim() || null
		});
		ui.success('Soil lab test logged');
		soilModalOpen = false;
	}
</script>

<svelte:head><title>Irrigation &amp; Weather · GardenOS</title></svelte:head>

<div class="space-y-6">
	<PageHeader
		eyebrow={t('navGroups.environment')}
		title={t('irrigation.title')}
		subtitle="Live Open-Meteo 5-day forecast, plot irrigation schedules, and soil lab health"
	>
		{#snippet actions()}
			<button
				type="button"
				class="bg-surface-2 hover:bg-surface-3 flex items-center gap-2 rounded-lg border border-[var(--border)] px-3.5 py-2 text-sm font-medium transition disabled:opacity-50"
				onclick={refreshWeather}
				disabled={agronomy.weatherLoading}
			>
				<Icon
					name="refresh-cw"
					size={14}
					class={agronomy.weatherLoading ? 'animate-spin text-info' : 'text-info'}
				/>
				<span>Refresh Weather</span>
			</button>
			<button
				type="button"
				class="bg-surface-2 hover:bg-surface-3 flex items-center gap-2 rounded-lg border border-[var(--border)] px-3.5 py-2 text-sm font-medium transition"
				onclick={openSoilModal}
			>
				<Icon name="flask-conical" size={14} class="text-positive" />
				<span>Log Soil Test</span>
			</button>
			<button
				type="button"
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
				onclick={openCreateSchedule}
			>
				<Icon name="droplets" size={14} />
				<span>Add Schedule</span>
			</button>
		{/snippet}
	</PageHeader>

	<!-- Live Weather KPI Strip -->
	<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
		<GlassCard class="p-4" delay={0.05}>
			<div class="mb-1 flex items-center gap-2">
				<Icon
					name={currentWeatherInfo?.icon ?? 'cloud-sun'}
					size={14}
					class="text-warning"
				/>
				<span class="text-muted text-xs tracking-wider uppercase">Conditions</span>
			</div>
			<div class="display-font truncate text-xl font-bold">
				{#if agronomy.weatherLoading && !agronomy.weather}
					Loading...
				{:else if currentWeatherInfo}
					{currentWeatherInfo.label}
				{:else}
					Offline
				{/if}
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				{coords.label} ({coords.lat.toFixed(2)}°, {coords.lng.toFixed(2)}°)
			</div>
		</GlassCard>

		<GlassCard class="p-4" delay={0.1}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="thermometer" size={14} class="text-positive" />
				<span class="text-muted text-xs tracking-wider uppercase">Temperature</span>
			</div>
			<div class="display-font text-2xl font-bold">
				{#if agronomy.weather}
					{Math.round(agronomy.weather.current.temperatureC)}°C
				{:else}
					—
				{/if}
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				{#if agronomy.weather}
					Humidity {Math.round(agronomy.weather.current.humidityPct)}% · Wind {Math.round(
						agronomy.weather.current.windSpeedKmh
					)} km/h
				{:else}
					Awaiting forecast
				{/if}
			</div>
		</GlassCard>

		<GlassCard class="p-4" delay={0.15}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="cloud-rain" size={14} class="text-info" />
				<span class="text-muted text-xs tracking-wider uppercase">Rain Chance</span>
			</div>
			<div class="display-font text-2xl font-bold">
				{#if todayRainProb !== null}
					{Math.round(todayRainProb)}%
				{:else}
					—
				{/if}
			</div>
			<div class="text-muted mt-0.5 text-[11px]">
				{#if agronomy.weather?.daily[0]}
					Today: {agronomy.weather.daily[0].precipitationSumMm.toFixed(1)} mm expected
				{:else}
					5-day Open-Meteo
				{/if}
			</div>
		</GlassCard>

		<GlassCard class="p-4" delay={0.2}>
			<div class="mb-1 flex items-center gap-2">
				<Icon name="droplets" size={14} class="text-info" />
				<span class="text-muted text-xs tracking-wider uppercase">Active Schedules</span>
			</div>
			<AnimatedMetric value={agronomy.activeIrrigationCount} />
			<div class="text-muted mt-0.5 text-[11px]">
				~{Math.round(totalWeeklyLiters).toLocaleString()} L/week · {wateringLogs.length} logs
			</div>
		</GlassCard>
	</div>

	<!-- Heatwave / Heavy-Rain / Frost Alerts -->
	{#if agronomy.weather?.alerts.length}
		<div class="space-y-2.5">
			{#each agronomy.weather.alerts as alert (alert.id)}
				<div
					class="glass fade-up flex items-start gap-3 rounded-2xl border p-4 {alert.severity ===
					'danger'
						? 'border-[rgba(248,113,113,0.42)] bg-[rgba(248,113,113,0.09)]'
						: 'border-[rgba(251,191,36,0.4)] bg-[rgba(251,191,36,0.08)]'}"
					role="alert"
				>
					<div
						class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl {alert.severity ===
						'danger'
							? 'bg-[rgba(248,113,113,0.2)] text-negative'
							: 'bg-[rgba(251,191,36,0.2)] text-warning'}"
					>
						<Icon
							name={alert.type === 'heavy_rain'
								? 'cloud-lightning'
								: alert.type === 'frost'
									? 'snowflake'
									: 'flame'}
							size={18}
						/>
					</div>
					<div class="min-w-0 flex-1">
						<div
							class="text-sm font-bold {alert.severity === 'danger'
								? 'text-negative'
								: 'text-warning'}"
						>
							{alert.title}
						</div>
						<p class="text-muted mt-0.5 text-xs">{alert.detail}</p>
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<!-- 5-Day Live Open-Meteo Forecast Widget -->
	<GlassCard class="p-6" delay={0.22}>
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div>
				<h2 class="mb-0.5 text-base font-semibold">5-Day Microclimate Forecast (Open-Meteo)</h2>
				<p class="text-muted text-xs">
					{coords.label}{coords.isDefault ? ' (default coordinates — set farm lat/lng in Settings)' : ''}
					{#if agronomy.weather}
						· Updated {new Date(agronomy.weather.fetchedAt).toLocaleTimeString('en-US', {
							hour: '2-digit',
							minute: '2-digit'
						})}
					{/if}
				</p>
			</div>
			<div class="flex items-center gap-2 text-xs">
				{#if agronomy.weatherOffline}
					<span
						class="inline-flex items-center gap-1.5 rounded-full border border-[rgba(251,191,36,0.35)] bg-[rgba(251,191,36,0.14)] px-2.5 py-1 font-medium text-warning"
					>
						<Icon name="wifi-off" size={12} />
						{agronomy.weather ? 'Offline · Cached Forecast' : 'Offline Mode'}
					</span>
				{:else if agronomy.weather}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-[rgba(74,222,128,0.12)] px-2.5 py-1 font-medium text-positive"
					>
						<span class="h-1.5 w-1.5 rounded-full bg-[var(--positive)]"></span>
						Live Open-Meteo
					</span>
				{/if}
			</div>
		</div>

		{#if agronomy.weather && agronomy.weather.daily.length > 0}
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
				{#each agronomy.weather.daily as day, idx (day.date)}
					{@const info = wmoWeatherInfo(day.weatherCode)}
					{@const isHot = day.tempMaxC >= 36}
					{@const isHeavyRain = day.precipitationSumMm >= 25}
					<div
						class="flex flex-col justify-between rounded-2xl border p-3.5 {isHot || isHeavyRain
							? 'border-[rgba(251,191,36,0.4)] bg-[rgba(251,191,36,0.06)]'
							: 'border-[var(--border)] bg-[var(--surface-2)]/60'}"
					>
						<div class="flex items-center justify-between gap-2">
							<span class="text-xs font-semibold">{formatDayLabel(day.date, idx)}</span>
							<Icon name={info.icon} size={18} class={isHeavyRain ? 'text-info' : 'text-warning'} />
						</div>
						<div class="my-3">
							<div class="display-font text-lg font-bold">
								{Math.round(day.tempMaxC)}°
								<span class="text-muted text-sm font-normal">/ {Math.round(day.tempMinC)}°</span>
							</div>
							<div class="text-muted truncate text-[11px]">{info.label}</div>
						</div>
						<div class="border-app flex items-center justify-between border-t pt-2 text-[11px]">
							<span class="flex items-center gap-1 text-info">
								<Icon name="droplets" size={11} />
								{Math.round(day.precipitationProbMax)}%
							</span>
							<span class="text-muted">{day.precipitationSumMm.toFixed(1)} mm</span>
						</div>
					</div>
				{/each}
			</div>
		{:else if agronomy.weatherLoading}
			<div class="text-muted flex items-center justify-center gap-2 py-8 text-sm">
				<Icon name="loader-2" size={16} class="animate-spin" />
				<span>Fetching 5-day forecast from Open-Meteo...</span>
			</div>
		{:else}
			<EmptyState
				icon="wifi-off"
				title="Weather forecast unavailable offline"
				description={agronomy.weatherError ??
					'Connect to the internet and tap Refresh Weather to load your 5-day forecast.'}
			>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={refreshWeather}
				>
					Retry Forecast
				</button>
			</EmptyState>
		{/if}
	</GlassCard>

	<!-- Irrigation Schedules & Existing Watering Logs -->
	<div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
		<GlassCard class="p-6 lg:col-span-2" delay={0.25}>
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="mb-0.5 text-base font-semibold">Irrigation Schedules</h2>
					<p class="text-muted text-xs">
						Zone watering plans by plot, method, interval, and water volume
					</p>
				</div>
				<button
					type="button"
					class="bg-surface-2 hover:bg-surface-3 flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold transition"
					onclick={openCreateSchedule}
				>
					<Icon name="plus" size={13} />
					<span>New Schedule</span>
				</button>
			</div>

			{#if agronomy.state.irrigationSchedules.length > 0}
				<div class="space-y-2.5">
					{#each agronomy.state.irrigationSchedules as sched (sched.id)}
						<div
							class="transaction-row flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3.5 {sched.active
								? ''
								: 'opacity-65'}"
						>
							<div class="flex min-w-0 flex-1 items-center gap-3">
								<div
									class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl {sched.active
										? 'bg-[rgba(96,165,250,0.16)] text-info'
										: 'bg-surface-2 text-muted'}"
								>
									<Icon name={METHOD_META[sched.method].icon} size={16} />
								</div>
								<div class="min-w-0 flex-1">
									<div class="flex flex-wrap items-center gap-2">
										<span class="truncate text-sm font-semibold">
											{plotLabel(sched.plotId)}
										</span>
										<span
											class="bg-surface-2 text-muted rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
										>
											{METHOD_META[sched.method].label}
										</span>
									</div>
									<div class="text-muted mt-0.5 text-xs">
										Every {sched.frequencyDays} day{sched.frequencyDays > 1 ? 's' : ''} ·
										<strong class="text-[var(--fg)]"
											>{sched.volumeLiters.toLocaleString()} L</strong
										>
										{#if sched.nextRunAt}
											· Next: {formatShortDate(sched.nextRunAt)}
										{/if}
									</div>
									{#if sched.notes}
										<div class="text-muted mt-0.5 truncate text-[11px]">{sched.notes}</div>
									{/if}
								</div>
							</div>

							<div class="flex items-center gap-2.5">
								<Toggle
									checked={sched.active}
									ariaLabel="Toggle schedule active"
									onToggle={(next) => agronomy.toggleIrrigationSchedule(sched.id, next)}
								/>
								<button
									type="button"
									class="text-muted hover:text-[var(--fg)] flex h-8 w-8 items-center justify-center rounded-lg transition"
									aria-label="Edit schedule"
									onclick={() => openEditSchedule(sched)}
								>
									<Icon name="pencil" size={13} />
								</button>
								<button
									type="button"
									class="text-muted hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
									aria-label="Delete schedule"
									onclick={() => {
										agronomy.removeIrrigationSchedule(sched.id);
										ui.success('Schedule removed');
									}}
								>
									<Icon name="trash-2" size={14} />
								</button>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState
					icon="droplets"
					title="No irrigation schedules yet"
					description="Create drip, sprinkler, flood, or manual schedules per plot to track water budgets."
				>
					<button
						type="button"
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={openCreateSchedule}
					>
						Add First Schedule
					</button>
				</EmptyState>
			{/if}
		</GlassCard>

		<!-- Existing Watering Activity Logs (preserved) -->
		<GlassCard class="p-6" delay={0.3}>
			<h2 class="mb-1 text-base font-semibold">Recent Watering Logs</h2>
			<p class="text-muted mb-4 text-xs">From planting activity logs</p>
			{#if wateringLogs.length}
				<div class="space-y-1">
					{#each wateringLogs.slice(0, 8) as a (a.id)}
						<div class="transaction-row flex items-center gap-3 rounded-lg p-2.5">
							<div class="bg-surface-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
								<Icon name="droplets" size={14} class="text-info" />
							</div>
							<div class="min-w-0 flex-1">
								<div class="truncate text-sm font-semibold">
									{garden.cropById[
										garden.state.plantings.find((p) => p.id === a.plantingId)?.cropId ?? ''
									]?.name ?? 'Planting'}
								</div>
								<div class="text-muted truncate text-[11px]">{a.note ?? 'Watered'}</div>
							</div>
							<span class="text-muted text-[11px]">
								{new Date(a.date).toLocaleDateString('en-US', {
									month: 'short',
									day: 'numeric'
								})}
							</span>
						</div>
					{/each}
				</div>
			{:else}
				<p class="text-muted-2 py-8 text-center text-sm">{t('common.noData')}</p>
			{/if}
		</GlassCard>
	</div>

	<!-- Soil Lab Test Log -->
	<GlassCard class="p-6" delay={0.35}>
		<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
			<div>
				<h2 class="mb-0.5 text-base font-semibold">Soil Lab Test Log</h2>
				<p class="text-muted text-xs">
					Track soil pH, electrical conductivity (EC), N-P-K ppm, and organic matter % with optimal range indicators
				</p>
			</div>
			<button
				type="button"
				class="bg-surface-2 hover:bg-surface-3 flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold transition"
				onclick={openSoilModal}
			>
				<Icon name="flask-conical" size={13} class="text-positive" />
				<span>Log Soil Test</span>
			</button>
		</div>

		{#if agronomy.state.soilTests.length > 0}
			<div class="space-y-3">
				{#each agronomy.state.soilTests as test (test.id)}
					{@const phInfo = evaluateSoilPh(test.ph)}
					{@const ecInfo = test.ecMs !== null ? evaluateSoilEc(test.ecMs) : null}
					{@const nInfo = test.nPpm !== null ? evaluateSoilN(test.nPpm) : null}
					{@const pInfo = test.pPpm !== null ? evaluateSoilP(test.pPpm) : null}
					{@const kInfo = test.kPpm !== null ? evaluateSoilK(test.kPpm) : null}
					{@const omInfo =
						test.organicMatterPct !== null ? evaluateSoilOm(test.organicMatterPct) : null}
					<div
						class="transaction-row rounded-2xl border border-[var(--border)] p-4"
					>
						<div class="mb-3 flex flex-wrap items-start justify-between gap-2">
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-semibold">{plotLabel(test.plotId)}</span>
									<span class="text-muted text-xs">· {formatShortDate(test.testedAt)}</span>
									{#if test.labName}
										<span class="bg-surface-2 text-muted rounded-full px-2 py-0.5 text-[10px]">
											{test.labName}
										</span>
									{/if}
								</div>
								{#if test.notes}
									<p class="text-muted mt-0.5 text-xs">{test.notes}</p>
								{/if}
							</div>
							<button
								type="button"
								class="text-muted hover:text-negative flex h-8 w-8 items-center justify-center rounded-lg transition"
								aria-label="Delete soil test"
								onclick={() => {
									agronomy.removeSoilTest(test.id);
									ui.success('Soil test removed');
								}}
							>
								<Icon name="trash-2" size={14} />
							</button>
						</div>

						<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
							<div class="bg-surface-2/70 rounded-xl p-2.5">
								<div class="text-muted text-[10px] uppercase">Soil pH</div>
								<div class="display-font mt-0.5 text-base font-bold">{test.ph.toFixed(1)}</div>
								<span
									class="mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold {SOIL_TONE_CLASS[
										phInfo.tone
									]}"
								>
									{phInfo.label}
								</span>
							</div>

							<div class="bg-surface-2/70 rounded-xl p-2.5">
								<div class="text-muted text-[10px] uppercase">EC (mS/cm)</div>
								<div class="display-font mt-0.5 text-base font-bold">
									{test.ecMs !== null ? test.ecMs.toFixed(2) : '—'}
								</div>
								{#if ecInfo}
									<span
										class="mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold {SOIL_TONE_CLASS[
											ecInfo.tone
										]}"
									>
										{ecInfo.label}
									</span>
								{/if}
							</div>

							<div class="bg-surface-2/70 rounded-xl p-2.5">
								<div class="text-muted text-[10px] uppercase">Nitrogen (N)</div>
								<div class="display-font mt-0.5 text-base font-bold">
									{test.nPpm !== null ? `${test.nPpm} ppm` : '—'}
								</div>
								{#if nInfo}
									<span
										class="mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold {SOIL_TONE_CLASS[
											nInfo.tone
										]}"
									>
										{nInfo.label}
									</span>
								{/if}
							</div>

							<div class="bg-surface-2/70 rounded-xl p-2.5">
								<div class="text-muted text-[10px] uppercase">Phosphorus (P)</div>
								<div class="display-font mt-0.5 text-base font-bold">
									{test.pPpm !== null ? `${test.pPpm} ppm` : '—'}
								</div>
								{#if pInfo}
									<span
										class="mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold {SOIL_TONE_CLASS[
											pInfo.tone
										]}"
									>
										{pInfo.label}
									</span>
								{/if}
							</div>

							<div class="bg-surface-2/70 rounded-xl p-2.5">
								<div class="text-muted text-[10px] uppercase">Potassium (K)</div>
								<div class="display-font mt-0.5 text-base font-bold">
									{test.kPpm !== null ? `${test.kPpm} ppm` : '—'}
								</div>
								{#if kInfo}
									<span
										class="mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold {SOIL_TONE_CLASS[
											kInfo.tone
										]}"
									>
										{kInfo.label}
									</span>
								{/if}
							</div>

							<div class="bg-surface-2/70 rounded-xl p-2.5">
								<div class="text-muted text-[10px] uppercase">Organic Matter</div>
								<div class="display-font mt-0.5 text-base font-bold">
									{test.organicMatterPct !== null ? `${test.organicMatterPct.toFixed(1)}%` : '—'}
								</div>
								{#if omInfo}
									<span
										class="mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold {SOIL_TONE_CLASS[
											omInfo.tone
										]}"
									>
										{omInfo.label}
									</span>
								{/if}
							</div>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<EmptyState
				icon="flask-conical"
				title="No soil lab tests recorded"
				description="Log pH, EC, N-P-K, and organic matter results per plot to monitor soil fertility over time."
			>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={openSoilModal}
				>
					Log First Soil Test
				</button>
			</EmptyState>
		{/if}
	</GlassCard>

	<!-- IoT & CEA Greenhouse / Hydroponics Telemetry -->
	<IotCeaPanel />

	<!-- Modal: Add / Edit Irrigation Schedule -->
	<Modal
		bind:open={scheduleModalOpen}
		title={editingScheduleId ? 'Edit Irrigation Schedule' : 'Add Irrigation Schedule'}
	>
		<div class="space-y-4">
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Plot</span>
					<select
						bind:value={scheduleForm.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#if garden.state.plots.length === 0}
							<option value="general">General Farm</option>
						{:else}
							{#each garden.state.plots as plot (plot.id)}
								<option value={plot.id}>{plot.name}</option>
							{/each}
						{/if}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Method</span>
					<select
						bind:value={scheduleForm.method}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="drip">Drip</option>
						<option value="sprinkler">Sprinkler</option>
						<option value="flood">Flood / Furrow</option>
						<option value="manual">Manual</option>
						<option value="hydroponic">Hydroponic</option>
					</select>
				</label>
			</div>

			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Frequency (Days)</span>
					<input
						type="number"
						min="1"
						step="1"
						bind:value={scheduleForm.frequencyDays}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Volume (Liters)</span>
					<input
						type="number"
						min="1"
						step="5"
						bind:value={scheduleForm.volumeLiters}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Next Run Date</span>
					<input
						type="date"
						bind:value={scheduleForm.nextRunAt}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<div class="flex items-end pb-2">
					<label class="flex items-center gap-3 text-sm font-medium">
						<Toggle bind:checked={scheduleForm.active} ariaLabel="Schedule active" />
						<span>Schedule Active</span>
					</label>
				</div>
			</div>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<textarea
					bind:value={scheduleForm.notes}
					rows="2"
					placeholder="Early morning run, pressure zone 1..."
					class="input-glass mt-1 w-full resize-none rounded-lg px-3 py-2"
				></textarea>
			</label>
		</div>

		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (scheduleModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveSchedule}
				>
					{editingScheduleId ? 'Save Changes' : 'Create Schedule'}
				</button>
			</div>
		{/snippet}
	</Modal>

	<!-- Modal: Log Soil Lab Test -->
	<Modal bind:open={soilModalOpen} title="Log Soil Lab Test" maxWidth="max-w-xl">
		<div class="space-y-4">
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Plot</span>
					<select
						bind:value={soilForm.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						{#if garden.state.plots.length === 0}
							<option value="general">General Farm</option>
						{:else}
							{#each garden.state.plots as plot (plot.id)}
								<option value={plot.id}>{plot.name}</option>
							{/each}
						{/if}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Test Date</span>
					<input
						type="date"
						bind:value={soilForm.testedAt}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
				<label class="block">
					<div class="flex items-center justify-between">
						<span class="text-muted text-xs tracking-wider uppercase">pH (0–14)</span>
						<span
							class="rounded-full border px-1.5 py-0.5 text-[9px] font-semibold {SOIL_TONE_CLASS[
								previewPhBadge.tone
							]}"
						>
							{previewPhBadge.label}
						</span>
					</div>
					<input
						type="number"
						min="0"
						max="14"
						step="0.1"
						bind:value={soilForm.ph}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">EC (mS/cm)</span>
					<input
						type="number"
						min="0"
						step="0.05"
						bind:value={soilForm.ecMs}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Organic Matter %</span>
					<input
						type="number"
						min="0"
						max="100"
						step="0.1"
						bind:value={soilForm.organicMatterPct}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<div class="grid grid-cols-3 gap-3">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Nitrogen (N ppm)</span>
					<input
						type="number"
						min="0"
						step="1"
						bind:value={soilForm.nPpm}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Phosphorus (P ppm)</span>
					<input
						type="number"
						min="0"
						step="1"
						bind:value={soilForm.pPpm}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Potassium (K ppm)</span>
					<input
						type="number"
						min="0"
						step="1"
						bind:value={soilForm.kPpm}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Lab / Kit Name (Optional)</span>
				<input
					bind:value={soilForm.labName}
					placeholder="e.g. NAFRI Soil Lab, Field EC/pH Meter"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes &amp; Amendments</span>
				<textarea
					bind:value={soilForm.notes}
					rows="2"
					placeholder="Recommended lime application, compost top-dress..."
					class="input-glass mt-1 w-full resize-none rounded-lg px-3 py-2"
				></textarea>
			</label>
		</div>

		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="bg-surface-2 rounded-lg px-4 py-2 text-sm font-medium"
					onclick={() => (soilModalOpen = false)}
				>
					Cancel
				</button>
				<button
					type="button"
					class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
					onclick={saveSoilTest}
				>
					Save Soil Test
				</button>
			</div>
		{/snippet}
	</Modal>
</div>
