<script lang="ts">
	import { mode, setMode } from 'mode-watcher';
	import { settings, type SurfaceStyle } from '$lib/stores/settings.svelte';
	import { ACCENTS } from '$lib/utils/accents';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const themeOptions = [
		{ value: 'light', label: t('theme.light'), icon: 'sun', desc: 'Crisp daylight surface' },
		{ value: 'dark', label: t('theme.dark'), icon: 'moon', desc: 'Low-glare field mode' }
	] as const;

	const fontOptions = [
		{ value: 'sm', label: 'A', size: '14px', name: 'Small' },
		{ value: 'base', label: 'A', size: '16px', name: 'Base' },
		{ value: 'lg', label: 'A', size: '18px', name: 'Large' },
		{ value: 'xl', label: 'A', size: '20px', name: 'Extra' }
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
			value: 'liquid-glass',
			label: 'Liquid Glass',
			desc: 'Refracting glass + specular rim glow',
			badge: 'New',
			icon: 'sparkles'
		},
		{
			value: 'frosted',
			label: 'Frosted',
			desc: 'Soft matte translucent blur',
			icon: 'layers'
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

	function setTheme(v: 'light' | 'dark') {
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
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
				{#each themeOptions as opt (opt.value)}
					<button
						type="button"
						class="flex items-center gap-3 rounded-xl border p-3.5 text-left transition {mode.current ===
						opt.value
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => setTheme(opt.value)}
					>
						<div
							class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg {opt.value ===
							'dark'
								? 'bg-[#0a0e0a]'
								: 'bg-[#f3f6f1]'}"
						>
							<Icon
								name={opt.icon}
								size={16}
								class={opt.value === 'dark' ? 'text-[#c4f042]' : 'text-[#4d7c0f]'}
							/>
						</div>
						<div class="min-w-0 flex-1">
							<div class="text-sm font-semibold">{opt.label}</div>
							<div class="text-muted text-[11px]">{opt.desc}</div>
						</div>
						{#if mode.current === opt.value}
							<Icon name="check" size={16} class="text-accent shrink-0" />
						{/if}
					</button>
				{/each}
			</div>
		</GlassCard>

		<!-- Surface / Theme Style (Classic | Liquid Glass | Frosted | High Contrast) -->
		<GlassCard class="p-5">
			<div class="mb-3 flex items-center justify-between gap-2">
				<div class="text-muted text-xs font-semibold tracking-wider uppercase">Theme Style</div>
				<span class="text-muted-2 text-xs font-medium capitalize">
					{(settings.state.appearance.surfaceStyle ?? 'classic').replace('-', ' ')}
				</span>
			</div>
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{#each surfaceOptions as opt (opt.value)}
					{@const active = (settings.state.appearance.surfaceStyle ?? 'classic') === opt.value}
					<button
						type="button"
						onclick={() => settings.setSurfaceStyle(opt.value)}
						class="flex flex-col gap-2 rounded-xl border p-3.5 text-left transition {active
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
					>
						<div class="flex items-center justify-between gap-2">
							<div class="icon-box flex h-8 w-8 items-center justify-center rounded-lg">
								<Icon name={opt.icon} size={15} class="text-accent" />
							</div>
							<div class="flex items-center gap-1.5">
								{#if opt.badge}
									<span
										class="bg-accent text-[var(--accent-contrast)] rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase"
									>
										{opt.badge}
									</span>
								{/if}
								{#if active}
									<Icon name="check" size={15} class="text-accent" />
								{/if}
							</div>
						</div>
						<div>
							<div class="text-sm font-semibold">{opt.label}</div>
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
			<div class="grid grid-cols-6 gap-2.5 sm:grid-cols-12">
				{#each ACCENTS as a (a.key)}
					<button
						type="button"
						class="relative aspect-square rounded-xl border-2 transition {settings.state.appearance
							.accentKey === a.key
							? 'scale-105 border-[var(--fg)] shadow-sm'
							: 'border-transparent hover:scale-105'}"
						style={`background: ${a.swatch}`}
						title={a.label}
						aria-label={`Select ${a.label} accent`}
						onclick={() => settings.setAccent(a.key)}
					>
						{#if settings.state.appearance.accentKey === a.key}
							<Icon name="check" size={14} class="absolute inset-0 m-auto text-[var(--bg)]" />
						{/if}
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
						class="rounded-xl border p-3.5 text-center transition {settings.state.appearance
							.fontScale === opt.value
							? 'border-accent bg-accent-dim'
							: 'border-app bg-surface hover:bg-surface-2'}"
						onclick={() => settings.setFontScale(opt.value)}
					>
						<div class="mb-0.5 font-bold" style={`font-size: ${opt.size}`}>{opt.label}</div>
						<div class="text-xs font-medium">{opt.name}</div>
						<div class="text-muted text-[10px] uppercase">{opt.value}</div>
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

			<GlassCard class="p-5">
				<div class="text-muted mb-3 text-xs font-semibold tracking-wider uppercase">
					{t('theme.radius')}
				</div>
				<div class="grid grid-cols-3 gap-2.5">
					{#each radiusOptions as opt (opt.value)}
						<button
							type="button"
							class="rounded-xl border p-3.5 text-center transition {settings.state.appearance
								.radius === opt.value
								? 'border-accent bg-accent-dim'
								: 'border-app bg-surface hover:bg-surface-2'}"
							onclick={() => settings.setRadius(opt.value)}
						>
							<div class="bg-surface-2 mb-2 h-8 border border-[var(--border)] {opt.preview}"></div>
							<span class="text-xs font-medium">{opt.label}</span>
						</button>
					{/each}
				</div>
			</GlassCard>
		</div>
	</div>
</SettingsSection>
