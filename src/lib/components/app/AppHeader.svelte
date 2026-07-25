<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from './AppLogo.svelte';
	import AppSyncStatus from './AppSyncStatus.svelte';
	import QuickSettings from './QuickSettings.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { goto } from '$app/navigation';
	import { clickOutside } from '$lib/actions/clickOutside';

	let menuOpen = $state(false);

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
		settings.npub ? `${settings.npub.slice(0, 18)}…${settings.npub.slice(-6)}` : ''
	);
	const canLock = $derived(identity.method === 'nsec' && identity.encrypted && !settings.locked);

	function nav(to: string) {
		menuOpen = false;
		goto(to);
	}
</script>

<header
	class="border-app sticky top-0 z-20 flex h-[var(--app-header-height)] items-center gap-2 border-b bg-[var(--bg)]/70 px-4 py-3 backdrop-blur-md sm:gap-3 sm:px-6 sm:py-4 md:px-8"
>
	<button
		class="btn-ghost flex h-10 w-10 shrink-0 items-center justify-center rounded-lg md:hidden"
		aria-label={t('header.openMenu')}
		onclick={() => (ui.mobileNavOpen = true)}
	>
		<Icon name="menu" size={16} />
	</button>

	<div class="md:hidden">
		<a href="/" aria-label={t('header.home')}><AppLogo size={28} compact /></a>
	</div>

	<button
		class="input-glass text-muted-2 relative hidden max-w-md flex-1 items-center gap-3 rounded-lg py-2.5 pr-3 pl-11 text-left text-sm sm:flex"
		onclick={() => (ui.cmdkOpen = true)}
	>
		<Icon name="search" size={14} class="text-muted-2 absolute top-1/2 left-4 -translate-y-1/2" />
		<span class="flex-1">{t('header.searchPlaceholder')}</span>
		<kbd class="bg-surface-2 text-muted rounded px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
	</button>

	<button
		class="btn-ghost ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:hidden"
		aria-label={t('header.search')}
		onclick={() => (ui.cmdkOpen = true)}
	>
		<Icon name="search" size={16} />
	</button>

	<div class="flex items-center gap-2 sm:ml-auto">
		<div class="hidden md:flex"><AppSyncStatus /></div>
		<QuickSettings />

		<button
			class="btn-ghost relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
			aria-label={t('header.notifications')}
		>
			<Icon name="bell" size={14} />
			<span class="notif-dot"></span>
		</button>

		<div class="mx-1 hidden h-6 w-px bg-[var(--border)] lg:block"></div>

		{#if !settings.isLoggedIn}
			<a
				href="/login"
				class="btn-ghost hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium lg:flex"
			>
				<Icon name="log-in" size={12} />{t('header.signIn')}
			</a>
			<a
				href="/register"
				class="btn-accent flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
			>
				<Icon name="user-plus" size={12} />
				<span class="hidden sm:inline">{t('header.getStarted')}</span><span class="sm:hidden"
					>{t('header.start')}</span
				>
			</a>
		{:else}
			<div class="relative shrink-0" use:clickOutside={() => (menuOpen = false)}>
				<button
					class="hover:bg-surface flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 transition sm:px-2"
					onclick={() => (menuOpen = !menuOpen)}
				>
					{#if settings.locked}
						<div
							class="flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(251,191,36,0.15)]"
							title={t('account.lockedHint')}
						>
							<Icon name="lock" size={12} class="text-warning" />
						</div>
					{:else}
						<div
							class="avatar-grad flex h-8 w-8 items-center justify-center overflow-hidden rounded-full ring-2 ring-[var(--accent)]"
						>
							{#if displayPicture}
								<img src={displayPicture} alt={displayName} class="h-full w-full object-cover" />
							{:else}
								<span class="text-xs font-bold text-[var(--bg)]">{initials}</span>
							{/if}
						</div>
					{/if}
					<div class="hidden text-left leading-tight md:block">
						<div class="max-w-[140px] truncate text-sm font-semibold">{displayName}</div>
						<div class="text-muted font-mono text-[11px]">{npubShort}</div>
					</div>
					<Icon name="chevron-down" size={12} class="text-muted-2 hidden md:flex" />
				</button>

				{#if menuOpen}
					<div
						class="popover-panel fade-up motion-fast absolute top-12 right-0 z-50 w-64 rounded-2xl p-1.5"
					>
						<button
							class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
							onclick={() => nav(`/u/${settings.npub}`)}
						>
							<Icon name="external-link" size={14} class="text-muted" />{t('account.publicProfile')}
						</button>
						<button
							class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
							onclick={() => nav('/settings/account')}
						>
							<Icon name="settings" size={14} class="text-muted" />{t('account.settings')}
						</button>
						{#if settings.locked}
							<button
								class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition"
								onclick={() => nav('/settings/account')}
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
								settings.logout();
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
</header>

<style>
	.notif-dot {
		position: absolute;
		top: 6px;
		right: 6px;
		width: 8px;
		height: 8px;
		background: var(--accent);
		border-radius: 50%;
		border: 2px solid var(--bg);
	}
</style>
