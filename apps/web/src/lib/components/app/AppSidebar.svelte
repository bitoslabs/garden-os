<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { page } from '$app/state';
	import { mode, setMode } from 'mode-watcher';
	import { nav } from '$lib/stores/nav.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	const currentPath = $derived(page.url.pathname as string);
	const isDark = $derived(mode.current === 'dark');

	const railItems = $derived.by(() => {
		const base = [
			{ to: '/', icon: 'layout-dashboard', label: 'nav.dashboard' },
			{ to: '/simulator', icon: 'flask-conical', label: 'nav.simulator' },
			{ to: '/land', icon: 'map-pinned', label: 'nav.land' },
			{ to: '/plantings', icon: 'sprout', label: 'nav.plantings' },
			{ to: '/orchards', icon: 'trees', label: 'nav.orchards' },
			{ to: '/harvest', icon: 'shopping-basket', label: 'nav.harvest' }
		];
		if (nav.mode === 'farm') {
			return [
				...base,
				{ to: '/tasks', icon: 'list-checks', label: 'nav.tasks' },
				{ to: '/inventory', icon: 'boxes', label: 'nav.inventory' },
				{ to: '/livestock', icon: 'egg', label: 'nav.livestock' },
				{ to: '/finance', icon: 'banknote', label: 'nav.finance' }
			];
		}
		return [
			...base,
			{ to: '/irrigation', icon: 'droplets', label: 'nav.irrigation' },
			{ to: '/pests', icon: 'bug', label: 'nav.pests' }
		];
	});

	function isActive(to: string): boolean {
		if (to === '/') return currentPath === '/';
		return currentPath === to || currentPath.startsWith(to + '/');
	}
</script>

<!-- Floating vertical icon rail (Finexy-style) on md+ screens -->
<aside
	class="hidden w-[76px] shrink-0 flex-col items-center justify-between py-3 pl-3 pr-1 md:flex"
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

	<!-- Middle: Floating vertical icon navigation capsule -->
	<nav
		class="bento-card no-scrollbar my-3 flex max-h-[60vh] flex-col items-center gap-1.5 overflow-y-auto rounded-full p-1.5"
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

	<!-- Bottom: Knowledge & Settings pill -->
	<div class="bento-card flex flex-col items-center gap-1 rounded-full p-1.5">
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
		<a
			href="/settings"
			title={t('nav.settings')}
			aria-label={t('nav.settings')}
			class="flex h-9 w-9 items-center justify-center rounded-full transition {isActive('/settings')
				? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
				: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
		>
			<Icon name="settings" size={16} />
		</a>
	</div>
</aside>
