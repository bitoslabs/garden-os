<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from './AppLogo.svelte';
	import AppSyncStatus from './AppSyncStatus.svelte';
	import QuickSettings from './QuickSettings.svelte';
	import { nav } from '$lib/stores/nav.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { auth } from '$lib/stores/auth.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { clickOutside } from '$lib/actions/clickOutside';

	let menuOpen = $state(false);
	let scrolled = $state(false);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const onScroll = () => {
			scrolled = window.scrollY > 8;
		};
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	const currentPath = $derived(page.url.pathname as string);
	const identity = $derived(settings.state.identity);
	const rawName = $derived(identity.name?.trim() ?? '');
	const isAnonymous = $derived(!rawName);
	const displayName = $derived(rawName || t('account.anonymous'));
	const displayPicture = $derived(identity.picture);
	const initials = $derived(
		isAnonymous
			? 'AN'
			: displayName
					.split(/\s+/)
					.map((w) => w[0])
					.filter(Boolean)
					.join('')
					.slice(0, 2)
					.toUpperCase()
	);
	const npubShort = $derived(
		settings.npub ? `${settings.npub.slice(0, 14)}…${settings.npub.slice(-4)}` : ''
	);
	const canLock = $derived(identity.method === 'nsec' && identity.encrypted && !settings.locked);

	// Curated 5-tab primary workflow pill (all other modules stay cleanly in Sidebar & ⌘K)
	const topTabs = $derived.by(() => {
		const enabled = nav.allEnabledLinks.filter(
			(item) => item.to !== '/knowledge' && item.to !== '/settings'
		);
		const byRoute = new Map(enabled.map((item) => [item.to, item]));
		const priorityRoutes =
			nav.mode === 'farm'
				? ['/', '/plantings', '/harvest', '/tasks', '/marketplace', '/irrigation', '/simulator']
				: ['/', '/plantings', '/harvest', '/irrigation', '/simulator', '/land', '/crops'];

		const picked: typeof enabled = [];
		for (const route of priorityRoutes) {
			const match = byRoute.get(route);
			if (match && picked.length < 5) picked.push(match);
		}
		for (const item of enabled) {
			if (picked.length >= 5) break;
			if (!picked.some((p) => p.to === item.to)) picked.push(item);
		}
		return picked;
	});

	/** Crisp 1-word short label for top pill so header never overflows. */
	function shortTabLabel(to: string, labelKey: string): string {
		const full = t(labelKey);
		if (to === '/irrigation') return full.split(/[&/]/)[0].trim();
		if (to === '/land') return full.split(/[&/]/)[0].trim();
		if (to === '/simulator') return full.replace(/^Farm\s+/i, '');
		return full;
	}

	function isTabActive(to: string): boolean {
		if (to === '/') return currentPath === '/';
		return currentPath === to || currentPath.startsWith(to + '/');
	}

	function navigate(to: string) {
		menuOpen = false;
		goto(to);
	}
</script>

<!-- Full-width transparent floating pill header (soft blur only on mobile when scrolled) -->
<header
	class="sticky top-0 z-20 w-full transition-colors duration-200 md:bg-transparent md:backdrop-blur-none {scrolled
		? 'bg-[var(--bg)]/70 backdrop-blur-md'
		: 'bg-transparent'}"
>
	<div class="flex w-full items-center justify-between gap-3 px-3 py-3 sm:px-5 lg:px-6">
		<!-- Left: Mobile hamburger + Brand Logo -->
		<div class="flex items-center gap-2.5">
			<button
				type="button"
				class="bento-card flex h-10 w-10 shrink-0 items-center justify-center rounded-full md:hidden"
				aria-label={t('header.openMenu')}
				onclick={() => (ui.mobileNavOpen = true)}
			>
				<Icon name="menu" size={17} />
			</button>
			<a href="/" aria-label={t('header.home')} class="flex items-center gap-2">
				<AppLogo size={32} />
			</a>
		</div>

		<!-- Center: Dynamic Floating Pill Navigation Bar (lg+) -->
		<nav
			aria-label="Top navigation"
			class="bento-card hidden h-10 items-center gap-0.5 rounded-full p-1 lg:flex"
		>
			{#each topTabs as tab (tab.to)}
				{@const active = isTabActive(tab.to)}
				<a
					href={tab.to}
					class="flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition {active
						? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
						: 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
				>
					{#if active}
						<Icon name={tab.icon} size={13} />
					{/if}
					<span>{shortTabLabel(tab.to, tab.label)}</span>
				</a>
			{/each}
		</nav>

		<!-- Right: Uniform h-10 status pill + utility icon cluster + unified auth/profile pill -->
		<div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
			<div class="hidden xl:flex"><AppSyncStatus /></div>

			<!-- Utility icon pill (exact h-10 height matching all neighboring pills) -->
			<div class="bento-card flex h-10 items-center gap-0.5 rounded-full px-1">
				<button
					type="button"
					class="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
					aria-label={t('header.search')}
					title="{t('header.search')} (⌘K)"
					onclick={() => (ui.cmdkOpen = true)}
				>
					<Icon name="search" size={15} />
				</button>

				<button
					type="button"
					class="relative flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
					aria-label={t('header.notifications')}
				>
					<Icon name="bell" size={15} />
					<span class="notif-dot"></span>
				</button>

				<QuickSettings />
			</div>

			<!-- Unified Auth Split-Pill (signed out) OR Profile Pill (signed in) — exact h-10 -->
			{#if !settings.isLoggedIn}
				<div class="bento-card flex h-10 items-center gap-1 rounded-full p-1">
					<a
						href="/login"
						class="hidden h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--fg)] sm:inline-flex"
					>
						<Icon name="log-in" size={13} />{t('header.signIn')}
					</a>
					<a
						href="/register"
						class="btn-accent inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
					>
						<Icon name="user-plus" size={13} />
						<span class="hidden sm:inline">{t('header.getStarted')}</span>
						<span class="sm:hidden">{t('header.start')}</span>
					</a>
				</div>
			{:else}
				<div class="relative shrink-0" use:clickOutside={() => (menuOpen = false)}>
					<button
						type="button"
						class="bento-card flex h-10 cursor-pointer items-center gap-2 rounded-full p-1 pr-2.5 transition hover:border-[var(--accent)]/60 sm:pr-3.5"
						onclick={() => (menuOpen = !menuOpen)}
					>
						{#if settings.locked}
							<div
								class="flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(251,191,36,0.15)]"
								title={t('account.lockedHint')}
							>
								<Icon name="lock" size={13} class="text-warning" />
							</div>
						{:else}
							<div
								class="avatar-grad flex h-8 w-8 items-center justify-center overflow-hidden rounded-full ring-2 ring-[var(--accent)]"
							>
								{#if displayPicture}
									<img src={displayPicture} alt={displayName} class="h-full w-full object-cover" />
								{:else}
									<span class="text-xs font-bold text-[var(--accent-contrast)]">{initials}</span>
								{/if}
							</div>
						{/if}
						<div class="hidden text-left leading-tight sm:block">
							<div class="max-w-[116px] truncate text-xs font-semibold text-[var(--fg)]">
								{displayName}
							</div>
							<div class="text-muted font-mono text-[10px]">{npubShort}</div>
						</div>
						<Icon name="chevron-down" size={12} class="text-muted hidden sm:flex" />
					</button>

					{#if menuOpen}
						<div
							class="popover-panel fade-up motion-fast absolute top-12 right-0 z-50 w-64 rounded-2xl p-1.5"
						>
							<button
								class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
								onclick={() => navigate(`/u/${settings.npub}`)}
							>
								<Icon name="external-link" size={14} class="text-muted" />{t(
									'account.publicProfile'
								)}
							</button>
							<button
								class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
								onclick={() => navigate('/settings/modules')}
							>
								<Icon name="blocks" size={14} class="text-muted" />{t('settings.modules')}
							</button>
							<button
								class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
								onclick={() => navigate('/settings/account')}
							>
								<Icon name="settings" size={14} class="text-muted" />{t('account.settings')}
							</button>
							{#if settings.locked}
								<button
									class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
									onclick={() => navigate('/settings/account')}
								>
									<Icon name="lock-open" size={14} class="text-muted" />{t('account.unlock')}
								</button>
							{:else if canLock}
								<button
									class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
									onclick={() => {
										settings.lock();
										menuOpen = false;
									}}
								>
									<Icon name="lock" size={14} class="text-muted" />{t('account.lock')}
								</button>
							{/if}
							<div class="my-1 h-px bg-[var(--border)]"></div>
							<button
								class="hover:bg-surface text-negative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
								onclick={() => {
									auth.logout();
									menuOpen = false;
								}}
							>
								<Icon name="log-out" size={14} />{t('account.signOut')}
							</button>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</header>

<style>
	.notif-dot {
		position: absolute;
		top: 6px;
		right: 7px;
		width: 7px;
		height: 7px;
		background: var(--accent);
		border-radius: 50%;
		border: 1.5px solid var(--panel);
	}
</style>
