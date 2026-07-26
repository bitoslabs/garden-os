<script lang="ts">
	import * as lucideIcons from '@lucide/svelte';
	import { cn } from '$lib/utils';

	// Accepts kebab-case names ("sprout", "map-pinned") or prefixed ("i-lucide-sprout").
	let {
		name,
		size = 24,
		strokeWidth,
		class: className,
		...rest
	}: {
		name: string;
		size?: number | string;
		strokeWidth?: number | string;
		class?: string;
	} & Record<string, any> = $props();

	const pascal = $derived(
		name
			.replace(/^i-lucide-/, '')
			.split(/[-_]/)
			.filter(Boolean)
			.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
			.join('')
	);

	const Comp = $derived((lucideIcons as Record<string, any>)[pascal]);
</script>

{#if Comp}
	<Comp {size} stroke-width={strokeWidth} class={cn(className)} {...rest} />
{/if}
