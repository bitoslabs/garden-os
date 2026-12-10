<script lang="ts">
	import { browser } from '$app/environment';
	import { settings } from '$lib/stores/settings.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { loadSampleFarm } from '$lib/utils/sample-farm';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import SettingsSection from './SettingsSection.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';

	let confirmReset = $state(false);

	function exportData() {
		if (!browser) return;
		const safeSettings = JSON.parse(JSON.stringify(settings.state));
		// Never include device-local transcriber secrets in a portable backup.
		if (safeSettings.weather) {
			safeSettings.weather.apiKey = '';
			safeSettings.weather.iotToken = '';
		}
		const payload = {
			exportedAt: new Date().toISOString(),
			settings: safeSettings,
			garden: garden.state
		};
		const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gardenos-backup-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
		ui.success('✓');
	}

	let fileInput = $state<HTMLInputElement | null>(null);
	async function onImport(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		try {
			const data = JSON.parse(await file.text());
			if (data.garden) garden.setState(data.garden);
			ui.success('✓');
		} catch {
			ui.toast({ title: '', icon: 'alert-circle', variant: 'error' });
		}
		if (fileInput) fileInput.value = '';
	}

	function doReset() {
		settings.resetAll();
		confirmReset = false;
		ui.toast({ title: '', icon: 'rotate-cw', variant: 'warning' as any });
	}
</script>

<SettingsSection icon="database" title={t('sec.dataTitle')} description={t('sec.dataDesc')}>
	<GlassCard class="space-y-1 p-4 sm:p-6">
		<div class="border-app flex items-center justify-between gap-4 border-b py-4">
			<div class="flex items-center gap-3">
				<div class="bg-surface-2 flex h-10 w-10 items-center justify-center rounded-xl">
					<Icon name="wifi-off" size={16} class="text-accent" />
				</div>
				<div>
					<div class="text-sm font-medium">{t('sec.offlineMode')}</div>
					<div class="text-muted mt-0.5 text-xs">{t('sec.offlineModeDesc')}</div>
				</div>
			</div>
			<Toggle
				checked={settings.state.sync.offlineMode}
				onToggle={() => settings.toggleOfflineMode()}
			/>
		</div>

		<div class="border-app flex items-center justify-between gap-4 border-b py-4">
			<div class="flex items-center gap-3">
				<div class="bg-surface-2 flex h-10 w-10 items-center justify-center rounded-xl">
					<Icon name="download" size={16} class="text-accent" />
				</div>
				<div>
					<div class="text-sm font-medium">{t('sec.exportBackup')}</div>
					<div class="text-muted mt-0.5 text-xs">{t('sec.exportDesc')}</div>
				</div>
			</div>
			<button
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
				onclick={exportData}
			>
				<Icon name="download" size={12} />{t('common.save')}
			</button>
		</div>

		<div class="border-app flex items-center justify-between gap-4 border-b py-4">
			<div class="flex items-center gap-3">
				<div class="bg-surface-2 flex h-10 w-10 items-center justify-center rounded-xl">
					<Icon name="upload" size={16} class="text-accent" />
				</div>
				<div>
					<div class="text-sm font-medium">{t('sec.importBackup')}</div>
					<div class="text-muted mt-0.5 text-xs">{t('sec.importDesc')}</div>
				</div>
			</div>
			<button
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
				onclick={() => fileInput?.click()}
			>
				<Icon name="upload" size={12} />{t('common.add')}
			</button>
			<input
				bind:this={fileInput}
				type="file"
				accept="application/json"
				class="hidden"
				onchange={onImport}
			/>
		</div>

		<div class="border-app flex items-center justify-between gap-4 border-b py-4">
			<div class="flex items-center gap-3">
				<div class="bg-surface-2 flex h-10 w-10 items-center justify-center rounded-xl">
					<Icon name="sparkles" size={16} class="text-accent" />
				</div>
				<div>
					<div class="text-sm font-medium">Load Sample Farm</div>
					<div class="text-muted mt-0.5 text-xs">
						Populate demo plots, crops, harvests, tasks &amp; cashflow to explore features
					</div>
				</div>
			</div>
			<button
				type="button"
				class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
				onclick={() => {
					const res = loadSampleFarm();
					ui.success(
						'Sample farm loaded',
						`Added ${res.plots} plots, ${res.plantings} plantings & ${res.harvests} harvests.`
					);
				}}
			>
				<Icon name="sparkles" size={12} />Load Demo
			</button>
		</div>

		<div class="flex items-center justify-between gap-4 py-4">
			<div class="flex items-center gap-3">
				<div
					class="flex h-10 w-10 items-center justify-center rounded-xl"
					style="background: rgba(248,113,113,0.12)"
				>
					<Icon name="trash-2" size={16} class="text-negative" />
				</div>
				<div>
					<div class="text-negative text-sm font-medium">{t('sec.resetSettings')}</div>
					<div class="text-muted mt-0.5 text-xs">{t('sec.resetDescShort')}</div>
				</div>
			</div>
			<button
				class="btn-ghost text-negative flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
				onclick={() => (confirmReset = true)}
			>
				<Icon name="rotate-ccw" size={12} />{t('common.edit')}
			</button>
		</div>
	</GlassCard>

	<Modal bind:open={confirmReset} title={t('sec.resetTitle')}>
		<p class="text-muted text-sm">{t('sec.resetDesc')}</p>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button
					class="btn-ghost rounded-lg px-4 py-2 text-sm"
					onclick={() => (confirmReset = false)}>{t('common.cancel')}</button
				>
				<button
					class="rounded-lg px-4 py-2 text-sm font-semibold text-white"
					style="background: var(--negative)"
					onclick={doReset}>{t('sec.resetAll')}</button
				>
			</div>
		{/snippet}
	</Modal>
</SettingsSection>
