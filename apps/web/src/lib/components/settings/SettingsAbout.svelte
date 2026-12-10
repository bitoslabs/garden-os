<script lang="ts">
	import { GARDEN_KINDS } from '$lib/types/garden-kinds';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const version = '0.1.0';
	const kindCount = Object.keys(GARDEN_KINDS).length;
	const kindEntries = Object.entries(GARDEN_KINDS).slice(0, 24) as [string, number][];

	const features = [
		{ icon: 'key-round', title: t('sec.featureNostr'), desc: t('sec.featureNostrDesc') },
		{ icon: 'wifi-off', title: t('sec.featureOffline'), desc: t('sec.featureOfflineDesc') },
		{ icon: 'languages', title: t('sec.featureI18n'), desc: t('sec.featureI18nDesc') },
		{ icon: 'palette', title: t('sec.featureTheme'), desc: t('sec.featureThemeDesc') }
	];
</script>

<SettingsSection icon="info" title={t('sec.aboutTitle')} description={t('sec.aboutDesc')}>
	<GlassCard class="mb-4 p-6 text-center">
		<div
			class="accent-glow mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent)]"
		>
			<span class="display-font text-3xl font-bold text-[var(--bg)]">G</span>
		</div>
		<h3 class="display-font text-xl font-bold">GardenOS</h3>
		<div class="text-muted mt-1 text-xs">{t('sec.version', { n: version })}</div>
		<p class="text-muted mx-auto mt-4 max-w-md text-sm leading-relaxed">{t('sec.aboutBody')}</p>
		<div class="mt-5 flex flex-wrap items-center justify-center gap-2.5">
			<a
				href="/welcome"
				class="btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
			>
				<Icon name="sparkles" size={13} class="text-accent" />
				Open Welcome Guide
			</a>
			{#if ui.canInstall}
				<button
					type="button"
					onclick={() => void ui.triggerInstall()}
					class="btn-accent inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
				>
					<Icon name="download" size={13} />
					Install App (PWA)
				</button>
			{/if}
		</div>
	</GlassCard>

	<div class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
		{#each features as f (f.title)}
			<GlassCard class="flex items-center gap-3 p-4">
				<div class="bg-surface-2 flex h-9 w-9 items-center justify-center rounded-lg">
					<Icon name={f.icon} size={16} class="text-accent" />
				</div>
				<div>
					<div class="text-sm font-semibold">{f.title}</div>
					<div class="text-muted text-xs">{f.desc}</div>
				</div>
			</GlassCard>
		{/each}
	</div>

	<GlassCard class="p-6">
		<div class="mb-3 flex items-center gap-2">
			<Icon name="hash" size={14} class="text-accent" />
			<h3 class="text-sm font-semibold">{t('sec.kindRegistry')}</h3>
		</div>
		<p class="text-muted mb-4 text-xs">{t('sec.kindDesc', { n: kindCount })}</p>
		<div class="flex flex-wrap gap-1.5">
			{#each kindEntries as [name, kind] (name)}
				<span
					class="bg-surface-2 text-muted rounded-md px-2 py-1 font-mono text-[10px]">{kind}</span
				>
			{/each}
			{#if kindCount > 24}
				<span class="text-muted-2 rounded-md px-2 py-1 text-[10px]">+{kindCount - 24}</span>
			{/if}
		</div>
	</GlassCard>

	<div class="text-muted mt-6 flex items-center justify-center gap-4 text-xs">
		<a href="https://kit.svelte.dev" target="_blank" rel="noreferrer" class="hover:text-accent flex items-center gap-1">
			<Icon name="external-link" size={10} /> SvelteKit
		</a>
		<span>·</span>
		<a href="https://github.com/nostr-protocol/nips" target="_blank" rel="noreferrer" class="hover:text-accent flex items-center gap-1">
			<Icon name="external-link" size={10} /> Nostr NIPs
		</a>
	</div>
</SettingsSection>
