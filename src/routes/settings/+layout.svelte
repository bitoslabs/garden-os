<script lang="ts">
	import { page } from '$app/state';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let { children } = $props();

	const sections = [
		{ key: 'account', to: '/settings/account', label: 'settings.account', icon: 'key-round' },
		{ key: 'profile', to: '/settings/profile', label: 'settings.profile', icon: 'tractor' },
		{ key: 'appearance', to: '/settings/appearance', label: 'settings.appearance', icon: 'palette' },
		{ key: 'relays', to: '/settings/relays', label: 'settings.relays', icon: 'radio' },
		{ key: 'locale', to: '/settings/locale', label: 'settings.locale', icon: 'globe' },
		{ key: 'notifications', to: '/settings/notifications', label: 'settings.notifications', icon: 'bell' },
		{ key: 'data', to: '/settings/data', label: 'settings.data', icon: 'database' },
		{ key: 'about', to: '/settings/about', label: 'settings.about', icon: 'info' }
	] as const;

	const path = $derived(page.url.pathname);
	function isActive(to: string) {
		return path === to;
	}

	// Keep the active chip scrolled into view on mobile when the section changes.
	let chipBar = $state<HTMLDivElement | null>(null);
	$effect(() => {
		// depend on path so it re-runs on navigation
		void path;
		if (!chipBar) return;
		const active = chipBar.querySelector<HTMLElement>('[data-active="true"]');
		active?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
	});
</script>

<svelte:head><title>{t('settings.title')} · GardenOS</title></svelte:head>

<PageHeader
	eyebrow={t('navGroups.system')}
	title={t('settings.title')}
	subtitle={t('settings.subtitle')}
/>

<!-- Mobile: sticky, horizontally scrollable section chips -->
<div
	class="bg-[var(--bg)]/85 sticky top-0 z-20 -mx-[var(--content-padding)] mb-4 border-b border-app px-[var(--content-padding)] py-2.5 backdrop-blur-md sm:-mx-[var(--content-padding-sm)] sm:px-[var(--content-padding-sm)] md:-mx-[var(--content-padding-md)] md:px-[var(--content-padding-md)] lg:hidden"
>
	<div bind:this={chipBar} class="no-scrollbar flex snap-x gap-2 overflow-x-auto">
		{#each sections as s (s.key)}
			<a
				href={s.to}
				data-active={isActive(s.to)}
				class="flex shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition {isActive(
					s.to
				)
					? 'border-accent bg-accent-dim text-accent'
					: 'border-app bg-surface text-muted'}"
			>
				<Icon name={s.icon} size={14} />
				<span>{t(s.label)}</span>
			</a>
		{/each}
	</div>
</div>

<div class="flex flex-col gap-6 lg:flex-row">
	<!-- Desktop: sticky vertical nav -->
	<nav class="sticky -top-2 hidden w-60 shrink-0 self-start lg:block">
		<div class="flex flex-col gap-1">
			{#each sections as s (s.key)}
				<a
					href={s.to}
					class="flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition {isActive(
						s.to
					)
						? 'bg-surface-2 text-fg'
						: 'text-muted hover:bg-surface hover:text-fg'}"
				>
					<Icon
						name={s.icon}
						size={16}
						class={'shrink-0 text-center ' + (isActive(s.to) ? 'text-accent' : 'text-muted')}
					/>
					<span>{t(s.label)}</span>
				</a>
			{/each}
		</div>
	</nav>

	<!-- active sub-page -->
	<div class="min-w-0 flex-1">
		{@render children?.()}
	</div>
</div>
