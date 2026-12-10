<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import AiArtifactCard from './AiArtifactCard.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import type { AiArtifact } from '$lib/utils/ai-artifacts';

	let { artifacts, class: className = '' }: { artifacts: AiArtifact[]; class?: string } = $props();
</script>

<div class="bento-card flex min-h-0 flex-col overflow-hidden {className}">
	<div class="border-app flex items-center justify-between gap-2 border-b px-4 py-3">
		<div class="flex items-center gap-2">
			<div class="icon-box flex h-7 w-7 items-center justify-center rounded-lg">
				<Icon name="sparkles" size={14} class="text-accent" />
			</div>
			<div>
				<h2 class="text-sm font-semibold text-[var(--fg)]">{t('ai.artifacts')}</h2>
				<div class="text-muted text-[10px]">
					{t('ai.artifactsCount', { count: artifacts.length })}
				</div>
			</div>
		</div>
	</div>

	<div class="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
		{#if artifacts.length === 0}
			<div class="flex flex-col items-center justify-center px-4 py-12 text-center">
				<div class="icon-box mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
					<Icon name="layers" size={18} class="text-accent" />
				</div>
				<h3 class="text-sm font-semibold text-[var(--fg)]">{t('ai.artifactsEmptyTitle')}</h3>
				<p class="text-muted mt-1 max-w-[220px] text-[11px] leading-relaxed">
					{t('ai.artifactsEmptyDesc')}
				</p>
			</div>
		{:else}
			{#each artifacts as artifact (artifact.id)}
				<AiArtifactCard {artifact} />
			{/each}
		{/if}
	</div>
</div>
