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
	import QuickSettings from '$lib/components/app/QuickSettings.svelte';
	import AiCopilotDrawer from '$lib/components/ai/AiCopilotDrawer.svelte';
	import QuickLogFab from '$lib/components/ui/QuickLogFab.svelte';
	import Toaster from '$lib/components/app/Toaster.svelte';
	import { aiSecrets } from '$lib/stores/ai-secrets.svelte';
	import { aiAssistant } from '$lib/stores/ai-assistant.svelte';

	let { children } = $props();

	$effect(() => {
		settings.applyAppearance(mode.current === 'dark' ? 'dark' : 'light');
	});

	if (browser) {
		settings.loadFromStorage();
		aiSecrets.load(settings.value.ai.custom.storagePolicy);
		aiAssistant.loadAuditLog();
		initClient();
	}

	const onKeydown = (e: KeyboardEvent) => {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			ui.cmdkOpen = !ui.cmdkOpen;
		}
	};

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

<!-- Optical SVG water-lens refraction filter for Liquid Glass theme style -->
{#if settings.value.appearance.surfaceStyle === 'liquid-glass'}
	<svg aria-hidden="true" class="pointer-events-none fixed h-0 w-0 opacity-0">
		<defs>
			<filter id="liquid-water-refract" x="-5%" y="-5%" width="110%" height="110%">
				<feTurbulence
					type="fractalNoise"
					baseFrequency="0.012 0.016"
					numOctaves="2"
					seed="7"
					result="noise"
				/>
				<feGaussianBlur in="noise" stdDeviation="2.5" result="softNoise" />
				<feDisplacementMap
					in="SourceGraphic"
					in2="softNoise"
					scale="14"
					xChannelSelector="R"
					yChannelSelector="G"
				/>
			</filter>
		</defs>
	</svg>
{/if}

<svelte:window on:keydown={onKeydown} />

{#if isAuthRoute}
	<div class="relative flex min-h-screen flex-col">
		<div class="absolute top-4 right-4 z-20">
			<QuickSettings />
		</div>
		<div class="flex flex-1 flex-col items-center justify-center px-4 py-10">
			{@render children()}
		</div>
	</div>
{:else}
	<!-- Native single-scroll on mobile (< md); fixed app-shell scroll on desktop (md+) -->
	<div class="flex min-h-dvh flex-col md:h-dvh md:overflow-hidden">
		<AppHeader />
		<div class="flex flex-1 md:min-h-0 md:overflow-hidden">
			<AppSidebar />
			<main class="min-w-0 flex-1 px-3 pt-2 pb-14 sm:px-5 md:min-h-0 md:overflow-y-auto md:px-6 md:pb-8 lg:px-8">
				<div class="mx-auto w-full max-w-[1360px]">
					{@render children()}
				</div>
			</main>
		</div>
		<AppMobileNav />
		<AppCommandPalette />
		<QuickLogFab />
		<AiCopilotDrawer />
		<Toaster />
	</div>
{/if}
