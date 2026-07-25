<script lang="ts">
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
		class="overlay-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
		onclick={close}
	>
		<div
			class="overlay-panel fade-up motion-fast w-full {maxWidth} overflow-hidden rounded-2xl"
			role="dialog"
			aria-modal="true"
			aria-label={title}
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
		>
			<div class="border-app flex items-center justify-between border-b px-6 py-4">
				<h2 class="display-font text-lg font-bold">{title}</h2>
				<button
					class="btn-ghost flex h-8 w-8 items-center justify-center rounded-lg"
					aria-label="Close"
					onclick={close}
				>
					<Icon name="x" size={14} />
				</button>
			</div>
			<div class="max-h-[70vh] overflow-y-auto px-6 py-5">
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
