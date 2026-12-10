<script lang="ts">
	import { ACCENTS } from '$lib/utils/accents';
	import { settings, type SurfaceStyle } from '$lib/stores/settings.svelte';
	import { userPrefersMode, setMode } from 'mode-watcher';
	import Icon from '$lib/components/Icon.svelte';
	import { cn } from '$lib/utils';
	import { clickOutside } from '$lib/actions/clickOutside';
	import { t } from '$lib/utils/i18n.svelte';

	let open = $state(false);

	const themePref = $derived(userPrefersMode.current);

	const themeOpts = [
		{ value: 'light', labelKey: 'theme.light', icon: 'sun' },
		{ value: 'dark', labelKey: 'theme.dark', icon: 'moon' },
		{ value: 'system', labelKey: 'theme.auto', icon: 'monitor' }
	] as const;

	const surfaceOpts: { value: SurfaceStyle; label: string }[] = [
		{ value: 'classic', label: 'Classic' },
		{ value: 'frosted-matte', label: 'Frosted Matte' },
		{ value: 'mono-silk', label: 'Mono Silk' },
		{ value: 'frosted', label: 'Frosted Glass' },
		{ value: 'liquid-glass', label: 'Liquid' },
		{ value: 'morphism', label: 'Morphism' },
		{ value: 'high-contrast', label: 'Contrast' }
	];

	const languageOpts = [
		{ value: 'en', shortLabel: 'EN', label: 'English' },
		{ value: 'lo', shortLabel: 'LO', label: 'ລາວ' }
	] as const;

	const fontOpts = [
		{ value: 'sm', label: 'A−' },
		{ value: 'base', label: 'A' },
		{ value: 'lg', label: 'A+' },
		{ value: 'xl', label: 'A++' }
	] as const;

	const radiusOpts = [
		{ value: 'sharp', labelKey: 'theme.sharp' },
		{ value: 'normal', labelKey: 'theme.normal' },
		{ value: 'soft', labelKey: 'theme.soft' }
	] as const;

	const densityOpts = [
		{ value: 'comfortable', labelKey: 'theme.comfortable' },
		{ value: 'compact', labelKey: 'theme.compact' }
	] as const;

	function setTheme(v: string) {
		setMode(v as 'light' | 'dark' | 'system');
	}
</script>

<div class="relative shrink-0" use:clickOutside={() => (open = false)}>
	<button
		type="button"
		class="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--fg)] {open
			? 'bg-[var(--accent-dim)] text-[var(--accent)]'
			: ''}"
		aria-label={t('header.quickSettings')}
		onclick={() => (open = !open)}
	>
		<Icon name="sliders-horizontal" size={15} />
	</button>

	{#if open}
		<div
			class="popover-panel fade-up motion-fast absolute top-12 right-0 z-50 w-72 rounded-2xl p-4"
		>
			<!-- Theme -->
			<div class="mb-4">
				<div class="text-muted-2 mb-2 text-[10px] font-semibold tracking-[0.15em] uppercase">
					{t('theme.label')}
				</div>
				<div class="grid grid-cols-3 gap-1.5">
					{#each themeOpts as o (o.value)}
						<button
							class="flex flex-col items-center gap-1 rounded-lg border py-2 transition {themePref ===
							o.value
								? 'border-accent bg-accent-dim text-fg'
								: 'border-app bg-surface text-muted hover:bg-surface-2'}"
							onclick={() => setTheme(o.value)}
						>
							<Icon name={o.icon} size={14} />
							<span class="text-[11px] font-medium">{t(o.labelKey)}</span>
						</button>
					{/each}
				</div>
			</div>

			<!-- Theme Style (1-click surface switcher) -->
			<div class="mb-4">
				<div class="text-muted-2 mb-2 text-[10px] font-semibold tracking-[0.15em] uppercase">
					Theme Style
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each surfaceOpts as s (s.value)}
						<button
							type="button"
							class={cn(
								'rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
								(settings.state.appearance.surfaceStyle ?? 'classic') === s.value
									? 'border-accent bg-accent-dim text-fg font-semibold'
									: 'border-app bg-surface text-muted hover:bg-surface-2'
							)}
							onclick={() => settings.setSurfaceStyle(s.value)}
						>
							{s.label}
						</button>
					{/each}
				</div>
			</div>

			<!-- Language -->
			<div class="mb-4">
				<div class="mb-2 flex items-center gap-2.5">
					<Icon name="languages" size={14} class="text-muted" />
					<span class="text-sm">{t('sec.language')}</span>
				</div>
				<div class="grid grid-cols-2 gap-1.5">
					{#each languageOpts as o (o.value)}
						<button
							aria-label={o.label}
							class={cn(
								'flex items-center justify-center gap-2 rounded-lg border py-1.5 text-xs font-semibold transition',
								settings.state.locale.lang === o.value
									? 'border-accent bg-accent-dim text-fg'
									: 'border-app bg-surface text-muted hover:bg-surface-2'
							)}
							onclick={() => settings.setLocale({ lang: o.value })}
						>
							<span>{o.shortLabel}</span>
							{#if settings.state.locale.lang === o.value}
								<Icon name="check" size={12} class="text-accent" />
							{/if}
						</button>
					{/each}
				</div>
			</div>

			<!-- Accent -->
			<div class="mb-4">
				<div class="mb-2 flex items-center justify-between">
					<span class="text-muted-2 text-[10px] font-semibold tracking-[0.15em] uppercase"
						>{t('theme.accent')}</span
					>
					<span class="text-muted-2 text-[10px] capitalize"
						>{settings.state.appearance.accentKey}</span
					>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each ACCENTS as a (a.key)}
						<button
							class="relative h-6 w-6 rounded-full border-2 transition {settings.state.appearance
								.accentKey === a.key
								? 'scale-110 border-[var(--fg)]'
								: 'border-transparent hover:scale-110'}"
							style={`background: ${a.swatch}`}
							title={a.label}
							onclick={() => settings.setAccent(a.key)}
						>
							{#if settings.state.appearance.accentKey === a.key}
								<Icon
									name="check"
									size={10}
									class="absolute inset-0 m-auto"
									style="color: var(--bg)"
								/>
							{/if}
						</button>
					{/each}
				</div>
			</div>

			<!-- Quick toggles -->
			<div class="border-app space-y-1 border-t pt-3">
				<div class="py-2">
					<div class="mb-2 flex items-center gap-2.5">
						<Icon name="type" size={14} class="text-muted" />
						<span class="text-sm">{t('theme.fontSize')}</span>
					</div>
					<div class="grid grid-cols-4 gap-1.5">
						{#each fontOpts as o (o.value)}
							<button
								class={cn(
									'rounded-lg border py-1.5 text-xs font-semibold transition',
									settings.state.appearance.fontScale === o.value
										? 'border-accent bg-accent-dim text-fg'
										: 'border-app bg-surface text-muted hover:bg-surface-2'
								)}
								onclick={() => settings.setFontScale(o.value)}>{o.label}</button
							>
						{/each}
					</div>
				</div>
				<div class="py-2">
					<div class="mb-2 flex items-center gap-2.5">
						<Icon name="corner-up-left" size={14} class="text-muted" />
						<span class="text-sm">{t('theme.radius')}</span>
					</div>
					<div class="grid grid-cols-3 gap-1.5">
						{#each radiusOpts as o (o.value)}
							<button
								class={cn(
									'rounded-lg border py-1.5 text-[11px] font-medium transition',
									settings.state.appearance.radius === o.value
										? 'border-accent bg-accent-dim text-fg'
										: 'border-app bg-surface text-muted hover:bg-surface-2'
								)}
								onclick={() => settings.setRadius(o.value)}>{t(o.labelKey)}</button
							>
						{/each}
					</div>
				</div>
				<div class="py-2">
					<div class="mb-2 flex items-center gap-2.5">
						<Icon name="align-vertical-justify-center" size={14} class="text-muted" />
						<span class="text-sm">{t('theme.density')}</span>
					</div>
					<div class="grid grid-cols-2 gap-1.5">
						{#each densityOpts as o (o.value)}
							<button
								class={cn(
									'rounded-lg border py-1.5 text-[11px] font-medium transition',
									settings.state.appearance.density === o.value
										? 'border-accent bg-accent-dim text-fg'
										: 'border-app bg-surface text-muted hover:bg-surface-2'
								)}
								onclick={() => settings.setDensity(o.value)}>{t(o.labelKey)}</button
							>
						{/each}
					</div>
				</div>
				<div class="flex items-center justify-between py-2">
					<div class="flex items-center gap-2.5">
						<Icon name="wifi-off" size={14} class="text-muted" />
						<span class="text-sm">{t('sec.offlineMode')}</span>
					</div>
					<button
						role="switch"
						aria-label={t('sec.offlineMode')}
						aria-checked={settings.state.sync.offlineMode}
						class="relative h-5 w-9 rounded-full transition {settings.state.sync.offlineMode
							? 'bg-[var(--accent)]'
							: 'bg-surface-3'}"
						onclick={() => settings.toggleOfflineMode()}
					>
						<span
							class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all {settings.state
								.sync.offlineMode
								? 'left-[18px]'
								: 'left-0.5'}"
						></span>
					</button>
				</div>
			</div>

			<a
				href="/settings"
				class="border-app text-accent mt-3 flex items-center justify-center gap-2 border-t pt-3 text-sm font-semibold hover:underline"
				onclick={() => (open = false)}
			>
				<Icon name="settings-2" size={12} />
				{t('settings.title')}
			</a>
		</div>
	{/if}
</div>
