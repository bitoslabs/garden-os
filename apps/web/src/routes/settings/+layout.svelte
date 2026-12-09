<script lang="ts">
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import { fly } from 'svelte/transition';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { allSettingsSections, findSettingsSection } from '$lib/components/settings/sections';

	let { children } = $props();

	const path = $derived(page.url.pathname);
	const isIndex = $derived(path === '/settings' || path === '/settings/');
	const current = $derived(findSettingsSection(path));
	const mobileTitle = $derived(isIndex ? t('settings.title') : current ? t(current.labelKey) : '');
	function isActive(to: string) {
		return path === to;
	}

	// Desktop keeps the original instant section swap (no slide transition);
	// the iOS slide-in only plays on mobile.
	let isDesktop = $state(false);
	$effect(() => {
		if (!browser) return;
		const mq = window.matchMedia('(min-width: 1024px)');
		const sync = () => (isDesktop = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
</script>

<svelte:head><title>{mobileTitle} · {t('settings.title')} · GardenOS</title></svelte:head>

<!-- Desktop: original settings header -->
<div class="hidden lg:block">
	<PageHeader
		eyebrow={t('navGroups.system')}
		title={t('settings.title')}
		subtitle={t('settings.subtitle')}
	/>
</div>

<div class="flex flex-col lg:flex-row lg:gap-6">
	<!-- Desktop: sleek grouped sticky bento nav -->
	<nav class="sticky top-2 hidden w-60 shrink-0 self-start lg:block">
		<div class="bento-card flex flex-col gap-0.5 rounded-2xl p-2">
			{#each allSettingsSections as s (s.key)}
				{@const active = isActive(s.to)}
				<a
					href={s.to}
					class="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium whitespace-nowrap transition {active
						? 'bg-[var(--accent-dim)] font-semibold text-[var(--fg)]'
						: 'text-muted hover:bg-surface-2 hover:text-fg'}"
				>
					<span
						class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition {active
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'bg-surface-2 text-muted'}"
					>
						<Icon name={s.icon} size={13} />
					</span>
					<span class="truncate">{t(s.labelKey)}</span>
				</a>
			{/each}
		</div>
	</nav>

	<!-- Content column (rendered once, shared by both shells) -->
	<div class="min-w-0 flex-1">
		<!-- Mobile only: iOS sticky nav bar with back button (hidden on sub-pages' index) -->
		{#if !isIndex}
			<div
				class="border-app sticky -top-4 z-30 -mx-[var(--content-padding)] border-b bg-[var(--bg)]/80 px-[var(--content-padding)] backdrop-blur-xl sm:-mx-[var(--content-padding-sm)] sm:px-[var(--content-padding-sm)] md:-mx-[var(--content-padding-md)] md:px-[var(--content-padding-md)] lg:hidden"
			>
				<div class="mx-auto flex h-12 max-w-2xl items-center gap-1">
					<a
						href="/settings"
						aria-label={t('settings.title')}
						class="ios-back text-accent flex items-center gap-0.5 text-[15px] font-medium transition-transform active:scale-95"
					>
						<Icon name="chevron-left" size={24} strokeWidth={2.25} class="-ml-1 h-6 w-6" />
						<span class="-ml-1">{t('settings.title')}</span>
					</a>
					<div class="flex-1"></div>
					<span class="truncate pr-0.5 text-[15px] font-semibold">{mobileTitle}</span>
				</div>
			</div>
		{/if}

		<div class="mx-auto w-full max-w-2xl pt-4 pb-20 lg:max-w-none lg:pt-0 lg:pb-20">
			{#key path}
				<div in:fly={{ x: 16, duration: isDesktop ? 0 : 220, opacity: 0.6 }} class="min-w-0">
					{@render children?.()}
				</div>
			{/key}
		</div>
	</div>
</div>

<style>
	.ios-back:active {
		opacity: 0.55;
	}
</style>
