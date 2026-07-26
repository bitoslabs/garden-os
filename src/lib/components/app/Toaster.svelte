<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { cn } from '$lib/utils';
</script>

<div class="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-full max-w-sm flex-col gap-2">
	{#each ui.toasts as toast (toast.id)}
		<div
			class={cn(
				'glass fade-up motion-fast pointer-events-auto flex items-start gap-3 rounded-xl p-4',
				toast.variant === 'success' && 'border-l-2 border-l-[var(--positive)]',
				toast.variant === 'error' && 'border-l-2 border-l-[var(--negative)]',
				toast.variant === 'warning' && 'border-l-2 border-l-[var(--warning)]',
				toast.variant === 'info' && 'border-l-2 border-l-[var(--info)]'
			)}
			role="alert"
		>
			{#if toast.icon}
				<Icon name={toast.icon} size={16} class="text-accent mt-0.5 shrink-0" />
			{/if}
			<div class="min-w-0 flex-1">
				<div class="text-sm font-semibold">{toast.title}</div>
				{#if toast.description}
					<div class="text-muted mt-0.5 text-xs">{toast.description}</div>
				{/if}
			</div>
			<button
				class="text-muted-2 hover:text-fg shrink-0"
				aria-label="Dismiss"
				onclick={() => ui.dismiss(toast.id)}
			>
				<Icon name="x" size={14} />
			</button>
		</div>
	{/each}
</div>
