<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import Icon from '$lib/components/Icon.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { settingsGroups } from '$lib/components/settings/sections';
	import type { Locale } from '$lib/i18n';

	// Desktop keeps the original master-detail flow: landing on /settings jumps
	// straight into the default section (Account). Mobile shows this iOS index.
	$effect(() => {
		if (!browser) return;
		if (window.matchMedia('(min-width: 1024px)').matches) {
			goto('/settings/account', { replaceState: true, noScroll: true });
		}
	});

	/** Human-friendly language name shown as a trailing value on the Locale row. */
	const LOCALE_NAMES: Record<Locale, string> = {
		en: 'English',
		lo: 'ລາວ'
	};

	/** Optional trailing value (iOS shows the current value before the chevron). */
	function trailing(key: string): string | null {
		switch (key) {
			case 'account':
				return settings.state.identity.name?.trim()
					? settings.state.identity.name.trim()
					: settings.isLoggedIn
						? settings.state.identity.npub?.slice(0, 10) + '…'
						: null;
			case 'locale':
				return LOCALE_NAMES[settings.state.locale.lang] ?? null;
			case 'ai':
				return !settings.value.ai.enabled
					? 'Off'
					: settings.value.ai.mode === 'bdgo'
						? 'bdgo'
						: 'BYOK';
			case 'modules': {
				const vals = Object.values(settings.value.features);
				const enabledCount = vals.filter(Boolean).length;
				return `${enabledCount}/${vals.length}`;
			}
			case 'appearance':
				return settings.state.appearance.accentKey;
			default:
				return null;
		}
	}
</script>

<svelte:head><title>{t('settings.title')} · GardenOS</title></svelte:head>

<!-- Mobile-only iOS index. Desktop redirects to /settings/account (see $effect). -->
<div class="mb-5 px-1 lg:hidden">
	<h1 class="display-font text-[32px] font-bold tracking-tight sm:text-[34px]">
		{t('settings.title')}
	</h1>
	<p class="text-muted mt-1 text-sm">{t('settings.subtitle')}</p>
</div>

<!-- Inset-grouped list of all settings sections. -->
<div class="space-y-6 lg:hidden">
	{#each settingsGroups as group (group.items.map((i) => i.key).join(','))}
		<section>
			{#if group.titleKey}
				<h2 class="text-muted-2 mb-2 px-4 text-xs font-medium tracking-wide uppercase">
					{t(group.titleKey)}
				</h2>
			{/if}
			<div class="glass overflow-hidden rounded-2xl">
				{#each group.items as item, i (item.key)}
					<a
						href={item.to}
						class="ios-row group flex items-center gap-3.5 px-3 py-2.5 transition-colors {i <
						group.items.length - 1
							? 'border-app border-b'
							: ''}"
					>
						<span
							class="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] shadow-sm"
							style="background:{item.color}"
						>
							<Icon name={item.icon} size={16} strokeWidth={2.5} class="text-white" />
						</span>
						<span class="min-w-0 flex-1 text-[15px] font-medium">{t(item.labelKey)}</span>
						{#if trailing(item.key)}
							<span class="text-muted max-w-[40%] truncate text-[15px]">
								{trailing(item.key)}
							</span>
						{/if}
						<Icon
							name="chevron-right"
							size={16}
							strokeWidth={2.5}
							class="text-muted-2 shrink-0 transition-transform group-hover:translate-x-0.5"
						/>
					</a>
				{/each}
			</div>
		</section>
	{/each}
</div>

<style>
	/* iOS-style active/tap feedback for each row. */
	.ios-row:active {
		background: var(--surface-2);
	}
	@media (hover: hover) {
		.ios-row:hover {
			background: var(--surface);
		}
	}
</style>
