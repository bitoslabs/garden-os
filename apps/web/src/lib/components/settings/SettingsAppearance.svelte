<script lang="ts">
	import { mode, setMode } from 'mode-watcher';
	import { settings } from '$lib/stores/settings.svelte';
	import { ACCENTS } from '$lib/utils/accents';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const themeOptions = [
		{ value: 'light', label: t('theme.light'), icon: 'sun' },
		{ value: 'dark', label: t('theme.dark'), icon: 'moon' }
	] as const;
	const fontOptions = [
		{ value: 'sm', label: 'A', size: '14px' },
		{ value: 'base', label: 'A', size: '16px' },
		{ value: 'lg', label: 'A', size: '18px' },
		{ value: 'xl', label: 'A', size: '20px' }
	] as const;
	const densityOptions = [
		{ value: 'comfortable', label: t('theme.comfortable'), icon: 'align-vertical-space-around' },
		{ value: 'compact', label: t('theme.compact'), icon: 'align-vertical-justify-center' }
	] as const;
	const radiusOptions = [
		{ value: 'sharp', label: t('theme.sharp') },
		{ value: 'normal', label: t('theme.normal') },
		{ value: 'soft', label: t('theme.soft') }
	] as const;

	function setTheme(v: 'light' | 'dark') {
		setMode(v);
	}
</script>

<SettingsSection icon="palette" title={t('sec.appearanceTitle')} description={t('sec.appearanceDesc')}>
	<!-- Theme -->
	<GlassCard class="mb-4 p-6">
		<div class="text-muted mb-4 text-xs font-semibold uppercase tracking-wider">{t('theme.label')}</div>
		<div class="grid max-w-md grid-cols-2 gap-3">
			{#each themeOptions as opt (opt.value)}
				<button
					class="flex items-center gap-3 rounded-xl border p-4 transition {mode.current === opt.value
						? 'border-accent bg-accent-dim'
						: 'border-app bg-surface hover:bg-surface-2'}"
					onclick={() => setTheme(opt.value)}
				>
					<div
						class="flex h-10 w-10 items-center justify-center rounded-lg {opt.value === 'dark'
							? 'bg-[#0a0e0a]'
							: 'bg-[#f3f6f1]'}"
					>
						<Icon name={opt.icon} size={16} class={opt.value === 'dark' ? 'text-[#c4f042]' : 'text-[#4d7c0f]'} />
					</div>
					<span class="font-medium">{opt.label}</span>
					{#if mode.current === opt.value}
						<Icon name="check" size={16} class="text-accent ml-auto" />
					{/if}
				</button>
			{/each}
		</div>
	</GlassCard>

	<!-- Accent -->
	<GlassCard class="mb-4 p-6">
		<div class="mb-4 flex items-center justify-between">
			<div class="text-muted text-xs font-semibold uppercase tracking-wider">{t('theme.accent')}</div>
			<span class="text-muted-2 capitalize">{settings.state.appearance.accentKey}</span>
		</div>
		<div class="grid grid-cols-6 gap-2.5 sm:grid-cols-12">
			{#each ACCENTS as a (a.key)}
				<button
					class="relative aspect-square rounded-xl border-2 transition {settings.state.appearance
						.accentKey === a.key
						? 'scale-105 border-[var(--fg)]'
						: 'border-transparent hover:scale-105'}"
					style={`background: ${a.swatch}`}
					title={a.label}
					onclick={() => settings.setAccent(a.key)}
				>
					{#if settings.state.appearance.accentKey === a.key}
						<Icon name="check" size={14} class="text-[var(--bg)] absolute inset-0 m-auto" />
					{/if}
				</button>
			{/each}
		</div>
	</GlassCard>

	<!-- Font size -->
	<GlassCard class="mb-4 p-6">
		<div class="mb-4">
			<div class="text-muted text-xs font-semibold uppercase tracking-wider">{t('theme.fontSize')}</div>
			<div class="text-muted-2 mt-0.5 text-xs">{t('theme.fontSizeHint')}</div>
		</div>
		<div class="grid grid-cols-4 gap-3">
			{#each fontOptions as opt (opt.value)}
				<button
					class="rounded-xl border p-4 text-center transition {settings.state.appearance.fontScale ===
					opt.value
						? 'border-accent bg-accent-dim'
						: 'border-app bg-surface hover:bg-surface-2'}"
					onclick={() => settings.setFontScale(opt.value as any)}
				>
					<div class="mb-1 font-bold" style={`font-size: ${opt.size}`}>{opt.label}</div>
					<div class="text-muted text-[11px]">{opt.value}</div>
				</button>
			{/each}
		</div>
	</GlassCard>

	<!-- Density -->
	<GlassCard class="p-6">
		<div class="text-muted mb-4 text-xs font-semibold uppercase tracking-wider">{t('theme.density')}</div>
		<div class="grid max-w-md grid-cols-2 gap-3">
			{#each densityOptions as opt (opt.value)}
				<button
					class="flex items-center gap-3 rounded-xl border p-4 transition {settings.state.appearance
						.density === opt.value
						? 'border-accent bg-accent-dim'
						: 'border-app bg-surface hover:bg-surface-2'}"
					onclick={() => settings.setDensity(opt.value as any)}
				>
					<Icon name={opt.icon} size={16} class="text-accent" />
					<span class="text-sm font-medium">{opt.label}</span>
					{#if settings.state.appearance.density === opt.value}
						<Icon name="check" size={16} class="text-accent ml-auto" />
					{/if}
				</button>
			{/each}
		</div>
	</GlassCard>

	<!-- Radius -->
	<GlassCard class="p-6">
		<div class="text-muted mb-4 text-xs font-semibold uppercase tracking-wider">{t('theme.radius')}</div>
		<div class="grid max-w-md grid-cols-3 gap-3">
			{#each radiusOptions as opt (opt.value)}
				<button
					class="rounded-xl border p-4 text-center transition {settings.state.appearance.radius ===
					opt.value
						? 'border-accent bg-accent-dim'
						: 'border-app bg-surface hover:bg-surface-2'}"
					onclick={() => settings.setRadius(opt.value)}
				>
					<div
						class="bg-surface-2 mb-2 h-8 {opt.value === 'sharp'
							? 'rounded-sm'
							: opt.value === 'normal'
								? 'rounded-lg'
								: 'rounded-2xl'}"
					></div>
					<span class="text-sm font-medium">{opt.label}</span>
				</button>
			{/each}
		</div>
	</GlassCard>
</SettingsSection>
