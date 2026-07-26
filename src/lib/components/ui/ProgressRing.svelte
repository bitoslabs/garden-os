<script lang="ts">
	import { nanoid } from '$lib/utils/nanoid';

	/** Circular progress ring. */
	let {
		value,
		size = 176,
		stroke = 6,
		label = 'Completed'
	}: {
		value: number; // 0–100
		size?: number;
		stroke?: number;
		label?: string;
	} = $props();

	const r = $derived(50 - stroke / 2);
	const circumference = $derived(2 * Math.PI * r);
	const offset = $derived(circumference * (1 - clamp(value) / 100));
	const gradId = nanoid();

	function clamp(n: number) {
		return Math.max(0, Math.min(100, n));
	}
</script>

<div
	class="relative flex flex-col items-center justify-center"
	style={`width: ${size}px; height: ${size}px`}
>
	<svg class="h-full w-full -rotate-90" viewBox="0 0 100 100">
		<circle cx="50" cy="50" {r} stroke="var(--border)" stroke-width={stroke} fill="none" />
		<circle
			cx="50"
			cy="50"
			{r}
			stroke={`url(#${gradId})`}
			stroke-width={stroke}
			fill="none"
			stroke-linecap="round"
			stroke-dasharray={circumference}
			stroke-dashoffset={offset}
			style="transition: stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)"
		/>
		<defs>
			<linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color="var(--accent-2)" />
				<stop offset="100%" stop-color="var(--accent)" />
			</linearGradient>
		</defs>
	</svg>
	<div class="absolute inset-0 flex flex-col items-center justify-center">
		<div class="display-font text-4xl font-bold">
			{Math.round(value)}<span class="text-muted text-xl">%</span>
		</div>
		<div class="text-muted mt-1 text-[11px] tracking-wider uppercase">{label}</div>
	</div>
</div>
