<script lang="ts">
	import { tick } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';

	export interface RowAction {
		label: string;
		icon?: string;
		danger?: boolean;
		onSelect: () => void;
	}

	let { actions }: { actions: RowAction[][] } = $props();
	let open = $state(false);
	let root: HTMLDivElement;
	let trigger: HTMLButtonElement;
	let menu = $state<HTMLDivElement>();
	let menuPosition = $state({ top: 0, left: 0 });

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}

	function positionMenu() {
		if (!menu) return;
		const triggerRect = trigger.getBoundingClientRect();
		const menuRect = menu.getBoundingClientRect();
		const spaceBelow = window.innerHeight - triggerRect.bottom;
		const spaceAbove = triggerRect.top;
		const openAbove = spaceBelow < menuRect.height + 8 && spaceAbove > spaceBelow;

		menuPosition = {
			top: openAbove ? triggerRect.top - menuRect.height - 4 : triggerRect.bottom + 4,
			left: Math.max(8, triggerRect.right - menuRect.width)
		};
	}

	async function toggle() {
		open = !open;
		if (!open) return;
		await tick();
		positionMenu();
	}

	function handlePointerDown(event: PointerEvent) {
		if (open && !root.contains(event.target as Node) && !menu?.contains(event.target as Node)) {
			open = false;
		}
	}
</script>

<svelte:document onpointerdown={handlePointerDown} />

<div class="relative" bind:this={root}>
	<button
		bind:this={trigger}
		class="text-muted-2 hover:bg-surface hover:text-fg flex h-8 w-8 items-center justify-center rounded-lg transition"
		aria-label="Actions"
		onclick={toggle}
	>
		<Icon name="ellipsis-vertical" size={14} />
	</button>
	{#if open}
		<div
			bind:this={menu}
			use:portal
			class="popover-panel fade-up motion-fast fixed z-50 min-w-[160px] rounded-xl p-1.5"
			style={`top: ${menuPosition.top}px; left: ${menuPosition.left}px`}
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
