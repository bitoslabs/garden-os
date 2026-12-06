<script lang="ts">
	import AppSidebarContent from './AppSidebarContent.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import Icon from '$lib/components/Icon.svelte';
</script>

{#if ui.mobileNavOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden"
		onclick={() => (ui.mobileNavOpen = false)}
	></div>
	<div
		class="fade-up motion-fast fixed top-0 bottom-0 left-0 z-50 w-[280px] max-w-[85vw] bg-[var(--bg)] md:hidden"
	>
		<div class="border-app flex items-center justify-between border-b px-5 py-4">
			<span class="display-font text-lg font-bold">Menu</span>
			<button
				class="btn-ghost flex h-9 w-9 items-center justify-center rounded-lg"
				aria-label="Close menu"
				onclick={() => (ui.mobileNavOpen = false)}
			>
				<Icon name="x" size={16} />
			</button>
		</div>
		<div class="h-full min-h-0 overflow-hidden" style="height: calc(100% - 4rem)">
			<AppSidebarContent onNavigate={() => (ui.mobileNavOpen = false)} />
		</div>
	</div>
{/if}
