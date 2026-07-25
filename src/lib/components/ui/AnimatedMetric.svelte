<script lang="ts">
	import { cn } from '$lib/utils';

	/** Animated metric counter (for stat tiles). */
	let {
		value,
		prefix = '',
		suffix = '',
		decimals = 0,
		class: className
	}: {
		value: number;
		prefix?: string;
		suffix?: string;
		decimals?: number;
		class?: string;
	} = $props();

	let display = $state(0);

	$effect(() => {
		const target = value;
		let raf = 0;
		const start = performance.now();
		const duration = 1100;
		const tick = (t: number) => {
			const p = Math.min((t - start) / duration, 1);
			const eased = 1 - Math.pow(1 - p, 3);
			display = target * eased;
			if (p < 1) raf = requestAnimationFrame(tick);
		};
		const timer = setTimeout(() => (raf = requestAnimationFrame(tick)), 200);
		return () => {
			clearTimeout(timer);
			cancelAnimationFrame(raf);
		};
	});

	const formatted = $derived(
		prefix +
			display.toLocaleString('en-US', {
				minimumFractionDigits: decimals,
				maximumFractionDigits: decimals
			}) +
			suffix
	);
</script>

<span class={cn('display-font text-2xl font-bold tabular-nums', className)}>{formatted}</span>
