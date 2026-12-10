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
		onRename,
		onTogglePin,
		class: className = ''
	}: {
		sessions: AiSessionSummary[];
		activeSessionId: string | null;
		onSelect: (id: string) => void;
		onNew: () => void;
		onDelete: (id: string) => void;
		onRename: (id: string, title: string) => void;
		onTogglePin: (id: string) => void;
		class?: string;
	} = $props();

	let query = $state('');
	let editingId = $state<string | null>(null);
	let draftTitle = $state('');

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return q ? sessions.filter((s) => s.title.toLowerCase().includes(q)) : sessions;
	});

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

	function selectOnFocus(node: HTMLInputElement) {
		requestAnimationFrame(() => {
			node.focus();
			node.select();
		});
		return {};
	}

	function startRename(session: AiSessionSummary) {
		editingId = session.id;
		draftTitle = session.title;
	}

	function commitRename() {
		if (!editingId) return;
		onRename(editingId, draftTitle);
		editingId = null;
	}

	function cancelRename() {
		editingId = null;
	}

	function handleRenameKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			commitRename();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelRename();
		}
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

	<div class="border-app border-b px-2.5 py-2">
		<div class="relative">
			<Icon
				name="search"
				size={12}
				class="text-muted pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
			/>
			<input
				type="text"
				bind:value={query}
				placeholder={t('ai.searchSessions')}
				class="input-glass w-full rounded-lg py-1.5 pr-7 pl-7 text-[11px]"
			/>
			{#if query}
				<button
					type="button"
					onclick={() => (query = '')}
					aria-label={t('common.close')}
					class="text-muted hover:text-fg absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5"
				>
					<Icon name="x" size={11} />
				</button>
			{/if}
		</div>
	</div>

	<div class="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
		{#if sessions.length === 0}
			<div class="flex flex-col items-center justify-center px-3 py-10 text-center">
				<div class="icon-box mb-2 flex h-10 w-10 items-center justify-center rounded-xl">
					<Icon name="message-square-dashed" size={16} class="text-accent" />
				</div>
				<p class="text-muted text-[11px] leading-relaxed">{t('ai.noSessions')}</p>
			</div>
		{:else if filtered.length === 0}
			<div class="flex flex-col items-center justify-center px-3 py-10 text-center">
				<Icon name="search-x" size={18} class="text-muted mb-2" />
				<p class="text-muted text-[11px] leading-relaxed">{t('ai.noSearchResults')}</p>
			</div>
		{:else}
			{#each filtered as session (session.id)}
				{@const active = session.id === activeSessionId}
				<div class="group relative">
					{#if editingId === session.id}
						<div class="rounded-xl bg-[var(--surface-2)] px-2 py-1.5">
							<input
								type="text"
								bind:value={draftTitle}
								onkeydown={handleRenameKeydown}
								onblur={commitRename}
								use:selectOnFocus
								class="input-glass w-full rounded-md px-1.5 py-1 text-[12px]"
							/>
						</div>
					{:else}
						<button
							type="button"
							onclick={() => onSelect(session.id)}
							class="w-full rounded-xl px-2.5 py-2 pr-14 text-left transition {active
								? 'bg-[var(--accent-dim)] ring-1 ring-[var(--accent)]/30'
								: 'hover:bg-[var(--surface-2)]'}"
						>
							<div class="flex items-center gap-1.5">
								{#if session.pinned}
									<Icon name="pin" size={10} class="text-accent shrink-0" />
								{/if}
								<span
									class="truncate text-[12px] font-medium {active
										? 'text-[var(--fg)]'
										: 'text-[var(--fg)]/90'}"
								>
									{session.title}
								</span>
							</div>
							<div class="text-muted mt-0.5 flex items-center gap-1.5 text-[10px]">
								<span>{timeLabel(session.updatedAt)}</span>
								<span>·</span>
								<span>{t('ai.messagesCount', { count: session.messageCount })}</span>
							</div>
						</button>
						<div
							class="absolute top-1.5 right-1.5 flex items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
						>
							<button
								type="button"
								onclick={() => onTogglePin(session.id)}
								title={session.pinned ? t('ai.unpinSession') : t('ai.pinSession')}
								aria-label={session.pinned ? t('ai.unpinSession') : t('ai.pinSession')}
								class="flex h-5 w-5 items-center justify-center rounded-md transition hover:bg-[var(--surface-2)] {session.pinned
									? 'text-accent'
									: 'text-muted hover:text-fg'}"
							>
								<Icon name={session.pinned ? 'pin-off' : 'pin'} size={11} />
							</button>
							<button
								type="button"
								onclick={() => startRename(session)}
								title={t('ai.renameSession')}
								aria-label={t('ai.renameSession')}
								class="text-muted hover:text-fg flex h-5 w-5 items-center justify-center rounded-md transition hover:bg-[var(--surface-2)]"
							>
								<Icon name="pencil" size={11} />
							</button>
							<button
								type="button"
								onclick={() => onDelete(session.id)}
								title={t('ai.deleteSession')}
								aria-label={t('ai.deleteSession')}
								class="text-muted flex h-5 w-5 items-center justify-center rounded-md transition hover:bg-[var(--surface-2)] hover:text-red-400"
							>
								<Icon name="trash-2" size={11} />
							</button>
						</div>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>
