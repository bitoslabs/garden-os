<script lang="ts">
	let {
		eyebrow,
		title,
		subtitle,
		children,
		actions
	}: {
		eyebrow?: string;
		title?: string;
		subtitle?: string;
		children?: import('svelte').Snippet;
		actions?: import('svelte').Snippet;
	} = $props();
</script>

<div class="fade-up mb-6 flex flex-wrap items-end justify-between gap-4">
	<div>
		{#if eyebrow}
			<div class="mb-2 flex items-center gap-2">
				<span class="pulse-dot h-2 w-2 rounded-full bg-[var(--accent)]"></span>
				<span class="text-muted text-xs font-medium tracking-wider uppercase">{eyebrow}</span>
			</div>
		{/if}
		<h1 class="display-font text-3xl font-bold tracking-tight">
			{#if children}{@render children()}{:else}{title}{/if}
		</h1>
		{#if subtitle}
			<p class="text-muted mt-1.5 text-sm">{subtitle}</p>
		{/if}
	</div>
	{#if actions}
		<div class="flex items-center gap-2">
			{@render actions()}
		</div>
	{/if}
</div>
