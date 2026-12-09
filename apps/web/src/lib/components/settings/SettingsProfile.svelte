<script lang="ts">
	import { browser } from '$app/environment';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { nav } from '$lib/stores/nav.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const farm = $derived(garden.state.farm);
	let locating = $state(false);
	let savedFlash = $state(false);

	const displayName = $derived(farm.name?.trim() || 'Untitled Garden');
	const initial = $derived(farm.name?.trim()?.[0]?.toUpperCase() || '');

	const areaM2 = $derived(
		farm.areaUnit === 'ha' ? (Number(farm.totalArea) || 0) * 10_000 : Number(farm.totalArea) || 0
	);
	const areaConversion = $derived.by(() => {
		if (areaM2 <= 0) return null;
		const ha = (areaM2 / 10_000).toFixed(2);
		const rai = (areaM2 / 1_600).toFixed(2);
		return farm.areaUnit === 'ha'
			? `${Math.round(areaM2).toLocaleString()} m² · ${rai} rai`
			: `${ha} ha · ${rai} rai`;
	});

	const hasGps = $derived(
		typeof farm.lat === 'number' &&
			Number.isFinite(farm.lat) &&
			typeof farm.lng === 'number' &&
			Number.isFinite(farm.lng)
	);

	function patch(p: Partial<typeof farm>) {
		garden.state.farm = { ...farm, ...p };
		savedFlash = false;
	}

	function setMode(mode: 'garden' | 'farm') {
		if (nav.mode !== mode) {
			nav.toggleMode();
		}
		patch({ mode });
	}

	function detectGps() {
		if (!browser || !navigator.geolocation) {
			ui.toast({ title: 'Geolocation is not supported in this browser' });
			return;
		}
		locating = true;
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				locating = false;
				patch({
					lat: Number(pos.coords.latitude.toFixed(5)),
					lng: Number(pos.coords.longitude.toFixed(5))
				});
				ui.success('GPS coordinates updated for local weather');
			},
			() => {
				locating = false;
				ui.toast({ title: 'Could not read GPS location — check browser permission' });
			},
			{ enableHighAccuracy: false, timeout: 8000 }
		);
	}

	function save() {
		garden.state.farm = { ...farm };
		savedFlash = true;
		ui.success(t('sec.saveProfile'));
		setTimeout(() => (savedFlash = false), 2200);
	}
</script>

<SettingsSection icon="tractor" title={t('sec.profileTitle')} description={t('sec.profileDesc')}>
	<GlassCard class="space-y-6 p-5 sm:p-6">
		<!-- Identity Header (matches Nostr Identity visual rhythm) -->
		<div class="border-app flex flex-wrap items-center justify-between gap-4 border-b pb-5">
			<div class="flex min-w-0 items-center gap-3.5">
				{#if settings.state.identity.picture}
					<img
						src={settings.state.identity.picture}
						alt={displayName}
						class="avatar-grad h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[var(--accent)]"
					/>
				{:else}
					<div
						class="avatar-grad flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold text-[var(--bg)] ring-2 ring-[var(--accent)]"
					>
						{#if initial}
							{initial}
						{:else}
							<Icon name="sprout" size={22} />
						{/if}
					</div>
				{/if}

				<div class="min-w-0">
					<div class="flex flex-wrap items-center gap-2">
						<h3
							class="truncate text-base font-semibold {farm.name?.trim()
								? 'text-[var(--fg)]'
								: 'text-muted'}"
						>
							{displayName}
						</h3>
						<span
							class="bg-accent-dim text-accent rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize"
						>
							{nav.mode} mode
						</span>
					</div>
					<div class="text-muted mt-0.5 flex flex-wrap items-center gap-2 text-xs">
						<span>{farm.location?.trim() || 'No location set'}</span>
						{#if farm.establishedYear}
							<span>· Est. {farm.establishedYear}</span>
						{/if}
						{#if areaM2 > 0}
							<span>· {farm.totalArea} {farm.areaUnit}</span>
						{/if}
					</div>
				</div>
			</div>

			<div class="flex items-center gap-2">
				{#if hasGps}
					<span
						class="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-500"
					>
						<Icon name="map-pin" size={12} />
						GPS linked
					</span>
				{/if}
				<span
					class="border-app bg-surface-2 text-muted rounded-full border px-2.5 py-1 font-mono text-[11px]"
				>
					kind 32000
				</span>
			</div>
		</div>

		<!-- Property Details -->
		<div class="space-y-4">
			<div class="text-muted text-[11px] font-semibold tracking-wider uppercase">
				Property Details
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">{t('sec.farmName')}</span>
					<input
						type="text"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
						placeholder="e.g. Green Valley Organic Farm"
						value={farm.name}
						oninput={(e) => patch({ name: e.currentTarget.value })}
					/>
				</label>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">{t('common.owner')}</span>
					<input
						type="text"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
						placeholder={settings.state.identity.name || 'Farmer or manager name'}
						value={farm.owner}
						oninput={(e) => patch({ owner: e.currentTarget.value })}
					/>
				</label>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">{t('common.location')}</span>
					<input
						type="text"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
						placeholder="e.g. Vientiane, Laos"
						value={farm.location}
						oninput={(e) => patch({ location: e.currentTarget.value })}
					/>
				</label>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">
						Established Year <span class="text-muted font-normal">(optional)</span>
					</span>
					<input
						type="number"
						min="1900"
						max="2100"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
						placeholder="e.g. 2024"
						value={farm.establishedYear ?? ''}
						oninput={(e) => {
							const v = Number(e.currentTarget.value);
							patch({ establishedYear: Number.isFinite(v) && v > 0 ? v : undefined });
						}}
					/>
				</label>
			</div>
		</div>

		<!-- Land Area & GPS Coordinates -->
		<div class="border-app space-y-4 border-t pt-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<span class="text-muted text-[11px] font-semibold tracking-wider uppercase">
					Land Area &amp; Weather GPS
				</span>
				<button
					type="button"
					disabled={locating}
					onclick={detectGps}
					class="border-app bg-surface hover:border-accent inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition disabled:opacity-50"
				>
					<Icon
						name={locating ? 'loader-2' : 'crosshair'}
						size={13}
						class={locating ? 'animate-spin text-accent' : 'text-accent'}
					/>
					{locating ? 'Locating…' : 'Use Current GPS'}
				</button>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">{t('land.area')}</span>
					<input
						type="number"
						min="0"
						step="any"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
						placeholder="0"
						value={farm.totalArea}
						oninput={(e) => patch({ totalArea: Math.max(0, Number(e.currentTarget.value) || 0) })}
					/>
				</label>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">{t('sec.areaUnit')}</span>
					<select
						class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
						value={farm.areaUnit}
						onchange={(e) => patch({ areaUnit: e.currentTarget.value as 'm²' | 'ha' })}
					>
						<option value="m²">m² (Square meter)</option>
						<option value="ha">ha (Hectare)</option>
					</select>
				</label>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">Latitude</span>
					<input
						type="number"
						step="0.00001"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
						placeholder="17.9757"
						value={farm.lat ?? ''}
						oninput={(e) => {
							const raw = e.currentTarget.value.trim();
							patch({ lat: raw === '' ? undefined : Number(raw) });
						}}
					/>
				</label>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">Longitude</span>
					<input
						type="number"
						step="0.00001"
						class="input-glass w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
						placeholder="102.6331"
						value={farm.lng ?? ''}
						oninput={(e) => {
							const raw = e.currentTarget.value.trim();
							patch({ lng: raw === '' ? undefined : Number(raw) });
						}}
					/>
				</label>
			</div>

			{#if areaConversion}
				<div class="text-muted flex items-center gap-1.5 text-xs">
					<Icon name="ruler" size={13} class="text-accent" />
					<span>Equivalent: {areaConversion}</span>
				</div>
			{/if}
		</div>

		<!-- Operating Mode (Clean 2-Card Selector) -->
		<div class="border-app space-y-3 border-t pt-5">
			<div>
				<div class="text-muted text-[11px] font-semibold tracking-wider uppercase">
					{t('sec.opMode')}
				</div>
				<p class="text-muted mt-0.5 text-xs">{t('sec.opModeDesc')}</p>
			</div>

			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<button
					type="button"
					onclick={() => setMode('garden')}
					class="flex items-start gap-3 rounded-xl border p-3.5 text-left transition {nav.mode ===
					'garden'
						? 'border-accent bg-accent-dim'
						: 'border-app bg-surface hover:bg-surface-2'}"
				>
					<div class="icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
						<Icon name="sprout" size={16} class="text-accent" />
					</div>
					<div class="min-w-0 flex-1">
						<div class="flex items-center justify-between gap-2">
							<span class="text-sm font-semibold">Garden Mode</span>
							{#if nav.mode === 'garden'}
								<Icon name="check" size={15} class="text-accent shrink-0" />
							{/if}
						</div>
						<p class="text-muted mt-0.5 text-[11px] leading-snug">
							Focused home &amp; backyard view — beds, crops, plantings, watering &amp; pests.
						</p>
					</div>
				</button>

				<button
					type="button"
					onclick={() => setMode('farm')}
					class="flex items-start gap-3 rounded-xl border p-3.5 text-left transition {nav.mode ===
					'farm'
						? 'border-accent bg-accent-dim'
						: 'border-app bg-surface hover:bg-surface-2'}"
				>
					<div class="icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
						<Icon name="tractor" size={16} class="text-accent" />
					</div>
					<div class="min-w-0 flex-1">
						<div class="flex items-center justify-between gap-2">
							<span class="text-sm font-semibold">Farm Mode</span>
							{#if nav.mode === 'farm'}
								<Icon name="check" size={15} class="text-accent shrink-0" />
							{/if}
						</div>
						<p class="text-muted mt-0.5 text-[11px] leading-snug">
							Full smallholder &amp; commercial operations — orchards, livestock, POS, finance &amp;
							reports.
						</p>
					</div>
				</button>
			</div>
		</div>

		<!-- Save Footer -->
		<div class="border-app flex flex-wrap items-center justify-between gap-3 border-t pt-4">
			<span class="text-muted text-xs">
				Changes are saved locally and used across Weather, Simulator &amp; QR Passports.
			</span>
			<button
				type="button"
				class="btn-accent inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition sm:w-auto"
				onclick={save}
			>
				<Icon name={savedFlash ? 'check' : 'save'} size={14} />
				{savedFlash ? 'Saved' : t('sec.saveProfile')}
			</button>
		</div>
	</GlassCard>
</SettingsSection>
