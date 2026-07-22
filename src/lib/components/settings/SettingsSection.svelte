<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	let {
		title,
		description,
		icon,
		children
	}: {
		title: string;
		description?: string;
		icon?: string;
		children?: import('svelte').Snippet;
	} = $props();
</script>

<section class="fade-up">
	<div class="mb-6 flex items-start gap-3">
		{#if icon}
			<div class="icon-box flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
				<Icon name={icon} size={18} class="text-accent" />
			</div>
		{/if}
		<div>
			<h2 class="text-lg font-semibold">{title}</h2>
			{#if description}
				<p class="text-muted mt-1 text-sm">{description}</p>
			{/if}
		</div>
	</div>
	{@render children?.()}
</section>
