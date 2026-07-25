<script lang="ts">
	import { settings } from '$lib/stores/settings.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';

	const channels = $derived([
		{
			key: 'tasks',
			title: t('sec.taskReminders'),
			desc: t('sec.taskRemindersDesc', { n: garden.pendingTasks.length }),
			icon: 'list-checks'
		},
		{
			key: 'lowStock',
			title: t('sec.lowStockAlerts'),
			desc: t('sec.lowStockAlertsDesc', { n: garden.lowStockItems.length }),
			icon: 'boxes'
		},
		{ key: 'pests', title: t('sec.pestAlerts'), desc: t('sec.pestAlertsDesc'), icon: 'bug' },
		{ key: 'sync', title: t('sec.syncStatus'), desc: t('sec.syncStatusDesc'), icon: 'refresh-cw' }
	] as const);
</script>

<SettingsSection icon="bell" title={t('sec.notifTitle')} description={t('sec.notifDesc')}>
	<GlassCard class="p-6">
		{#each channels as ch (ch.key)}
			<div class="border-app flex items-center gap-4 border-b py-4 last:border-0">
				<div
					class="bg-surface-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
				>
					<Icon name={ch.icon} size={16} class="text-accent" />
				</div>
				<div class="flex-1">
					<div class="text-sm font-medium">{ch.title}</div>
					<div class="text-muted mt-0.5 text-xs">{ch.desc}</div>
				</div>
				<Toggle
					checked={(settings.state.notifications as any)[ch.key]}
					onToggle={(v) => settings.setNotifications({ [ch.key]: v } as any)}
				/>
			</div>
		{/each}
	</GlassCard>
</SettingsSection>
