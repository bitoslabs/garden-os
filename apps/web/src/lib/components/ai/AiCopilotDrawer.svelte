<script lang="ts">
	import { untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import Icon from '$lib/components/Icon.svelte';
	import AiSparkleMark from '$lib/components/ai/AiSparkleMark.svelte';
	import AiComposer from './AiComposer.svelte';
	import AiMessageRenderer from './AiMessageRenderer.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { CUSTOM_PROVIDER_PRESETS } from '$lib/stores/ai-secrets.svelte';
	import { aiAssistant, type AiAttachment } from '$lib/stores/ai-assistant.svelte';
	import { bdgoAi } from '$lib/stores/bdgo-ai-client.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { chatTime, fullTime } from '$lib/utils/format';
	import { extractAiArtifacts } from '$lib/utils/ai-artifacts';

	let expanded = $state(false);
	let editingPropId = $state<string | null>(null);
	let jsonOpenPropId = $state<string | null>(null);
	let copiedMsgId = $state<string | null>(null);
	let messagesContainer = $state<HTMLDivElement | null>(null);
	// Track the visual viewport so the mobile sheet and composer stay above the keyboard.
	let vvTop = $state(0);
	let vvHeight = $state<number | null>(null);

	$effect(() => {
		if (typeof window === 'undefined' || !window.visualViewport) return;
		const vv = window.visualViewport;
		const update = () => {
			if (!window.matchMedia('(max-width: 639px)').matches) {
				vvTop = 0;
				vvHeight = null;
				return;
			}
			vvTop = Math.round(vv.offsetTop);
			vvHeight = Math.round(vv.height);
		};
		update();
		vv.addEventListener('resize', update);
		vv.addEventListener('scroll', update);
		window.addEventListener('orientationchange', update);
		return () => {
			vv.removeEventListener('resize', update);
			vv.removeEventListener('scroll', update);
			window.removeEventListener('orientationchange', update);
		};
	});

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

	const ai = $derived(settings.value.ai);
	const lang = $derived(settings.value.locale.lang);

	$effect(() => {
		const enabled = ai.enabled;
		const mode = ai.mode;
		const loggedIn = settings.isLoggedIn;
		if (enabled && mode === 'bdgo' && loggedIn) {
			untrack(() => void bdgoAi.autoConnect());
		}
	});

	// Keep messages scrolled to bottom as tokens stream in live
	$effect(() => {
		const last = aiAssistant.messages[aiAssistant.messages.length - 1];
		const _len = last?.content?.length ?? 0;
		const _count = aiAssistant.messages.length;
		const _vh = vvHeight;
		if (aiAssistant.open && messagesContainer && (_count > 0 || _len > 0)) {
			const el = messagesContainer;
			requestAnimationFrame(() => {
				el.scrollTop = el.scrollHeight;
			});
		}
	});

	const activeScopeCount = $derived(Object.values(ai.privacy).filter(Boolean).length);

	const modePrivacyPill = $derived.by(() => {
		const toolsLabel = ai.safety.allowLocalReadTools ? t('ai.localTools') : t('ai.noFarmReads');
		if (ai.mode === 'bdgo') {
			return `${ai.bdgo.zeroRetention ? t('ai.zeroRetention') : t('ai.standardMode')} • ${toolsLabel}`;
		}
		const preset = CUSTOM_PROVIDER_PRESETS[ai.custom.provider];
		return `BYOK (${preset.label}) • ${toolsLabel}`;
	});

	const totalScopeCount = $derived(Object.keys(ai.privacy).length);
	const artifactCount = $derived(extractAiArtifacts(aiAssistant.messages).length);

	const quickPrompts = $derived([
		{ label: t('ai.promptInitGarden'), icon: 'sprout' },
		{ label: t('ai.promptSummarize'), icon: 'bar-chart-3' },
		{ label: t('ai.promptOpenPos'), icon: 'store' },
		{ label: t('ai.promptWaterTask'), icon: 'droplets' },
		{ label: t('ai.promptLogHarvest'), icon: 'shopping-basket' },
		{ label: t('ai.promptExpense'), icon: 'banknote' }
	]);

	function scrollToBottom() {
		requestAnimationFrame(() => {
			if (messagesContainer) {
				messagesContainer.scrollTop = messagesContainer.scrollHeight;
			}
		});
	}

	async function handleSend(text: string, pendingFiles: AiAttachment[] = []) {
		await aiAssistant.sendMessage(text, pendingFiles);
		scrollToBottom();
	}

	function sendQuickPrompt(text: string) {
		if (aiAssistant.busy) return;
		void handleSend(text, []);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && aiAssistant.open) {
			aiAssistant.toggleDrawer(false);
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if ai.enabled && aiAssistant.open}
	<!-- Floating panel on desktop; full-screen frosted sheet on mobile -->
	<div
		role="dialog"
		aria-modal="false"
		aria-label="GardenOS AI Copilot"
		transition:fly={{ y: 18, duration: 200 }}
		style="--vv-top: {vvTop}px; --vv-height: {vvHeight ? `${vvHeight}px` : '100dvh'}"
		class="bento-card fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex h-[min(78dvh,620px)] max-h-[calc(100dvh-5.5rem)] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl transition-[max-width] duration-200 max-sm:top-[var(--vv-top,0px)] max-sm:right-0 max-sm:bottom-auto max-sm:left-0 max-sm:h-[var(--vv-height,100dvh)] max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none max-sm:border-0 max-sm:bg-[color-mix(in_srgb,var(--bg)_80%,transparent)] max-sm:pt-[env(safe-area-inset-top)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:backdrop-blur-2xl sm:right-5 lg:right-6 lg:bottom-6 {expanded
			? 'max-w-[560px]'
			: 'max-w-[400px]'}"
	>
		<!-- Header -->
		<div class="border-app border-b px-4 py-3">
			<div class="flex items-center justify-between gap-2">
				<div class="flex items-center gap-2.5">
					<AiSparkleMark size={32} state={aiAssistant.busy ? 'thinking' : 'idle'} />
					<div>
						<h2 class="text-sm font-semibold text-[var(--fg)]">{t('ai.copilotTitle')}</h2>
						<div class="text-muted text-[11px]">
							{t('ai.scopesShared', { active: activeScopeCount, total: totalScopeCount })} · {ai.policy.preset.replace(
								/_/g,
								' '
							)}
						</div>
					</div>
				</div>

				<div class="flex items-center gap-1">
					<button
						type="button"
						onclick={() => (expanded = !expanded)}
						title={expanded ? 'Compact panel' : 'Expand panel for charts & tables'}
						class="text-muted hover:text-fg hidden rounded-lg p-1.5 transition hover:bg-[var(--surface-2)] sm:inline-flex"
					>
						<Icon name={expanded ? 'minimize-2' : 'maximize-2'} size={15} />
					</button>
					<a
						href="/ai"
						onclick={() => aiAssistant.toggleDrawer(false)}
						title={t('ai.openFullPage')}
						aria-label={t('ai.openFullPage')}
						class="text-muted hover:text-fg relative rounded-lg p-1.5 transition hover:bg-[var(--surface-2)]"
					>
						<Icon name="maximize" size={15} />
						{#if artifactCount > 0}
							<span
								class="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[8px] font-bold text-[var(--accent-contrast)]"
							>
								{artifactCount}
							</span>
						{/if}
					</a>
					<a
						href="/settings/ai"
						onclick={() => aiAssistant.toggleDrawer(false)}
						title="AI & Privacy Settings"
						class="text-muted hover:text-fg rounded-lg p-1.5 transition hover:bg-[var(--surface-2)]"
					>
						<Icon name="settings" size={15} />
					</a>
					{#if aiAssistant.messages.length > 0}
						<button
							type="button"
							onclick={() => aiAssistant.clearChat()}
							title="Clear conversation"
							class="text-muted hover:text-fg rounded-lg p-1.5 transition hover:bg-[var(--surface-2)]"
						>
							<Icon name="trash-2" size={15} />
						</button>
					{/if}
					<button
						type="button"
						onclick={() => aiAssistant.toggleDrawer(false)}
						aria-label="Close drawer"
						class="text-muted hover:text-fg rounded-lg p-1.5 transition hover:bg-[var(--surface-2)]"
					>
						<Icon name="x" size={16} />
					</button>
				</div>
			</div>

			<!-- Active Mode / Privacy Pill -->
			<div class="mt-2.5 flex flex-wrap items-center gap-1.5">
				<span
					class="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400"
				>
					<Icon name="shield-check" size={12} />
					{modePrivacyPill}
				</span>
				<span
					class="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--muted)]"
				>
					<Icon name="lock" size={11} />
					{t('ai.approvalRequired')}
				</span>
				{#if ai.mode === 'bdgo'}
					<button
						type="button"
						onclick={() => void bdgoAi.autoConnect(true)}
						title={t('ai.connectBdgo')}
						class="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] transition hover:border-[var(--accent)] {bdgoAi.status ===
						'connected'
							? 'text-emerald-400'
							: bdgoAi.status === 'connecting'
								? 'text-amber-400'
								: 'text-[var(--muted)]'}"
					>
						<span
							class="h-1.5 w-1.5 rounded-full {bdgoAi.status === 'connected'
								? 'bg-emerald-400'
								: bdgoAi.status === 'connecting'
									? 'animate-pulse bg-amber-400'
									: 'bg-[var(--muted)]'}"
						></span>
						{bdgoAi.status === 'connected'
							? `${t('ai.bdgoLive')}${bdgoAi.balanceUnits !== null ? ` · ${bdgoAi.balanceUnits}` : ''}`
							: bdgoAi.status === 'connecting'
								? t('ai.connecting')
								: bdgoAi.status === 'auth-required'
									? t('ai.connectNostr')
									: t('ai.connectBdgo')}
					</button>
					{#if bdgoAi.status === 'connected'}
						<button
							type="button"
							onclick={() => bdgoAi.openTopup()}
							title="Top Up AI Credits"
							class="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]"
						>
							<Icon name="zap" size={10} />
							Top Up
						</button>
					{/if}
				{/if}
			</div>
		</div>

		<!-- Messages Area -->
		<div bind:this={messagesContainer} class="flex-1 space-y-3 overflow-y-auto p-4">
			{#if aiAssistant.messages.length === 0}
				<div
					class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-relaxed"
				>
					<div class="font-semibold text-[var(--fg)]">{t('ai.welcomeTitle')}</div>
					<p class="text-muted mt-1">{t('ai.welcomeDesc')}</p>
				</div>

				<!-- Quick Prompt Chips -->
				<div class="space-y-1.5">
					<div class="text-muted text-[11px] font-medium">{t('ai.quickPrompts')}</div>
					<div class="flex flex-wrap gap-2">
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
					<div class="flex flex-col {msg.role === 'user' ? 'items-end' : 'items-start'}">
						{#if msg.role === 'user'}
							<div
								class="max-w-[92%] space-y-2 rounded-2xl bg-[var(--accent)] px-3.5 py-2.5 text-xs leading-relaxed font-medium whitespace-pre-wrap text-[var(--accent-contrast)]"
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
							<div class="text-muted mt-1 pr-1 text-[10px]" title={fullTime(msg.createdAt, lang)}>
								{chatTime(msg.createdAt, lang)}
							</div>
						{:else}
							<div class="flex w-full items-start gap-2">
								<AiSparkleMark
									size={26}
									state={msg.streaming ? 'streaming' : 'idle'}
									class="mt-0.5"
								/>
								<div
									class="max-w-[calc(100%-2.25rem)] min-w-0 rounded-2xl border px-3.5 py-2.5 text-[var(--fg)] {msg.streaming
										? 'ai-stream-bubble border-[var(--accent)]/45 bg-[var(--surface)]'
										: 'border-[var(--border)] bg-[var(--surface)]'}"
								>
									{#if msg.content}
										<AiMessageRenderer content={msg.content} />
									{/if}
									{#if msg.streaming}
										<span
											class="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)]"
										>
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
												class="ml-1 inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg)] transition hover:border-red-500/50 hover:text-red-400"
											>
												<Icon name="square" size={9} class="fill-current" />
												{t('ai.stop')}
											</button>
										</span>
									{:else}
										<div
											class="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border)]/50 pt-1.5"
										>
											<div class="flex items-center gap-2">
												<span class="text-muted text-[10px]" title={fullTime(msg.createdAt, lang)}>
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
										</div>
									{/if}
								</div>
							</div>
						{/if}

						<!-- Optional Tool Call Details -->
						{#if msg.role === 'assistant' && ai.safety.showToolCallDetails && msg.toolTraces?.length}
							<div
								class="mt-1.5 ml-[34px] max-w-[calc(100%-2.25rem)] rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-2.5 text-[11px]"
							>
								<div class="text-muted mb-1 font-semibold">Local Tools Used</div>
								<ul class="space-y-0.5 text-[var(--muted)]">
									{#each msg.toolTraces as trace (trace.tool)}
										<li>
											<code class="text-[10px] text-[var(--fg)]">{trace.tool}</code>:
											{trace.summary}
										</li>
									{/each}
								</ul>
							</div>
						{/if}

						<!-- Human-in-the-Loop Proposal Confirmation Cards -->
						{#if msg.role === 'assistant' && msg.proposals?.length}
							<div class="mt-2 ml-[34px] max-w-[calc(100%-2.25rem)] space-y-2">
								{#each msg.proposals as prop (prop.id)}
									<div
										class="rounded-2xl border p-3.5 text-xs {prop.status === 'approved'
											? 'border-emerald-500/40 bg-emerald-500/5'
											: prop.status === 'rejected'
												? 'border-red-500/30 bg-red-500/5 opacity-80'
												: 'border-purple-500/40 bg-[var(--surface-2)]'}"
									>
										<div class="flex items-start justify-between gap-2">
											<div>
												<span
													class="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-300"
												>
													GardenCommand: {prop.command}
												</span>
												<div class="mt-1 font-semibold text-[var(--fg)]">{prop.title}</div>
												<div class="text-muted text-[11px]">{prop.summary}</div>
											</div>

											{#if prop.status !== 'pending'}
												<span
													class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold {prop.status ===
													'approved'
														? 'bg-emerald-500/15 text-emerald-400'
														: 'bg-red-500/15 text-red-400'}"
												>
													{prop.status === 'approved' ? 'Approved' : 'Rejected'}
												</span>
											{/if}
										</div>

										<!-- Inline Edit Fields (when editing) -->
										{#if prop.status === 'pending' && editingPropId === prop.id}
											<div
												class="mt-2.5 grid grid-cols-1 gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5"
											>
												{#if 'title' in prop.payload}
													<label class="block">
														<span class="text-muted text-[10px]">Title</span>
														<input
															type="text"
															value={String(prop.payload.title ?? '')}
															oninput={(e) =>
																aiAssistant.updateProposalPayload(msg.id, prop.id, {
																	title: e.currentTarget.value
																})}
															class="input-glass mt-0.5 w-full rounded-lg px-2 py-1 text-xs"
														/>
													</label>
												{/if}
												{#if 'amount' in prop.payload}
													<label class="block">
														<span class="text-muted text-[10px]">Amount</span>
														<input
															type="number"
															step="0.01"
															value={Number(prop.payload.amount ?? 0)}
															oninput={(e) =>
																aiAssistant.updateProposalPayload(msg.id, prop.id, {
																	amount: Number(e.currentTarget.value) || 0
																})}
															class="input-glass mt-0.5 w-full rounded-lg px-2 py-1 text-xs"
														/>
													</label>
												{/if}
												{#if 'quantity' in prop.payload}
													<label class="block">
														<span class="text-muted text-[10px]">Quantity</span>
														<input
															type="number"
															step="0.1"
															value={Number(prop.payload.quantity ?? 0)}
															oninput={(e) =>
																aiAssistant.updateProposalPayload(msg.id, prop.id, {
																	quantity: Number(e.currentTarget.value) || 0
																})}
															class="input-glass mt-0.5 w-full rounded-lg px-2 py-1 text-xs"
														/>
													</label>
												{/if}
												{#if 'dueAt' in prop.payload}
													<label class="block">
														<span class="text-muted text-[10px]">Due Date</span>
														<input
															type="date"
															value={String(prop.payload.dueAt ?? '')}
															oninput={(e) =>
																aiAssistant.updateProposalPayload(msg.id, prop.id, {
																	dueAt: e.currentTarget.value
																})}
															class="input-glass mt-0.5 w-full rounded-lg px-2 py-1 text-xs"
														/>
													</label>
												{/if}
												{#if 'description' in prop.payload}
													<label class="block">
														<span class="text-muted text-[10px]">Description</span>
														<input
															type="text"
															value={String(prop.payload.description ?? '')}
															oninput={(e) =>
																aiAssistant.updateProposalPayload(msg.id, prop.id, {
																	description: e.currentTarget.value
																})}
															class="input-glass mt-0.5 w-full rounded-lg px-2 py-1 text-xs"
														/>
													</label>
												{/if}
												{#if 'notes' in prop.payload}
													<label class="block">
														<span class="text-muted text-[10px]">Notes</span>
														<input
															type="text"
															value={String(prop.payload.notes ?? '')}
															oninput={(e) =>
																aiAssistant.updateProposalPayload(msg.id, prop.id, {
																	notes: e.currentTarget.value
																})}
															class="input-glass mt-0.5 w-full rounded-lg px-2 py-1 text-xs"
														/>
													</label>
												{/if}
											</div>
										{/if}

										<!-- Collapsible Raw JSON Preview -->
										<div class="mt-2 flex items-center gap-3 text-[11px]">
											{#if prop.status === 'pending' && prop.tool !== 'propose_navigate'}
												<button
													type="button"
													onclick={() =>
														(editingPropId = editingPropId === prop.id ? null : prop.id)}
													class="text-accent inline-flex items-center gap-1 font-medium hover:underline"
												>
													<Icon name="pencil" size={11} />
													{editingPropId === prop.id ? t('ai.doneEditing') : t('ai.editValues')}
												</button>
											{/if}
											<button
												type="button"
												onclick={() =>
													(jsonOpenPropId = jsonOpenPropId === prop.id ? null : prop.id)}
												class="text-muted hover:text-fg inline-flex items-center gap-1"
											>
												<Icon
													name={jsonOpenPropId === prop.id ? 'chevron-up' : 'chevron-down'}
													size={11}
												/>
												JSON
											</button>
										</div>

										{#if jsonOpenPropId === prop.id}
											<pre
												class="mt-2 max-h-36 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[10px] text-[var(--muted)]">{JSON.stringify(
													prop.payload,
													null,
													2
												)}</pre>
										{/if}

										{#if prop.status === 'pending'}
											<div class="mt-3 flex items-center gap-2">
												<button
													type="button"
													onclick={() => aiAssistant.approveProposal(msg.id, prop.id)}
													class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
												>
													<Icon name="check" size={14} />
													{prop.tool === 'propose_navigate'
														? t('ai.approveOpen')
														: t('ai.approveApply')}
												</button>
												<button
													type="button"
													onclick={() => aiAssistant.rejectProposal(msg.id, prop.id)}
													class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--fg)] transition hover:border-red-500/50 hover:text-red-400"
												>
													<Icon name="x" size={14} />
													{t('ai.reject')}
												</button>
											</div>
										{/if}
									</div>
								{/each}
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
							class="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg)] transition hover:border-red-500/50 hover:text-red-400"
						>
							<Icon name="square" size={9} class="fill-current" />
							{t('ai.stop')}
						</button>
					</div>
				{/if}
			{/if}
		</div>

		<!-- Quick Chips Compact Row (when chat already started) -->
		{#if aiAssistant.messages.length > 0}
			<div class="flex gap-1.5 overflow-x-auto border-t border-[var(--border)] px-3 py-2">
				{#each quickPrompts as chip (chip.label)}
					<button
						type="button"
						onclick={() => sendQuickPrompt(chip.label)}
						disabled={aiAssistant.busy}
						class="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--fg)] disabled:opacity-40"
					>
						{chip.label}
					</button>
				{/each}
			</div>
		{/if}

		<!-- Unified Chat Composer (text, image, camera, voice, send/stop) -->
		<div class="border-t border-[var(--border)] p-3">
			<AiComposer onSend={handleSend} onSent={scrollToBottom} autofocus />
		</div>
	</div>
{/if}
