<script lang="ts">
	import { fly, fade } from 'svelte/transition';
	import Icon from '$lib/components/Icon.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { CUSTOM_PROVIDER_PRESETS } from '$lib/stores/ai-secrets.svelte';
	import { aiAssistant } from '$lib/stores/ai-assistant.svelte';

	let promptInput = $state('');
	let messagesContainer = $state<HTMLDivElement | null>(null);

	const ai = $derived(settings.value.ai);

	const activeScopeCount = $derived(
		Object.values(ai.privacy).filter(Boolean).length
	);

	const modePrivacyPill = $derived.by(() => {
		const toolsLabel = ai.safety.allowLocalReadTools ? 'Local Tools' : 'No Farm Reads';
		if (ai.mode === 'bdgo') {
			return `${ai.bdgo.zeroRetention ? 'Zero Retention' : 'Standard'} • ${toolsLabel}`;
		}
		const preset = CUSTOM_PROVIDER_PRESETS[ai.custom.provider];
		return `BYOK (${preset.label}) • ${toolsLabel}`;
	});

	const quickPrompts = [
		{ label: 'Summarize my farm', icon: 'bar-chart-3' },
		{ label: 'Draft a watering task', icon: 'droplets' },
		{ label: 'Log a harvest', icon: 'shopping-basket' },
		{ label: 'Record an expense', icon: 'banknote' }
	];

	async function submitPrompt(text?: string) {
		const value = (text ?? promptInput).trim();
		if (!value || aiAssistant.busy) return;
		if (!text) promptInput = '';
		await aiAssistant.sendMessage(value);
		// Scroll smoothly to newest message
		requestAnimationFrame(() => {
			if (messagesContainer) {
				messagesContainer.scrollTop = messagesContainer.scrollHeight;
			}
		});
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && aiAssistant.open) {
			aiAssistant.toggleDrawer(false);
		}
	}

	function handleInputKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			submitPrompt();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if ai.enabled}
	<!-- Floating unobtrusive Ask AI trigger -->
	{#if !aiAssistant.open}
		<button
			type="button"
			onclick={() => aiAssistant.toggleDrawer(true)}
			aria-label="Open GardenOS AI Copilot"
			class="fixed right-4 bottom-20 z-40 inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/40 bg-[var(--surface)]/90 px-4 py-2.5 text-xs font-semibold text-[var(--fg)] shadow-lg backdrop-blur-xl transition hover:scale-[1.02] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] lg:right-6 lg:bottom-6"
		>
			<Icon name="sparkles" size={15} />
			<span>Ask AI</span>
		</button>
	{/if}

	<!-- Slide-over Drawer -->
	{#if aiAssistant.open}
		<div class="fixed inset-0 z-50 flex justify-end">
			<!-- Backdrop -->
			<button
				type="button"
				aria-label="Close AI Copilot"
				transition:fade={{ duration: 150 }}
				onclick={() => aiAssistant.toggleDrawer(false)}
				class="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
			></button>

			<!-- Drawer Panel -->
			<div
				role="dialog"
				aria-modal="true"
				aria-label="GardenOS AI Copilot"
				transition:fly={{ x: 380, duration: 220 }}
				class="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--bg)] shadow-2xl"
			>
				<!-- Header -->
				<div class="border-b border-[var(--border)] px-4 py-3.5">
					<div class="flex items-center justify-between gap-2">
						<div class="flex items-center gap-2.5">
							<div
								class="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400"
							>
								<Icon name="sparkles" size={16} />
							</div>
							<div>
								<h2 class="text-sm font-semibold text-[var(--fg)]">GardenOS AI Copilot</h2>
								<div class="text-muted text-[11px]">{activeScopeCount}/5 farm scopes shared</div>
							</div>
						</div>

						<div class="flex items-center gap-1">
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
							Approval Required
						</span>
					</div>
				</div>

				<!-- Messages Area -->
				<div bind:this={messagesContainer} class="flex-1 space-y-3 overflow-y-auto p-4">
					{#if aiAssistant.messages.length === 0}
						<div
							class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-relaxed"
						>
							<div class="font-semibold text-[var(--fg)]">How can I help on the farm today?</div>
							<p class="text-muted mt-1">
								I read only the farm sections you enabled in Settings. Any task, harvest, or expense
								I suggest will appear as an approval card — nothing changes until you click
								<strong>Approve &amp; Apply</strong>.
							</p>
						</div>

						<!-- Quick Prompt Chips -->
						<div class="space-y-1.5">
							<div class="text-muted text-[11px] font-medium">Quick prompts</div>
							<div class="flex flex-wrap gap-2">
								{#each quickPrompts as chip (chip.label)}
									<button
										type="button"
										onclick={() => submitPrompt(chip.label)}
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
								<div
									class="max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap {msg.role ===
									'user'
										? 'bg-[var(--accent)] font-medium text-[var(--accent-contrast)]'
										: 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'}"
								>
									{msg.content}
								</div>

								<!-- Optional Tool Call Details -->
								{#if msg.role === 'assistant' && ai.safety.showToolCallDetails && msg.toolTraces?.length}
									<div
										class="mt-1.5 w-full max-w-[92%] rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-2.5 text-[11px]"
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
									<div class="mt-2 w-full max-w-[96%] space-y-2">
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

												<!-- Exact Command Payload Preview -->
												<pre
													class="mt-2.5 max-h-36 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[10px] text-[var(--muted)]">{JSON.stringify(
														prop.payload,
														null,
														2
													)}</pre>

												{#if prop.status === 'pending'}
													<div class="mt-3 flex items-center gap-2">
														<button
															type="button"
															onclick={() => aiAssistant.approveProposal(msg.id, prop.id)}
															class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
														>
															<Icon name="check" size={14} />
															Approve &amp; Apply
														</button>
														<button
															type="button"
															onclick={() => aiAssistant.rejectProposal(msg.id, prop.id)}
															class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--fg)] transition hover:border-red-500/50 hover:text-red-400"
														>
															<Icon name="x" size={14} />
															Reject
														</button>
													</div>
												{/if}
											</div>
										{/each}
									</div>
								{/if}
							</div>
						{/each}

						{#if aiAssistant.busy}
							<div class="text-muted flex items-center gap-2 text-xs">
								<Icon name="loader-2" size={14} class="animate-spin" />
								Thinking with local farm context…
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
								onclick={() => submitPrompt(chip.label)}
								disabled={aiAssistant.busy}
								class="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--fg)] disabled:opacity-40"
							>
								{chip.label}
							</button>
						{/each}
					</div>
				{/if}

				<!-- Composer -->
				<div class="border-t border-[var(--border)] p-3">
					<div class="flex items-end gap-2">
						<textarea
							rows="2"
							bind:value={promptInput}
							onkeydown={handleInputKeydown}
							placeholder="Ask about your farm, draft a task, or log an expense…"
							class="max-h-28 min-h-[42px] flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
						></textarea>
						<button
							type="button"
							onclick={() => submitPrompt()}
							disabled={aiAssistant.busy || !promptInput.trim()}
							aria-label="Send message"
							class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
						>
							<Icon name="send" size={15} />
						</button>
					</div>
				</div>
			</div>
		</div>
	{/if}
{/if}
