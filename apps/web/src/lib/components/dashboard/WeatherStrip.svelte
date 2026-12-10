<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { wmoWeatherInfo, type WeatherSource } from '$lib/stores/agronomy.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		tempC = null,
		humidityPct = null,
		windKmh = null,
		precipMm = null,
		weatherCode = null,
		location = '',
		loading = false,
		offline = false,
		source = null
	}: {
		tempC?: number | null;
		humidityPct?: number | null;
		windKmh?: number | null;
		precipMm?: number | null;
		weatherCode?: number | null;
		location?: string;
		loading?: boolean;
		offline?: boolean;
		source?: WeatherSource | null;
	} = $props();

	const info = $derived(weatherCode == null ? null : wmoWeatherInfo(weatherCode));
	const tempIcon = $derived(info?.icon ?? 'sun');

	const sourceLabel = $derived.by(() => {
		if (loading) return t('weather.loading');
		if (offline) return t('weather.offline');
		if (source === 'iot') return t('weather.sourceIot');
		if (source === 'custom') return t('weather.sourceCustom');
		if (source === 'open-meteo') return t('weather.sourceLive');
		return '';
	});

	function fmt(value: number | null, digits = 0): string {
		if (value == null || Number.isNaN(value)) return '—';
		return digits > 0 ? value.toFixed(digits) : String(Math.round(value));
	}
</script>

<div
	class="bento-card no-scrollbar flex items-center gap-6 overflow-x-auto px-5 py-3 text-sm whitespace-nowrap"
>
	<div class="flex items-center gap-2.5">
		<span
			class="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-amber-500"
		>
			<Icon name={tempIcon} size={16} />
		</span>
		<span class="text-muted text-xs">{t('weather.temp')}</span>
		<span class="font-semibold text-[var(--fg)]">{fmt(tempC)}°C</span>
	</div>

	<span class="h-4 w-px shrink-0 bg-[var(--border)]"></span>

	<div class="flex items-center gap-2.5">
		<span
			class="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/15 text-[var(--info)]"
		>
			<Icon name="droplets" size={16} />
		</span>
		<span class="text-muted text-xs">{t('weather.humidity')}</span>
		<span class="font-semibold text-[var(--fg)]">{fmt(humidityPct)}%</span>
	</div>

	<span class="h-4 w-px shrink-0 bg-[var(--border)]"></span>

	<div class="flex items-center gap-2.5">
		<span
			class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--muted)]"
		>
			<Icon name="wind" size={16} />
		</span>
		<span class="text-muted text-xs">{t('weather.wind')}</span>
		<span class="font-semibold text-[var(--fg)]">{fmt(windKmh)} km/h</span>
	</div>

	<span class="h-4 w-px shrink-0 bg-[var(--border)]"></span>

	<div class="flex items-center gap-2.5">
		<span
			class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-dim)] text-[var(--accent)]"
		>
			<Icon name="cloud-rain" size={16} />
		</span>
		<span class="text-muted text-xs">{t('weather.rain')}</span>
		<span class="font-semibold text-[var(--accent)]">{fmt(precipMm, 1)} mm</span>
	</div>

	<div class="ml-auto hidden items-center gap-3 text-xs lg:flex">
		{#if sourceLabel}
			<span
				class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium {offline
					? 'bg-[rgba(251,191,36,0.14)] text-[var(--warning)]'
					: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
			>
				{#if loading}
					<Icon name="loader-2" size={11} class="animate-spin" />
				{:else}
					<span
						class="h-1.5 w-1.5 rounded-full {offline
							? 'bg-[var(--warning)]'
							: 'bg-[var(--positive)]'}"
					></span>
				{/if}
				{sourceLabel}
			</span>
		{/if}
		{#if location}
			<span class="flex items-center gap-1.5 text-[var(--muted)]">
				<Icon name="map-pin" size={13} />
				<span>{location}</span>
			</span>
		{/if}
	</div>
</div>
