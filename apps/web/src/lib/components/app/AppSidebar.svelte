<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { page } from '$app/state';
	import { mode, setMode } from 'mode-watcher';
	import { nav } from '$lib/stores/nav.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	const currentPath = $derived(page.url.pathname as string);
	const isDark = $derived(mode.current === 'dark');

	// Show ALL enabled modules from `nav.allEnabledLinks` (except Knowledge & Settings which sit in the bottom pill)
	const railItems = $derived(
		nav.allEnabledLinks.filter((item) => item.to !== '/knowledge' && item.to !== '/settings')
	);

	function isActive(to: string): boolean {
		if (to === '/') return currentPath === '/';
		return currentPath === to || currentPath.startsWith(to + '/');
	}
</script>

<!-- Floating vertical icon rail (shows all enabled feature modules) on md+ screens -->
<aside
	class="hidden w-[76px] shrink-0 flex-col items-center justify-between py-3 pr-1 pl-3 md:flex"
	aria-label="Primary icon navigation"
>
	<!-- Top: Vertical Light / Dark theme pill -->
	<div class="bento-card flex flex-col items-center gap-1 rounded-full p-1.5">
		<button
			type="button"
			onclick={() => setMode('light')}
			aria-label="Light mode"
			title="Light mode"
			class="flex h-9 w-9 items-center justify-center rounded-full transition {!isDark
				? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
				: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
		>
			<Icon name="sun" size={16} />
		</button>
		<button
			type="button"
			onclick={() => setMode('dark')}
			aria-label="Dark mode"
			title="Dark mode"
			class="flex h-9 w-9 items-center justify-center rounded-full transition {isDark
				? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
				: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
		>
			<Icon name="moon" size={16} />
		</button>
	</div>

	<!-- Middle: Floating vertical icon navigation capsule (all enabled modules) -->
	<nav
		class="bento-card no-scrollbar my-3 flex max-h-[62vh] flex-col items-center gap-1 overflow-y-auto rounded-full p-1.5"
	>
		{#each railItems as item (item.to)}
			{@const active = isActive(item.to)}
			<a
				href={item.to}
				title={t(item.label)}
				aria-label={t(item.label)}
				class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition {active
					? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
					: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
			>
				<Icon name={item.icon} size={17} />
			</a>
		{/each}
	</nav>

	<!-- Bottom: Knowledge, Modules toggle shortcut & Settings pill -->
	<div class="bento-card flex flex-col items-center gap-1 rounded-full p-1.5">
		{#if settings.isFeatureEnabled('knowledge')}
			<a
				href="/knowledge"
				title={t('nav.knowledge')}
				aria-label={t('nav.knowledge')}
				class="flex h-9 w-9 items-center justify-center rounded-full transition {isActive('/knowledge')
					? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
					: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
			>
				<Icon name="circle-help" size={16} />
			</a>
		{/if}
		<a
			href="/settings/modules"
			title={t('settings.modules')}
			aria-label={t('settings.modules')}
			class="flex h-9 w-9 items-center justify-center rounded-full transition {isActive('/settings/modules')
				? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
				: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
		>
			<Icon name="blocks" size={16} />
		</a>
		<a
			href="/settings"
			title={t('nav.settings')}
			aria-label={t('nav.settings')}
			class="flex h-9 w-9 items-center justify-center rounded-full transition {currentPath === '/settings' || (currentPath.startsWith('/settings/') && !currentPath.startsWith('/settings/modules'))
				? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
				: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
		>
			<Icon name="settings" size={16} />
		</a>
	</div>
</aside>
