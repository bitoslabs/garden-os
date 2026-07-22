<script lang="ts">
	import { ACCENTS } from '$lib/utils/accents';
	import { settings } from '$lib/stores/settings.svelte';
	import { userPrefersMode, setMode } from 'mode-watcher';
	import Icon from '$lib/components/Icon.svelte';
	import { cn } from '$lib/utils';
	import { clickOutside } from '$lib/actions/clickOutside';

	let open = $state(false);

	const themePref = $derived(userPrefersMode.current);

	const themeOpts = [
		{ value: 'light', label: 'Light', icon: 'sun' },
		{ value: 'dark', label: 'Dark', icon: 'moon' },
		{ value: 'system', label: 'Auto', icon: 'monitor' }
	] as const;

	const fontOpts = [
		{ value: 'sm', label: 'A−' },
		{ value: 'base', label: 'A' },
		{ value: 'lg', label: 'A+' },
		{ value: 'xl', label: 'A++' }
	] as const;

	const radiusOpts = [
		{ value: 'sharp', label: 'Sharp' },
		{ value: 'normal', label: 'Normal' },
		{ value: 'soft', label: 'Soft' }
	] as const;

	const densityOpts = [
		{ value: 'comfortable', label: 'Comfortable' },
		{ value: 'compact', label: 'Compact' }
	] as const;

	function setTheme(v: string) {
		setMode(v as 'light' | 'dark' | 'system');
	}
</script>

<div class="relative shrink-0" use:clickOutside={() => (open = false)}>
	<button
		class="btn-ghost flex h-10 w-10 items-center justify-center rounded-lg"
		aria-label="Quick settings"
		onclick={() => (open = !open)}
	>
		<Icon name="sliders-horizontal" size={16} />
	</button>

	{#if open}
		<div class="popover-panel fade-up motion-fast absolute top-12 right-0 z-50 w-72 rounded-2xl p-4">
			<!-- Theme -->
			<div class="mb-4">
				<div class="text-muted-2 mb-2 text-[10px] font-semibold tracking-[0.15em] uppercase">
					Theme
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
							<span class="text-[11px] font-medium">{o.label}</span>
						</button>
					{/each}
				</div>
			</div>

			<!-- Accent -->
			<div class="mb-4">
				<div class="mb-2 flex items-center justify-between">
					<span class="text-muted-2 text-[10px] font-semibold tracking-[0.15em] uppercase"
						>Accent</span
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
						<span class="text-sm">Font size</span>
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
						<span class="text-sm">Radius</span>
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
								onclick={() => settings.setRadius(o.value)}>{o.label}</button
							>
						{/each}
					</div>
				</div>
				<div class="py-2">
					<div class="mb-2 flex items-center gap-2.5">
						<Icon name="align-vertical-justify-center" size={14} class="text-muted" />
						<span class="text-sm">Density</span>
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
								onclick={() => settings.setDensity(o.value)}>{o.label}</button
							>
						{/each}
					</div>
				</div>
				<div class="flex items-center justify-between py-2">
					<div class="flex items-center gap-2.5">
						<Icon name="wifi-off" size={14} class="text-muted" />
						<span class="text-sm">Offline mode</span>
					</div>
					<button
						role="switch"
						aria-label="Offline mode"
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
				href="/settings/appearance"
				class="border-app text-accent mt-3 flex items-center justify-center gap-2 border-t pt-3 text-sm font-semibold hover:underline"
				onclick={() => (open = false)}
			>
				<Icon name="settings-2" size={12} />
				Settings
			</a>
		</div>
	{/if}
</div>
