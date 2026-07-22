<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { clickOutside } from '$lib/actions/clickOutside';

	export interface RowAction {
		label: string;
		icon?: string;
		danger?: boolean;
		onSelect: () => void;
	}

	let { actions }: { actions: RowAction[][] } = $props();
	let open = $state(false);
</script>

<div class="relative" use:clickOutside={() => (open = false)}>
	<button
		class="text-muted-2 hover:bg-surface hover:text-fg flex h-8 w-8 items-center justify-center rounded-lg transition"
		aria-label="Actions"
		onclick={() => (open = !open)}
	>
		<Icon name="ellipsis-vertical" size={14} />
	</button>
	{#if open}
		<div
			class="popover-panel fade-up motion-fast absolute top-9 right-0 z-50 min-w-[160px] rounded-xl p-1.5"
		>
			{#each actions as group, gi (gi)}
				{#if gi > 0}<div class="my-1 h-px bg-[var(--border)]"></div>{/if}
				{#each group as action (action.label)}
					<button
						class="hover:bg-surface flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition {action.danger
							? 'text-negative'
							: ''}"
						onclick={() => {
							action.onSelect();
							open = false;
						}}
					>
						{#if action.icon}<Icon name={action.icon} size={14} />{/if}
						{action.label}
					</button>
				{/each}
			{/each}
		</div>
	{/if}
</div>
