<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	let {
		icon = 'leaf',
		title,
		description,
		children
	}: {
		icon?: string;
		title: string;
		description?: string;
		children?: import('svelte').Snippet;
	} = $props();
</script>

<div class="flex flex-col items-center justify-center px-6 py-16 text-center">
	<div class="icon-box mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
		<Icon name={icon} size={20} class="text-accent" />
	</div>
	<h3 class="mb-1 text-base font-semibold">{title}</h3>
	{#if description}
		<p class="text-muted max-w-sm text-sm">{description}</p>
	{/if}
	{#if children}
		<div class="mt-5">
			{@render children()}
		</div>
	{/if}
</div>
