<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import AppSidebarContent from './AppSidebarContent.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import Icon from '$lib/components/Icon.svelte';
</script>

{#if ui.mobileNavOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="overlay-backdrop fixed inset-0 z-50 md:hidden"
		transition:fade={{ duration: 200 }}
		onclick={() => (ui.mobileNavOpen = false)}
	></div>
	<div
		class="fixed top-0 bottom-0 left-0 z-50 flex w-[288px] max-w-[85vw] flex-col rounded-r-3xl border-r border-[var(--border)] bg-[var(--panel)] shadow-2xl md:hidden"
		transition:fly={{ x: -300, duration: 250, easing: cubicOut }}
		role="dialog"
		aria-modal="true"
		aria-label="Mobile navigation"
	>
		<div class="border-app flex items-center justify-between border-b px-5 py-4">
			<span class="display-font text-lg font-bold">Menu</span>
			<button
				type="button"
				class="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--fg)]"
				aria-label="Close menu"
				onclick={() => (ui.mobileNavOpen = false)}
			>
				<Icon name="x" size={16} />
			</button>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
			<AppSidebarContent onNavigate={() => (ui.mobileNavOpen = false)} />
		</div>
	</div>
{/if}
