<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Icon from '$lib/components/Icon.svelte';

	let {
		open = $bindable(false),
		title = '',
		maxWidth = 'max-w-lg',
		children,
		footer,
		onClose
	}: {
		open?: boolean;
		title?: string;
		/** tailwind max-width class for the panel, e.g. 'max-w-xl' */
		maxWidth?: string;
		children?: import('svelte').Snippet;
		footer?: import('svelte').Snippet;
		onClose?: () => void;
	} = $props();

	function close() {
		open = false;
		onClose?.();
	}
</script>

<svelte:window on:keydown={(e) => open && e.key === 'Escape' && close()} />

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="overlay-backdrop fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
		transition:fade={{ duration: 180 }}
		onclick={close}
	>
		<div
			class="overlay-panel w-full {maxWidth} overflow-hidden rounded-t-3xl sm:rounded-3xl"
			transition:scale={{ start: 0.96, duration: 200, easing: cubicOut }}
			role="dialog"
			aria-modal="true"
			aria-label={title}
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
		>
			<div class="border-app flex items-center justify-between border-b px-6 py-4">
				<h2 class="display-font text-lg font-bold">{title}</h2>
				<button
					type="button"
					class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--fg)]"
					aria-label="Close"
					onclick={close}
				>
					<Icon name="x" size={14} />
				</button>
			</div>
			<div class="max-h-[75vh] overflow-y-auto px-6 py-5 sm:max-h-[70vh]">
				{@render children?.()}
			</div>
			{#if footer}
				<div class="border-app border-t px-6 py-4">
					{@render footer()}
				</div>
			{/if}
		</div>
	</div>
{/if}
