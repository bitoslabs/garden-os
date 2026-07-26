<script lang="ts">
	let {
		title,
		description,
		children
	}: {
		title: string;
		description?: string;
		children?: import('svelte').Snippet;
	} = $props();
</script>

<div class="border-app flex items-center justify-between gap-4 border-b py-3.5 last:border-0">
	<div class="min-w-0">
		<div class="text-sm font-medium">{title}</div>
		{#if description}
			<div class="text-muted mt-0.5 text-xs leading-relaxed">{description}</div>
		{/if}
	</div>
	<div class="shrink-0">
		{@render children?.()}
	</div>
</div>
