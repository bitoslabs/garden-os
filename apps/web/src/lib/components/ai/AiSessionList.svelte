<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { localeTag } from '$lib/i18n';
	import { t } from '$lib/utils/i18n.svelte';
	import type { AiSessionSummary } from '$lib/stores/ai-assistant.svelte';

	let {
		sessions,
		activeSessionId,
		onSelect,
		onNew,
		onDelete,
		class: className = ''
	}: {
		sessions: AiSessionSummary[];
		activeSessionId: string | null;
		onSelect: (id: string) => void;
		onNew: () => void;
		onDelete: (id: string) => void;
		class?: string;
	} = $props();

	function timeLabel(iso: string): string {
		const time = new Date(iso).getTime();
		if (!Number.isFinite(time)) return '';
		const diff = Date.now() - time;
		const minutes = Math.floor(diff / 60_000);
		if (minutes < 1) return 'now';
		if (minutes < 60) return `${minutes}m`;
		const hours = Math.floor(minutes / 60);
		if (hours < 24) return `${hours}h`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d`;
		return new Date(iso).toLocaleDateString(localeTag(settings.value.locale.lang), {
			month: 'short',
			day: 'numeric'
		});
	}
</script>

<div class="bento-card flex min-h-0 flex-col overflow-hidden {className}">
	<div class="border-app flex items-center justify-between gap-2 border-b px-3 py-2.5">
		<div class="flex items-center gap-2">
			<Icon name="messages-square" size={14} class="text-accent" />
			<span class="text-xs font-semibold text-[var(--fg)]">{t('ai.sessions')}</span>
		</div>
		<button
			type="button"
			onclick={onNew}
			title={t('ai.newChat')}
			aria-label={t('ai.newChat')}
			class="text-muted hover:text-fg flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-[var(--surface-2)]"
		>
			<Icon name="plus" size={14} />
		</button>
	</div>

	<div class="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
		{#if sessions.length === 0}
			<div class="flex flex-col items-center justify-center px-3 py-10 text-center">
				<div class="icon-box mb-2 flex h-10 w-10 items-center justify-center rounded-xl">
					<Icon name="message-square-dashed" size={16} class="text-accent" />
				</div>
				<p class="text-muted text-[11px] leading-relaxed">{t('ai.noSessions')}</p>
			</div>
		{:else}
			{#each sessions as session (session.id)}
				{@const active = session.id === activeSessionId}
				<div class="group relative">
					<button
						type="button"
						onclick={() => onSelect(session.id)}
						class="w-full rounded-xl px-2.5 py-2 pr-8 text-left transition {active
							? 'bg-[var(--accent-dim)] ring-1 ring-[var(--accent)]/30'
							: 'hover:bg-[var(--surface-2)]'}"
					>
						<div
							class="truncate text-[12px] font-medium {active
								? 'text-[var(--fg)]'
								: 'text-[var(--fg)]/90'}"
						>
							{session.title}
						</div>
						<div class="text-muted mt-0.5 flex items-center gap-1.5 text-[10px]">
							<span>{timeLabel(session.updatedAt)}</span>
							<span>·</span>
							<span>{t('ai.messagesCount', { count: session.messageCount })}</span>
						</div>
					</button>
					<button
						type="button"
						onclick={() => onDelete(session.id)}
						title={t('ai.deleteSession')}
						aria-label={t('ai.deleteSession')}
						class="text-muted absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-md opacity-100 transition group-hover:opacity-100 hover:bg-[var(--surface-2)] hover:text-red-400 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
					>
						<Icon name="trash-2" size={12} />
					</button>
				</div>
			{/each}
		{/if}
	</div>
</div>
