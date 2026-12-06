<script lang="ts">
	import './layout.css';
	import { ModeWatcher, mode } from 'mode-watcher';
	import { browser } from '$app/environment';
	import { initClient } from '$lib/client';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { page } from '$app/state';
	import AppSidebar from '$lib/components/app/AppSidebar.svelte';
	import AppHeader from '$lib/components/app/AppHeader.svelte';
	import AppMobileNav from '$lib/components/app/AppMobileNav.svelte';
	import AppCommandPalette from '$lib/components/app/AppCommandPalette.svelte';
	import Toaster from '$lib/components/app/Toaster.svelte';

	let { children } = $props();

	// Keep document-level appearance in sync with both the selected color mode
	// and all Quick Settings appearance controls.
	$effect(() => {
		settings.applyAppearance(mode.current === 'dark' ? 'dark' : 'light');
	});

	// Initialize client-side stores (settings, sync) on mount
	if (browser) {
		settings.loadFromStorage();
		initClient();
	}

	// Command palette keyboard shortcut
	const onKeydown = (e: KeyboardEvent) => {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			ui.cmdkOpen = !ui.cmdkOpen;
		}
	};

	// Auth routes use a bare layout (no app shell)
	const isAuthRoute = $derived(
		(page.url.pathname as string) === '/login' || (page.url.pathname as string) === '/register'
	);
</script>

<svelte:head>
	<title>GardenOS — Farm &amp; Garden Management</title>
	<meta
		name="description"
		content="Decentralized, offline-capable farm & garden management built on Nostr."
	/>
</svelte:head>

<ModeWatcher />

<svelte:window on:keydown={onKeydown} />

{#if isAuthRoute}
	<div class="flex min-h-screen flex-col">
		<div class="flex flex-1 flex-col items-center justify-center px-4 py-10">
			{@render children()}
			<div class="text-muted-2 mt-6 max-w-sm text-center text-xs">
				GardenOS is decentralized — your keys never leave your device.
			</div>
		</div>
	</div>
{:else}
	<div class="flex h-dvh overflow-hidden">
		<AppSidebar />
		<main class="flex min-h-0 min-w-0 flex-1 flex-col">
			<AppHeader />
			<div
				class="min-h-0 flex-1 overflow-y-auto p-[var(--content-padding)] sm:p-[var(--content-padding-sm)] md:p-[var(--content-padding-md)]"
			>
				{@render children()}
			</div>
		</main>
		<AppMobileNav />
		<AppCommandPalette />
		<Toaster />
	</div>
{/if}
