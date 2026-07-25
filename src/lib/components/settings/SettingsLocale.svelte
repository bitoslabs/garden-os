<script lang="ts">
	import { settings } from '$lib/stores/settings.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const languages = [
		{ value: 'en', label: 'English', flag: '🇬🇧' },
		{ value: 'lo', label: 'ລາວ (Lao)', flag: '🇱🇦' }
	] as const;
	const currencies = ['BTC', 'SATS', ...['USD', 'LAK', 'THB', 'VND', 'EUR', 'JPY', 'CNY'].sort()];
	const units = [
		{ value: 'metric', label: t('sec.unitsMetric') },
		{ value: 'imperial', label: t('sec.unitsImperial') }
	] as const;
	const dates = [
		{ value: 'dmy', label: '31/12/2025' },
		{ value: 'mdy', label: '12/31/2025' },
		{ value: 'ymd', label: '2025-12-31' }
	] as const;

	function chooseLang(code: 'en' | 'lo') {
		settings.setLocale({ lang: code });
	}
</script>

<SettingsSection icon="globe" title={t('sec.localeTitle')} description={t('sec.localeDesc')}>
	<GlassCard class="space-y-6 p-6">
		<div>
			<div class="text-muted mb-3 text-xs font-semibold uppercase tracking-wider">
				{t('sec.language')}
			</div>
			<div class="grid max-w-md grid-cols-2 gap-3">
				{#each languages as l (l.value)}
					<button
						class="flex items-center gap-3 rounded-xl border p-4 transition {settings.state.locale
							.lang === l.value
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => chooseLang(l.value)}
					>
						<span class="text-xl">{l.flag}</span>
						<span class="text-sm font-medium">{l.label}</span>
						{#if settings.state.locale.lang === l.value}
							<Icon name="check" size={16} class="text-accent ml-auto" />
						{/if}
					</button>
				{/each}
			</div>
		</div>

		<div>
			<div class="text-muted mb-3 text-xs font-semibold uppercase tracking-wider">
				{t('sec.currency')}
			</div>
			<div class="flex flex-wrap gap-2">
				{#each currencies as c (c)}
					<button
						class="rounded-lg border px-4 py-2 text-sm font-medium transition {settings.state.locale
							.currency === c
							? 'border-accent bg-accent-dim text-accent'
							: 'border-app bg-surface text-muted hover:bg-surface-2'}"
						onclick={() => settings.setLocale({ currency: c })}>{c}</button
					>
				{/each}
			</div>
		</div>

		<div>
			<div class="text-muted mb-3 text-xs font-semibold uppercase tracking-wider">
				{t('sec.measurement')}
			</div>
			<div class="grid max-w-md grid-cols-2 gap-3">
				{#each units as u (u.value)}
					<button
						class="rounded-xl border p-4 text-left transition {settings.state.locale.unitSystem ===
						u.value
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => settings.setLocale({ unitSystem: u.value })}
					>
						<div class="text-sm font-medium">{u.label}</div>
					</button>
				{/each}
			</div>
		</div>

		<div>
			<div class="text-muted mb-3 text-xs font-semibold uppercase tracking-wider">
				{t('sec.dateFormat')}
			</div>
			<div class="grid grid-cols-3 gap-3">
				{#each dates as d (d.value)}
					<button
						class="rounded-xl border p-4 text-center transition {settings.state.locale.dateFormat ===
						d.value
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => settings.setLocale({ dateFormat: d.value })}
					>
						<div class="font-mono text-sm font-semibold">{d.label}</div>
					</button>
				{/each}
			</div>
		</div>
	</GlassCard>
</SettingsSection>
