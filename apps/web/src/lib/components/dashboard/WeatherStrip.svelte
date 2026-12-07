<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	let {
		tempC = 31,
		humidityPct = 74,
		windKmh = 9,
		soilStatus = 'Optimal',
		location = ''
	}: {
		tempC?: number;
		humidityPct?: number;
		windKmh?: number;
		soilStatus?: string;
		location?: string;
	} = $props();
</script>

<div class="bento-card no-scrollbar flex items-center gap-6 overflow-x-auto px-5 py-3 text-sm whitespace-nowrap">
	<div class="flex items-center gap-2.5">
		<span class="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
			<Icon name="sun" size={16} />
		</span>
		<span class="text-muted text-xs">Temp</span>
		<span class="font-semibold text-[var(--fg)]">{tempC}°C</span>
	</div>

	<span class="h-4 w-px shrink-0 bg-[var(--border)]"></span>

	<div class="flex items-center gap-2.5">
		<span class="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/15 text-[var(--info)]">
			<Icon name="droplets" size={16} />
		</span>
		<span class="text-muted text-xs">Humidity</span>
		<span class="font-semibold text-[var(--fg)]">{humidityPct}%</span>
	</div>

	<span class="h-4 w-px shrink-0 bg-[var(--border)]"></span>

	<div class="flex items-center gap-2.5">
		<span class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--muted)]">
			<Icon name="wind" size={16} />
		</span>
		<span class="text-muted text-xs">Wind</span>
		<span class="font-semibold text-[var(--fg)]">{windKmh} km/h</span>
	</div>

	<span class="h-4 w-px shrink-0 bg-[var(--border)]"></span>

	<div class="flex items-center gap-2.5">
		<span class="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-dim)] text-[var(--accent)]">
			<Icon name="sprout" size={16} />
		</span>
		<span class="text-muted text-xs">Soil</span>
		<span class="font-semibold text-[var(--accent)]">{soilStatus}</span>
	</div>

	{#if location}
		<div class="ml-auto hidden items-center gap-1.5 text-xs text-[var(--muted)] lg:flex">
			<Icon name="map-pin" size={13} />
			<span>{location}</span>
		</div>
	{/if}
</div>
