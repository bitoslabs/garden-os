<script lang="ts">
	import { cn } from '$lib/utils';

	/** Base glass surface — the primary container across the app. */
	let {
		children,
		hover = false,
		class: className,
		delay = 0,
		style = ''
	}: {
		children?: import('svelte').Snippet;
		hover?: boolean;
		class?: string;
		delay?: number;
		style?: string;
	} = $props();

	const delayClass = $derived(
		delay ? `am-${Math.min(6, Math.max(1, Math.round(delay / 0.05)))}` : undefined
	);
</script>

<div
	class={cn('glass fade-up rounded-2xl', hover && 'stat-card', delayClass, className)}
	style={delay ? `--motion-delay: ${delay}s; ${style}` : style}
>
	{@render children?.()}
</div>
