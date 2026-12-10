<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AiSparkleMark from '$lib/components/ai/AiSparkleMark.svelte';
	import AiComposer from '$lib/components/ai/AiComposer.svelte';
	import AiMessageRenderer from '$lib/components/ai/AiMessageRenderer.svelte';
	import AiArtifactsPanel from '$lib/components/ai/AiArtifactsPanel.svelte';
	import AiSessionList from '$lib/components/ai/AiSessionList.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { aiAssistant, type AiAttachment } from '$lib/stores/ai-assistant.svelte';
	import { bdgoAi } from '$lib/stores/bdgo-ai-client.svelte';
	import { CUSTOM_PROVIDER_PRESETS } from '$lib/stores/ai-secrets.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { chatTime, fullTime } from '$lib/utils/format';
	import { extractAiArtifacts } from '$lib/utils/ai-artifacts';

	let messagesContainer = $state<HTMLDivElement | null>(null);
	let copiedMsgId = $state<string | null>(null);
	let artifactsSheetOpen = $state(false);
	let sessionsSheetOpen = $state(false);

	onMount(() => {
		aiAssistant.loadSessions();
	});

	const ai = $derived(settings.value.ai);
	const lang = $derived(settings.value.locale.lang);
	const artifacts = $derived(extractAiArtifacts(aiAssistant.messages));
	const activeScopeCount = $derived(Object.values(ai.privacy).filter(Boolean).length);
	const totalScopeCount = $derived(Object.keys(ai.privacy).length);

	const modeLabel = $derived(
		ai.mode === 'bdgo'
			? ai.bdgo.zeroRetention
				? t('ai.zeroRetention')
				: t('ai.standardMode')
			: `BYOK (${CUSTOM_PROVIDER_PRESETS[ai.custom.provider].label})`
	);

	const quickPrompts = $derived([
		{ label: t('ai.promptInitGarden'), icon: 'sprout' },
		{ label: t('ai.promptSummarize'), icon: 'bar-chart-3' },
		{ label: t('ai.promptOpenPos'), icon: 'store' },
		{ label: t('ai.promptWaterTask'), icon: 'droplets' }
	]);

	$effect(() => {
		const enabled = ai.enabled;
		const mode = ai.mode;
		const loggedIn = settings.isLoggedIn;
		if (enabled && mode === 'bdgo' && loggedIn) {
			untrack(() => void bdgoAi.autoConnect());
		}
	});

	$effect(() => {
		// The floating drawer is redundant on the dedicated page.
		if (aiAssistant.open) untrack(() => aiAssistant.toggleDrawer(false));
	});

	$effect(() => {
		const last = aiAssistant.messages[aiAssistant.messages.length - 1];
		const length = last?.content?.length ?? 0;
		const count = aiAssistant.messages.length;
		if (messagesContainer && (count > 0 || length > 0)) {
			const el = messagesContainer;
			requestAnimationFrame(() => {
				el.scrollTop = el.scrollHeight;
			});
		}
	});

	function scrollToBottom() {
		requestAnimationFrame(() => {
			if (messagesContainer) messagesContainer.scrollTop = messagesContainer.scrollHeight;
		});
	}

	async function handleSend(text: string, attachments: AiAttachment[] = []) {
		await aiAssistant.sendMessage(text, attachments);
		scrollToBottom();
	}

	function sendQuickPrompt(text: string) {
		if (aiAssistant.busy) return;
		void handleSend(text, []);
	}

	function selectSession(id: string) {
		aiAssistant.selectSession(id);
		sessionsSheetOpen = false;
		artifactsSheetOpen = false;
		scrollToBottom();
	}

	function newChat() {
		aiAssistant.newChat();
		sessionsSheetOpen = false;
		artifactsSheetOpen = false;
	}

	function deleteSession(id: string) {
		aiAssistant.deleteSession(id);
	}

	function renameSession(id: string, title: string) {
		aiAssistant.renameSession(id, title);
	}

	function togglePinSession(id: string) {
		aiAssistant.togglePinSession(id);
	}

	function exportChat() {
		if (aiAssistant.messages.length === 0) return;
		const session = aiAssistant.sessions.find((s) => s.id === aiAssistant.activeSessionId);
		const title = session?.title || 'GardenOS AI Conversation';
		const lines = [`# ${title}`, '', `_Exported ${new Date().toLocaleString()}_`, ''];
		for (const msg of aiAssistant.messages) {
			lines.push(msg.role === 'user' ? '## You' : '## GardenOS AI', '');
			if (msg.attachments?.length) {
				lines.push(`Attachments: ${msg.attachments.map((a) => a.name).join(', ')}`, '');
			}
			lines.push(msg.content || '', '');
			for (const proposal of msg.proposals ?? []) {
				lines.push(
					`### Proposal · ${proposal.title}`,
					`- Command: \`${proposal.command}\``,
					`- Status: ${proposal.status}`,
					''
				);
			}
		}
		const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `${
			title
				.replace(/[^\w-]+/g, '-')
				.replace(/^-+|-+$/g, '')
				.slice(0, 60) || 'ai-conversation'
		}.md`;
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	async function copyReply(id: string, text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copiedMsgId = id;
			setTimeout(() => {
				if (copiedMsgId === id) copiedMsgId = null;
			}, 1800);
		} catch {
			/* ignore clipboard permission failure */
		}
	}
</script>

<svelte:head><title>{t('ai.copilotTitle')} · GardenOS</title></svelte:head>

<div class="fade-up flex flex-col gap-4 lg:h-[calc(100dvh-6.5rem)] lg:min-h-[560px]">
	<header class="flex flex-wrap items-center justify-between gap-3">
		<div class="flex items-center gap-3">
			<AiSparkleMark size={40} state={aiAssistant.busy ? 'thinking' : 'idle'} />
			<div>
				<h1 class="display-font text-2xl font-bold tracking-tight">{t('ai.copilotTitle')}</h1>
				<div class="text-muted flex flex-wrap items-center gap-1.5 text-[11px]">
					<span
						>{t('ai.scopesShared', {
							active: activeScopeCount,
							total: totalScopeCount
						})}</span
					>
					<span>·</span>
					<span>{modeLabel}</span>
				</div>
			</div>
		</div>

		<div class="flex items-center gap-1.5">
			<button
				type="button"
				onclick={() => {
					sessionsSheetOpen = !sessionsSheetOpen;
					artifactsSheetOpen = false;
				}}
				class="text-fg inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-[11px] font-medium transition hover:border-[var(--accent)] xl:hidden"
			>
				<Icon name="messages-square" size={13} class="text-[var(--accent)]" />
				{t('ai.sessions')}
				<span class="text-muted">({aiAssistant.sessions.length})</span>
			</button>
			<button
				type="button"
				onclick={newChat}
				title={t('ai.newChat')}
				aria-label={t('ai.newChat')}
				class="text-muted hover:text-fg inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-[var(--surface-2)]"
			>
				<Icon name="square-pen" size={15} />
			</button>
			<button
				type="button"
				onclick={exportChat}
				disabled={aiAssistant.messages.length === 0}
				title={t('ai.exportChat')}
				aria-label={t('ai.exportChat')}
				class="text-muted hover:text-fg inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-[var(--surface-2)] disabled:opacity-40"
			>
				<Icon name="download" size={15} />
			</button>
			<button
				type="button"
				onclick={() => {
					artifactsSheetOpen = !artifactsSheetOpen;
					sessionsSheetOpen = false;
				}}
				class="text-fg inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-[11px] font-medium transition hover:border-[var(--accent)] lg:hidden"
			>
				<Icon name="layers" size={13} class="text-[var(--accent)]" />
				{t('ai.artifacts')}
				<span class="text-muted">({artifacts.length})</span>
			</button>
			<a
				href="/settings/ai"
				title={t('ai.settingsTooltip')}
				class="text-muted hover:text-fg inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-[var(--surface-2)]"
			>
				<Icon name="settings" size={16} />
			</a>
			<a
				href="/"
				title={t('nav.dashboard')}
				class="text-muted hover:text-fg inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-[var(--surface-2)]"
			>
				<Icon name="layout-dashboard" size={16} />
			</a>
		</div>
	</header>

	{#if !ai.enabled}
		<div class="bento-card flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
			<AiSparkleMark size={52} state="idle" />
			<h2 class="mt-4 text-lg font-semibold text-[var(--fg)]">{t('ai.disabledTitle')}</h2>
			<p class="text-muted mt-1.5 max-w-sm text-sm">{t('ai.disabledDesc')}</p>
			<a
				href="/settings/ai"
				class="btn-accent mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
			>
				<Icon name="settings" size={14} />
				{t('ai.enableAi')}
			</a>
		</div>
	{:else}
		{#if sessionsSheetOpen}
			<div class="xl:hidden">
				<AiSessionList
					sessions={aiAssistant.sessions}
					activeSessionId={aiAssistant.activeSessionId}
					onSelect={selectSession}
					onNew={newChat}
					onDelete={deleteSession}
					onRename={renameSession}
					onTogglePin={togglePinSession}
					class="max-h-[45dvh]"
				/>
			</div>
		{/if}

		<div
			class="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[230px_minmax(0,1fr)_360px]"
		>
			<aside class="hidden min-h-0 xl:block">
				<AiSessionList
					sessions={aiAssistant.sessions}
					activeSessionId={aiAssistant.activeSessionId}
					onSelect={selectSession}
					onNew={newChat}
					onDelete={deleteSession}
					onRename={renameSession}
					onTogglePin={togglePinSession}
					class="h-full"
				/>
			</aside>
			<section class="bento-card flex min-h-[62dvh] flex-col overflow-hidden lg:min-h-0">
				<div bind:this={messagesContainer} class="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
					{#if aiAssistant.messages.length === 0}
						<div class="mx-auto flex max-w-md flex-col items-center py-8 text-center">
							<AiSparkleMark size={48} state="idle" />
							<h2 class="mt-3 text-base font-semibold text-[var(--fg)]">
								{t('ai.welcomeTitle')}
							</h2>
							<p class="text-muted mt-1 text-xs leading-relaxed">{t('ai.welcomeDesc')}</p>

							<div class="mt-5 flex flex-wrap justify-center gap-2">
								{#each quickPrompts as chip (chip.label)}
									<button
										type="button"
										onclick={() => sendQuickPrompt(chip.label)}
										class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-dim)]/40"
									>
										<Icon name={chip.icon} size={13} class="text-[var(--accent)]" />
										{chip.label}
									</button>
								{/each}
							</div>
						</div>
					{:else}
						{#each aiAssistant.messages as msg (msg.id)}
							{@const msgArtifacts = msg.role === 'assistant' ? extractAiArtifacts([msg]) : []}
							<div
								id={`ai-msg-${msg.id}`}
								class="flex scroll-mt-24 flex-col {msg.role === 'user'
									? 'items-end'
									: 'items-start'}"
							>
								{#if msg.role === 'user'}
									<div
										class="max-w-[80%] space-y-2 rounded-2xl bg-[var(--accent)] px-3.5 py-2.5 text-xs leading-relaxed font-medium whitespace-pre-wrap text-[var(--accent-contrast)]"
									>
										{#if msg.attachments?.length}
											<div class="flex flex-wrap gap-1.5">
												{#each msg.attachments as att (att.id)}
													{#if att.kind === 'image' && att.dataUrl}
														<img
															src={att.dataUrl}
															alt={att.name}
															class="h-16 w-16 rounded-lg object-cover ring-1 ring-white/30"
														/>
													{:else}
														<span
															class="inline-flex items-center gap-1 rounded-lg bg-black/15 px-2 py-1 text-[10px]"
														>
															<Icon name="file-text" size={11} />
															{att.name}
														</span>
													{/if}
												{/each}
											</div>
										{/if}
										<div>{msg.content}</div>
									</div>
									<div
										class="text-muted mt-1 pr-1 text-[10px]"
										title={fullTime(msg.createdAt, lang)}
									>
										{chatTime(msg.createdAt, lang)}
									</div>
								{:else}
									<div class="flex w-full items-start gap-2">
										<AiSparkleMark
											size={28}
											state={msg.streaming ? 'streaming' : 'idle'}
											class="mt-0.5"
										/>
										<div
											class="max-w-[calc(100%-2.5rem)] min-w-0 rounded-2xl border px-3.5 py-2.5 text-[var(--fg)] {msg.streaming
												? 'ai-stream-bubble border-[var(--accent)]/45 bg-[var(--surface)]'
												: 'border-[var(--border)] bg-[var(--surface)]'}"
										>
											{#if msg.content}
												<AiMessageRenderer content={msg.content} />
											{/if}

											{#if msg.streaming}
												<div class="text-muted mt-1.5 flex items-center gap-2 text-[11px]">
													{#if msg.content}
														<span class="ai-stream-caret"></span>
													{:else}
														<span class="ai-typing-dots" aria-hidden="true">
															<span></span><span></span><span></span>
														</span>
														<span>{t('ai.thinking')}</span>
													{/if}
													<button
														type="button"
														onclick={() => aiAssistant.stop()}
														class="text-fg ml-1 inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium transition hover:border-red-500/50 hover:text-red-400"
													>
														<Icon name="square" size={9} class="fill-current" />
														{t('ai.stop')}
													</button>
												</div>
											{:else}
												<div
													class="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border)]/50 pt-1.5"
												>
													<div class="flex items-center gap-2">
														<span
															class="text-muted text-[10px]"
															title={fullTime(msg.createdAt, lang)}
														>
															{chatTime(msg.createdAt, lang)}
														</span>
														<button
															type="button"
															onclick={() => void copyReply(msg.id, msg.content)}
															class="text-muted hover:text-fg inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition hover:bg-[var(--surface-2)]"
														>
															<Icon
																name={copiedMsgId === msg.id ? 'check' : 'copy'}
																size={11}
																class={copiedMsgId === msg.id ? 'text-emerald-400' : ''}
															/>
															{copiedMsgId === msg.id ? t('ai.copied') : t('ai.copy')}
														</button>
													</div>
													{#if msgArtifacts.length > 0}
														<button
															type="button"
															onclick={() => {
																artifactsSheetOpen = true;
																sessionsSheetOpen = false;
															}}
															class="text-accent inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition hover:bg-[var(--surface-2)] lg:hidden"
														>
															<Icon name="layers" size={11} />
															{t('ai.artifactsCount', {
																count: msgArtifacts.length
															})}
														</button>
													{/if}
												</div>
											{/if}
										</div>
									</div>
								{/if}
							</div>
						{/each}

						{#if aiAssistant.busy && !aiAssistant.messages.some((m) => m.streaming)}
							<div class="text-muted flex items-center gap-2 text-xs">
								<AiSparkleMark size={24} state="thinking" />
								<span class="ai-typing-dots" aria-hidden="true">
									<span></span><span></span><span></span>
								</span>
								{t('ai.thinking')}
								<button
									type="button"
									onclick={() => aiAssistant.stop()}
									class="text-fg inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium transition hover:border-red-500/50 hover:text-red-400"
								>
									<Icon name="square" size={9} class="fill-current" />
									{t('ai.stop')}
								</button>
							</div>
						{/if}
					{/if}
				</div>

				<div class="border-app border-t p-3">
					<AiComposer onSend={handleSend} onSent={scrollToBottom} autofocus />
				</div>
			</section>

			<aside class="hidden min-h-0 lg:block">
				<AiArtifactsPanel {artifacts} class="h-full" />
			</aside>
		</div>

		{#if artifactsSheetOpen}
			<div class="lg:hidden">
				<AiArtifactsPanel {artifacts} class="max-h-[55dvh]" />
			</div>
		{/if}
	{/if}
</div>
