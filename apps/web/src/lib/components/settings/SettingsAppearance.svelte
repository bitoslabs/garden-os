<script lang="ts">
	import { mode, userPrefersMode, setMode } from 'mode-watcher';
	import { settings, type SurfaceStyle, type FontFamily } from '$lib/stores/settings.svelte';
	import { ACCENTS } from '$lib/utils/accents';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const themeOptions = [
		{ value: 'light', label: t('theme.light'), icon: 'sun', desc: 'Crisp daylight surface' },
		{ value: 'dark', label: t('theme.dark'), icon: 'moon', desc: 'Low-glare field mode' },
		{ value: 'system', label: t('theme.auto'), icon: 'monitor', desc: 'Follows device schedule' }
	] as const;

	const customFontOptions: {
		value: FontFamily;
		label: string;
		sample: string;
		cssFont: string;
	}[] = [
		{
			value: 'chanthavong',
			label: 'Chanthavong',
			sample: 'ສະບາຍດີ',
			cssFont: "'Chanthavong', 'Noto Sans Lao', sans-serif"
		},
		{
			value: 'kom',
			label: 'Kom',
			sample: 'ສະບາຍດີ',
			cssFont: "'Kom', 'Noto Sans Lao', sans-serif"
		},
		{
			value: 'pixelify',
			label: 'Pixelify Sans',
			sample: 'Pixel 01',
			cssFont: "'Pixelify Sans', sans-serif"
		},
		{
			value: 'rainy-hearts',
			label: 'Rainy Hearts',
			sample: 'Rainy ♥',
			cssFont: "'Rainy Hearts', sans-serif"
		}
	];

	const systemFontOptions: {
		value: FontFamily;
		label: string;
		desc: string;
		sample: string;
		cssFont: string;
	}[] = [
		{
			value: 'system',
			label: 'System Auto',
			desc: 'Native OS',
			sample: 'Aa',
			cssFont: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
		},
		{
			value: 'macos',
			label: 'macOS',
			desc: 'SF Pro',
			sample: 'Aa',
			cssFont: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif"
		},
		{
			value: 'ios',
			label: 'iOS',
			desc: 'SF Rounded',
			sample: 'Aa',
			cssFont: "'-apple-system', 'SF Pro Rounded', 'SF Pro Text', sans-serif"
		},
		{
			value: 'windows',
			label: 'Windows',
			desc: 'Segoe UI',
			sample: 'Aa',
			cssFont: "'Segoe UI Variable', 'Segoe UI', sans-serif"
		},
		{
			value: 'android',
			label: 'Android',
			desc: 'Roboto',
			sample: 'Aa',
			cssFont: "'Roboto', 'Noto Sans', sans-serif"
		}
	];

	const activeFontLabel = $derived.by(() => {
		const current = settings.state.appearance.fontFamily ?? 'default';
		if (current === 'default') return 'Default';
		return (
			customFontOptions.find((f) => f.value === current)?.label ??
			systemFontOptions.find((f) => f.value === current)?.label ??
			'Default'
		);
	});

	const fontOptions = [
		{ value: 'sm', label: 'A', size: '14px', name: 'Small', px: '14px' },
		{ value: 'base', label: 'A', size: '16px', name: 'Base', px: '16px' },
		{ value: 'lg', label: 'A', size: '18px', name: 'Large', px: '18px' },
		{ value: 'xl', label: 'A', size: '20px', name: 'Extra', px: '20px' }
	] as const;

	const densityOptions = [
		{
			value: 'comfortable',
			label: t('theme.comfortable'),
			desc: 'Balanced spacing',
			icon: 'align-vertical-space-around'
		},
		{
			value: 'compact',
			label: t('theme.compact'),
			desc: 'More data per screen',
			icon: 'align-vertical-justify-center'
		}
	] as const;

	const surfaceOptions: {
		value: SurfaceStyle;
		label: string;
		desc: string;
		badge?: string;
		icon: string;
	}[] = [
		{
			value: 'classic',
			label: 'Classic',
			desc: 'Clean minimal bento cards',
			icon: 'layout-grid'
		},
		{
			value: 'frosted-matte',
			label: 'Frosted Matte',
			desc: 'Soft botanical matte, no glass',
			icon: 'cloud'
		},
		{
			value: 'mono-silk',
			label: 'Mono Silk',
			desc: 'Swiss satin mist + crisp rim',
			badge: 'New',
			icon: 'contrast'
		},
		{
			value: 'frosted',
			label: 'Frosted Glass',
			desc: 'Calm translucent matte blur',
			icon: 'layers'
		},
		{
			value: 'liquid-glass',
			label: 'Liquid Glass',
			desc: 'Refracting glass + specular rim',
			icon: 'sparkles'
		},
		{
			value: 'morphism',
			label: 'Soft Morphism',
			desc: 'Tactile extruded soft UI',
			icon: 'box'
		},
		{
			value: 'high-contrast',
			label: 'High Contrast',
			desc: 'Crisp borders for outdoor sun',
			icon: 'sun-medium'
		}
	];

	const radiusOptions = [
		{ value: 'sharp', label: t('theme.sharp'), preview: 'rounded-sm' },
		{ value: 'normal', label: t('theme.normal'), preview: 'rounded-lg' },
		{ value: 'soft', label: t('theme.soft'), preview: 'rounded-2xl' }
	] as const;

	function setTheme(v: 'light' | 'dark' | 'system') {
		setMode(v);
	}
</script>

<SettingsSection icon="palette" title={t('sec.appearanceTitle')} description={t('sec.appearanceDesc')}>
	<div class="space-y-4">
		<!-- Live Theme & Token Preview -->
		<GlassCard class="p-5">
			<div class="mb-3 flex items-center justify-between gap-2">
				<span class="text-muted text-xs font-semibold tracking-wider uppercase">Live Preview</span>
				<span class="text-muted-2 text-[11px] capitalize">
					{mode.current ?? 'dark'} · {(settings.state.appearance.surfaceStyle ?? 'classic').replace(
						'-',
						' '
					)} · {settings.state.appearance.accentKey}
				</span>
			</div>
			<div
				class="border-app bg-surface flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
			>
				<div class="flex items-center gap-3">
					<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
						<Icon name="sprout" size={18} class="text-accent" />
					</div>
					<div>
						<div class="text-sm font-semibold">Plot 1 · Roma Tomato</div>
						<div class="text-muted text-xs">Projected Grade A yield · +18% moisture</div>
					</div>
				</div>
				<div class="flex items-center gap-2">
					<span
						class="bg-accent-dim text-accent rounded-full px-2.5 py-1 text-[11px] font-semibold"
					>
						Healthy
					</span>
					<span class="btn-accent rounded-lg px-3 py-1.5 text-xs font-semibold">
						Log Harvest
					</span>
				</div>
			</div>
		</GlassCard>

		<!-- Theme -->
		<GlassCard class="p-5">
			<div class="text-muted mb-3 text-xs font-semibold tracking-wider uppercase">
				{t('theme.label')}
			</div>
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
				{#each themeOptions as opt (opt.value)}
					{@const active = userPrefersMode.current === opt.value}
					<button
						type="button"
						class="flex items-center gap-3 rounded-xl border p-3.5 text-left transition {active
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => setTheme(opt.value)}
					>
						<div
							class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg {opt.value ===
							'dark'
								? 'bg-[#0a0e0a]'
								: opt.value === 'light'
									? 'bg-[#f3f6f1]'
									: 'bg-surface-2'}"
						>
							<Icon
								name={opt.icon}
								size={16}
								class={opt.value === 'dark'
									? 'text-[#c4f042]'
									: opt.value === 'light'
										? 'text-[#4d7c0f]'
										: 'text-accent'}
							/>
						</div>
						<div class="min-w-0 flex-1">
							<div class="text-sm font-semibold">{opt.label}</div>
							<div class="text-muted text-[11px]">{opt.desc}</div>
						</div>
						{#if active}
							<Icon name="check" size={16} class="text-accent shrink-0" />
						{/if}
					</button>
				{/each}
			</div>
		</GlassCard>

		<!-- Surface / Theme Style (6 styles in a balanced 3x2 gallery with live visual previews) -->
		<GlassCard class="p-5">
			<div class="mb-3 flex items-center justify-between gap-2">
				<div class="text-muted text-xs font-semibold tracking-wider uppercase">Theme Style</div>
				<span class="text-muted-2 text-xs font-medium capitalize">
					{(settings.state.appearance.surfaceStyle ?? 'classic').replaceAll('-', ' ')}
				</span>
			</div>
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each surfaceOptions as opt (opt.value)}
					{@const active = (settings.state.appearance.surfaceStyle ?? 'classic') === opt.value}
					<button
						type="button"
						onclick={() => settings.setSurfaceStyle(opt.value)}
						class="flex flex-col gap-2.5 rounded-2xl border p-2.5 text-left transition {active
							? 'border-accent bg-accent-dim/70 shadow-sm'
							: 'border-app bg-surface hover:bg-surface-2'}"
					>
						<!-- Mini visual thumbnail previewing the actual surface material -->
						<div
							class="relative flex h-14 w-full items-center justify-center overflow-hidden rounded-xl {opt.value ===
							'liquid-glass'
								? 'bg-gradient-to-br from-emerald-400/50 via-sky-400/40 to-amber-400/50'
								: opt.value === 'frosted'
									? 'bg-gradient-to-br from-emerald-400/25 via-sky-400/20 to-amber-300/25'
									: opt.value === 'frosted-matte'
										? 'bg-[#e8eee6] dark:bg-[#111712]'
										: opt.value === 'mono-silk'
											? 'bg-[#dcdfe4] dark:bg-[#0e1012]'
											: opt.value === 'morphism'
												? 'bg-[#e7ede4] dark:bg-[#111712]'
												: opt.value === 'high-contrast'
													? 'bg-[var(--bg)]'
													: 'bg-[var(--bg-2)]'}"
						>
							<div
								class="flex h-8 w-20 items-center justify-between rounded-lg px-2 {opt.value ===
								'liquid-glass'
									? 'border border-white/70 bg-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_4px_12px_rgba(0,0,0,0.12)] backdrop-blur-md'
									: opt.value === 'frosted'
										? 'border border-white/60 bg-white/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md dark:border-white/15 dark:bg-black/45'
										: opt.value === 'frosted-matte'
											? 'border border-black/10 bg-[#f7faf6] shadow-[0_3px_10px_rgba(20,30,16,0.06)] dark:border-white/10 dark:bg-[#182019]'
											: opt.value === 'mono-silk'
												? 'border border-white/85 bg-gradient-to-b from-white/95 to-[#eaecf0] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_2px_8px_rgba(0,0,0,0.05)] dark:border-white/10 dark:from-[#20242a] dark:to-[#16191d]'
												: opt.value === 'morphism'
												? 'bg-[#ecf1e9] shadow-[4px_4px_8px_rgba(18,30,14,0.12),-4px_-4px_8px_rgba(255,255,255,0.9)] dark:bg-[#111712] dark:shadow-[4px_4px_8px_rgba(0,0,0,0.6),-3px_-3px_7px_rgba(255,255,255,0.05)]'
												: opt.value === 'high-contrast'
													? 'border-2 border-[var(--fg)] bg-[var(--panel)]'
													: 'border border-[var(--border)] bg-[var(--panel)] shadow-xs'}"
							>
								<span class="h-2 w-7 rounded-full bg-[var(--fg)]/30"></span>
								<span class="h-3 w-3 rounded-full bg-[var(--accent)]"></span>
							</div>
							{#if opt.badge}
								<span
									class="bg-accent text-[var(--accent-contrast)] absolute top-1.5 right-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase shadow-xs"
								>
									{opt.badge}
								</span>
							{/if}
						</div>

						<div class="px-1 pb-0.5">
							<div class="flex items-center justify-between gap-1">
								<span class="text-xs font-semibold">{opt.label}</span>
								{#if active}
									<Icon name="check" size={14} class="text-accent shrink-0" />
								{/if}
							</div>
							<div class="text-muted mt-0.5 text-[11px] leading-snug">{opt.desc}</div>
						</div>
					</button>
				{/each}
			</div>
		</GlassCard>

		<!-- Accent -->
		<GlassCard class="p-5">
			<div class="mb-3 flex items-center justify-between">
				<div class="text-muted text-xs font-semibold tracking-wider uppercase">
					{t('theme.accent')}
				</div>
				<span class="text-muted-2 text-xs font-medium capitalize">
					{settings.state.appearance.accentKey}
				</span>
			</div>
			<div class="flex flex-wrap items-center gap-2.5">
				{#each ACCENTS as a (a.key)}
					{@const active = settings.state.appearance.accentKey === a.key}
					<button
						type="button"
						class="relative flex h-9 w-9 items-center justify-center rounded-full transition {active
							? 'scale-110 ring-2 ring-[var(--fg)] ring-offset-2 ring-offset-[var(--panel)]'
							: 'hover:scale-110'}"
						style={`background: ${a.swatch}`}
						title={a.label}
						aria-label={`Select ${a.label} accent`}
						onclick={() => settings.setAccent(a.key)}
					>
						{#if active}
							<Icon name="check" size={14} class="text-[var(--bg)]" />
						{/if}
					</button>
				{/each}
			</div>
		</GlassCard>

		<!-- Font Family (pocket.bitos.space style + OS system fonts) -->
		<GlassCard class="p-5">
			<div class="mb-3 flex items-center justify-between gap-2">
				<div class="text-muted text-xs font-semibold tracking-wider uppercase">Font</div>
				<span class="text-accent text-xs font-semibold">{activeFontLabel}</span>
			</div>

			<!-- Default full-width option -->
			{@const isDefaultFont = (settings.state.appearance.fontFamily ?? 'default') === 'default'}
			<button
				type="button"
				onclick={() => settings.setFontFamily('default')}
				class="mb-2.5 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition {isDefaultFont
					? 'border-accent bg-accent-dim'
					: 'border-app bg-surface hover:bg-surface-2'}"
			>
				<span
					class="text-sm font-semibold"
					style="font-family: 'Plus Jakarta Sans', 'Chanthavong', sans-serif">Default</span
				>
				<span
					class="text-xs font-medium {isDefaultFont ? 'text-accent' : 'text-muted'}"
					style="font-family: 'Plus Jakarta Sans', 'Chanthavong', sans-serif">Aa ກຂ</span
				>
			</button>

			<!-- Custom & Lao Fonts (2-column grid matching pocket.bitos.space) -->
			<div class="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
				{#each customFontOptions as opt (opt.value)}
					{@const active = (settings.state.appearance.fontFamily ?? 'default') === opt.value}
					<button
						type="button"
						onclick={() => settings.setFontFamily(opt.value)}
						class="flex items-center justify-between rounded-xl border px-4 py-3 text-left transition {active
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
					>
						<span class="text-sm font-semibold" style={`font-family: ${opt.cssFont}`}>
							{opt.label}
						</span>
						<span
							class="text-xs {active ? 'text-accent font-medium' : 'text-muted'}"
							style={`font-family: ${opt.cssFont}`}
						>
							{opt.sample}
						</span>
					</button>
				{/each}
			</div>

			<!-- System Platform Fonts (Auto / macOS / iOS / Windows / Android) -->
			<div class="text-muted-2 mb-2 text-[10px] font-semibold tracking-wider uppercase">
				System Fonts
			</div>
			<div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
				{#each systemFontOptions as opt (opt.value)}
					{@const active = (settings.state.appearance.fontFamily ?? 'default') === opt.value}
					<button
						type="button"
						onclick={() => settings.setFontFamily(opt.value)}
						class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition {active
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
					>
						<div class="min-w-0">
							<div class="truncate text-xs font-semibold" style={`font-family: ${opt.cssFont}`}>
								{opt.label}
							</div>
							<div class="text-muted truncate text-[10px]">{opt.desc}</div>
						</div>
						<span
							class="shrink-0 text-xs font-semibold {active ? 'text-accent' : 'text-muted'}"
							style={`font-family: ${opt.cssFont}`}
						>
							{opt.sample}
						</span>
					</button>
				{/each}
			</div>
		</GlassCard>

		<!-- Font size -->
		<GlassCard class="p-5">
			<div class="mb-3">
				<div class="text-muted text-xs font-semibold tracking-wider uppercase">
					{t('theme.fontSize')}
				</div>
				<div class="text-muted-2 mt-0.5 text-xs">{t('theme.fontSizeHint')}</div>
			</div>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
				{#each fontOptions as opt (opt.value)}
					<button
						type="button"
						class="flex flex-col items-center justify-center rounded-xl border p-3.5 text-center transition {settings
							.state.appearance.fontScale === opt.value
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => settings.setFontScale(opt.value)}
					>
						<div class="mb-1 flex h-7 items-center font-bold" style={`font-size: ${opt.size}`}>
							{opt.label}
						</div>
						<div class="text-xs font-semibold">{opt.name}</div>
						<div class="text-muted text-[10px] tabular-nums">{opt.px}</div>
					</button>
				{/each}
			</div>
		</GlassCard>

		<!-- Density & Radius -->
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
			<GlassCard class="p-5">
				<div class="text-muted mb-3 text-xs font-semibold tracking-wider uppercase">
					{t('theme.density')}
				</div>
				<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
					{#each densityOptions as opt (opt.value)}
						<button
							type="button"
							class="flex items-center gap-3 rounded-xl border p-3.5 text-left transition {settings
								.state.appearance.density === opt.value
								? 'border-accent bg-accent-dim'
								: 'border-app bg-surface hover:bg-surface-2'}"
							onclick={() => settings.setDensity(opt.value)}
						>
							<Icon name={opt.icon} size={16} class="text-accent shrink-0" />
							<div class="min-w-0 flex-1">
								<div class="text-sm font-medium">{opt.label}</div>
								<div class="text-muted text-[11px]">{opt.desc}</div>
							</div>
							{#if settings.state.appearance.density === opt.value}
								<Icon name="check" size={16} class="text-accent shrink-0" />
							{/if}
						</button>
					{/each}
				</div>
			</GlassCard>

			<GlassCard class="flex flex-col p-5">
				<div class="text-muted mb-3 text-xs font-semibold tracking-wider uppercase">
					{t('theme.radius')}
				</div>
				<div class="grid flex-1 grid-cols-3 gap-2.5">
					{#each radiusOptions as opt (opt.value)}
						<button
							type="button"
							class="flex flex-col items-center justify-center rounded-xl border p-3.5 text-center transition {settings
								.state.appearance.radius === opt.value
								? 'border-accent bg-accent-dim'
								: 'border-app bg-surface hover:bg-surface-2'}"
							onclick={() => settings.setRadius(opt.value)}
						>
							<div
								class="bg-surface-2 mb-2.5 h-10 w-full border border-[var(--border)] {opt.preview}"
							></div>
							<span class="text-xs font-semibold">{opt.label}</span>
						</button>
					{/each}
				</div>
			</GlassCard>
		</div>
	</div>
</SettingsSection>
