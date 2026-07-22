<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import { t } from '$lib/utils/i18n.svelte';
</script>

<svelte:head><title>Knowledge Base · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.community')}
		title={t('knowledge.title')}
		subtitle={t('knowledge.subtitle')}
	/>
	<GlassCard delay={0.1}>
		<EmptyState
			icon="book-open"
			title={t('knowledge.emptyTitle')}
			description={t('knowledge.emptyDesc')}
		></EmptyState>
	</GlassCard>
</div>
