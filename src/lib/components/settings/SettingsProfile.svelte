<script lang="ts">
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { nav } from '$lib/stores/nav.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const farm = $derived(garden.state.farm);
	function patch(p: Partial<typeof farm>) {
		garden.state.farm = { ...farm, ...p };
	}
	function save() {
		ui.success('✓');
	}
</script>

<SettingsSection icon="tractor" title={t('sec.profileTitle')} description={t('sec.profileDesc')}>
	<GlassCard class="space-y-5 p-4 sm:p-6">
		<div class="flex items-center gap-4">
			{#if settings.state.identity.picture}
				<img
					src={settings.state.identity.picture}
					alt={farm.name}
					class="avatar-grad h-16 w-16 rounded-full object-cover ring-2 ring-[var(--accent)]"
				/>
			{:else}
				<div
					class="avatar-grad flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold text-[var(--bg)] ring-2 ring-[var(--accent)]"
				>
					{farm.name?.[0]?.toUpperCase() ?? '?'}
				</div>
			{/if}
			<div>
				<div class="text-lg font-semibold">{farm.name}</div>
				<div class="text-muted text-xs">{farm.location}</div>
			</div>
		</div>

		<label class="block">
			<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.farmName')}</span>
			<input
				class="input-glass w-full rounded-lg px-3 py-2"
				value={farm.name}
				oninput={(e) => patch({ name: e.currentTarget.value })}
			/>
		</label>
		<label class="block">
			<span class="text-muted-2 mb-1 block text-[11px]">{t('common.owner')}</span>
			<input
				class="input-glass w-full rounded-lg px-3 py-2"
				value={farm.owner}
				oninput={(e) => patch({ owner: e.currentTarget.value })}
			/>
		</label>
		<label class="block">
			<span class="text-muted-2 mb-1 block text-[11px]">{t('common.location')}</span>
			<input
				class="input-glass w-full rounded-lg px-3 py-2"
				value={farm.location}
				oninput={(e) => patch({ location: e.currentTarget.value })}
			/>
		</label>
		<div class="grid grid-cols-2 gap-4">
			<label class="block">
				<span class="text-muted-2 mb-1 block text-[11px]">{t('land.area')}</span>
				<input
					type="number"
					class="input-glass w-full rounded-lg px-3 py-2"
					value={farm.totalArea}
					oninput={(e) => patch({ totalArea: Number(e.currentTarget.value) })}
				/>
			</label>
			<label class="block">
				<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.areaUnit')}</span>
				<select
					class="input-glass w-full rounded-lg px-3 py-2"
					value={farm.areaUnit}
					onchange={(e) => patch({ areaUnit: e.currentTarget.value as any })}
				>
					<option value="m²">m²</option>
					<option value="ha">ha</option>
				</select>
			</label>
		</div>

		<div class="border-app flex items-center justify-between gap-4 border-t py-3">
			<div>
				<div class="text-sm font-medium">{t('sec.opMode')}</div>
				<div class="text-muted mt-0.5 text-xs">{t('sec.opModeDesc')}</div>
			</div>
			<button
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium capitalize"
				onclick={() => nav.toggleMode()}
			>
				<Icon name="arrow-left-right" size={12} />{nav.mode}
			</button>
		</div>

		<div class="flex justify-end pt-2">
			<button
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold sm:w-auto"
				onclick={save}
			>
				<Icon name="save" size={12} />{t('sec.saveProfile')}
			</button>
		</div>
	</GlassCard>
</SettingsSection>
