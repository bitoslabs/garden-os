<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Sparkline from '$lib/components/charts/Sparkline.svelte';
	import { compactCurrency, currency, number } from '$lib/utils/format';
	import { settings } from '$lib/stores/settings.svelte';
	import { locale } from '$lib/utils/i18n.svelte';
	import { cn } from '$lib/utils';

	let {
		label,
		value,
		prefix,
		suffix,
		currency: isCurrency = false,
		decimals = 0,
		icon,
		trend,
		trendInvert = false,
		spark,
		sparkColor,
		delay = 0
	}: {
		label: string;
		value: number;
		prefix?: string;
		suffix?: string;
		currency?: boolean;
		decimals?: number;
		icon: string;
		trend?: number;
		trendInvert?: boolean;
		spark?: number[];
		sparkColor?: string;
		delay?: number;
	} = $props();

	let display = $state(0);
	const lang = $derived(locale());

	$effect(() => {
		const target = value;
		let raf = 0;
		const start = performance.now();
		const duration = 1300;
		const tick = (t: number) => {
			const p = Math.min((t - start) / duration, 1);
			const eased = 1 - Math.pow(1 - p, 3);
			display = target * eased;
			if (p < 1) raf = requestAnimationFrame(tick);
		};
		const timer = setTimeout(() => (raf = requestAnimationFrame(tick)), 300);
		return () => {
			clearTimeout(timer);
			cancelAnimationFrame(raf);
		};
	});

	const formatted = $derived.by(() => {
		if (isCurrency) {
			if (Math.abs(value) >= 1_000_000)
				return compactCurrency(display, settings.state.locale.currency, lang);
			const d = settings.state.locale.currency === 'LAK' ? 0 : decimals;
			return currency(display, settings.state.locale.currency, lang, {
				minimumFractionDigits: d,
				maximumFractionDigits: d
			});
		}
		return (
			(prefix ?? '') +
			number(display, lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) +
			(suffix ?? '')
		);
	});

	const fullCurrencyValue = $derived(
		isCurrency
			? currency(value, settings.state.locale.currency, lang, { maximumFractionDigits: 0 })
			: ''
	);

	const trendGood = $derived(trend === undefined ? null : trendInvert ? trend < 0 : trend >= 0);
	const trendColor = $derived(
		trendGood === null ? '' : trendGood ? 'text-positive' : 'text-negative'
	);
	const delayClass = $derived(
		delay ? `am-${Math.min(6, Math.max(1, Math.round(delay / 0.05)))}` : undefined
	);
</script>

<div
	class={cn('stat-card glass fade-up rounded-2xl p-5', delayClass)}
	style={delay ? `--motion-delay: ${delay}s` : undefined}
>
	<div class="mb-4 flex items-start justify-between">
		<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
			<Icon name={icon} size={16} class="text-accent" />
		</div>
		{#if trend !== undefined}
			<span
				class="bg-surface-2 flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold {trendColor}"
			>
				<Icon name={trend >= 0 ? 'arrow-up' : 'arrow-down'} size={12} />
				{Math.abs(trend)}%
			</span>
		{/if}
	</div>
	<div class="text-muted mb-1.5 text-xs tracking-wider uppercase">{label}</div>
	<div
		class="display-font mb-3 overflow-hidden text-3xl font-bold text-ellipsis whitespace-nowrap tabular-nums"
		title={fullCurrencyValue || undefined}
		aria-label={fullCurrencyValue ? `${label}: ${fullCurrencyValue}` : undefined}
	>
		{formatted}
	</div>
	{#if spark?.length}
		<Sparkline data={spark} color={sparkColor ?? 'var(--accent)'} />
	{/if}
</div>
