<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { aiAssistant, type AiAttachment } from '$lib/stores/ai-assistant.svelte';
	import { bdgoAi } from '$lib/stores/bdgo-ai-client.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		onSend,
		onSent,
		autofocus = false
	}: {
		onSend: (text: string, attachments: AiAttachment[]) => void | Promise<void>;
		onSent?: () => void;
		autofocus?: boolean;
	} = $props();

	let promptInput = $state('');
	let promptInputEl = $state<HTMLTextAreaElement | null>(null);
	let attachments = $state<AiAttachment[]>([]);
	let fileInputEl = $state<HTMLInputElement | null>(null);
	let cameraInputEl = $state<HTMLInputElement | null>(null);
	let recording = $state(false);
	let transcribing = $state(false);
	let historyOpen = $state(false);
	let mediaRecorder: MediaRecorder | null = null;
	let speechRec: any = null;

	onMount(() => {
		aiAssistant.loadSessions();
		if (autofocus) {
			const el = promptInputEl;
			requestAnimationFrame(() => el?.focus({ preventScroll: true }));
		}
	});

	function useHistoryPrompt(text: string) {
		promptInput = text;
		historyOpen = false;
		requestAnimationFrame(() => promptInputEl?.focus({ preventScroll: true }));
	}

	function clearHistory() {
		aiAssistant.clearPromptHistory();
		historyOpen = false;
	}

	function fileToDataUrl(file: File): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result ?? ''));
			reader.onerror = reject;
			reader.readAsDataURL(file);
		});
	}

	async function handleFilesSelected(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = Array.from(input.files ?? []);
		if (!files.length) return;

		const next: AiAttachment[] = [];
		for (const file of files.slice(0, 4)) {
			if (file.size > 6 * 1024 * 1024) {
				ui.toast({ title: `${file.name} exceeds 6 MB limit` });
				continue;
			}
			const isImage = file.type.startsWith('image/');
			if (isImage) {
				const dataUrl = await fileToDataUrl(file);
				next.push({
					id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
					kind: 'image',
					name: file.name,
					mimeType: file.type || 'image/jpeg',
					sizeBytes: file.size,
					dataUrl
				});
			} else {
				let textPreview = '';
				if (file.type.startsWith('text/') || /\.(csv|json|txt|md)$/i.test(file.name)) {
					textPreview = (await file.text()).slice(0, 4000);
				}
				next.push({
					id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
					kind: 'file',
					name: file.name,
					mimeType: file.type || 'application/octet-stream',
					sizeBytes: file.size,
					textPreview: textPreview || undefined
				});
			}
		}
		attachments = [...attachments, ...next].slice(0, 4);
		input.value = '';
	}

	function removeAttachment(id: string) {
		attachments = attachments.filter((a) => a.id !== id);
	}

	async function toggleVoiceRecord() {
		if (recording) {
			if (mediaRecorder && mediaRecorder.state !== 'inactive') {
				mediaRecorder.stop();
			}
			if (speechRec) {
				try {
					speechRec.stop();
				} catch {
					/* ignore */
				}
			}
			recording = false;
			return;
		}

		// Path 1: Connected bdgo-ai-service -> record audio & transcribe via /v1/ai/transcribe
		if (
			settings.value.ai.mode === 'bdgo' &&
			bdgoAi.status === 'connected' &&
			typeof navigator !== 'undefined' &&
			navigator.mediaDevices?.getUserMedia &&
			typeof MediaRecorder !== 'undefined'
		) {
			try {
				const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
				const chunks: BlobPart[] = [];
				const rec = new MediaRecorder(stream);
				mediaRecorder = rec;
				rec.ondataavailable = (ev) => {
					if (ev.data.size > 0) chunks.push(ev.data);
				};
				rec.onstop = async () => {
					stream.getTracks().forEach((tr) => tr.stop());
					mediaRecorder = null;
					const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
					if (blob.size < 100) return;
					transcribing = true;
					try {
						const dataUrl = await new Promise<string>((resolve, reject) => {
							const r = new FileReader();
							r.onload = () => resolve(String(r.result ?? ''));
							r.onerror = reject;
							r.readAsDataURL(blob);
						});
						const base64 = dataUrl.split(',')[1] ?? '';
						const text = await bdgoAi.transcribe({
							audioBase64: base64,
							mimeType: blob.type || 'audio/webm',
							fileName: 'voice.webm'
						});
						if (text) {
							promptInput = promptInput ? `${promptInput} ${text}` : text;
						}
					} catch (err) {
						ui.toast({
							title: err instanceof Error ? err.message : 'Voice transcription failed'
						});
					} finally {
						transcribing = false;
					}
				};
				rec.start();
				recording = true;
				return;
			} catch {
				ui.toast({ title: 'Microphone permission denied' });
				return;
			}
		}

		// Path 2: Browser Web Speech API (instant local dictation, EN/LO)
		const SpeechApi =
			typeof window !== 'undefined'
				? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)
				: null;
		if (!SpeechApi) {
			ui.toast({ title: 'Voice input is not supported in this browser' });
			return;
		}
		try {
			const rec = new SpeechApi();
			rec.lang = settings.value.locale.lang === 'lo' ? 'lo-LA' : 'en-US';
			rec.interimResults = false;
			rec.maxAlternatives = 1;
			rec.onresult = (ev: any) => {
				const transcript = String(ev?.results?.[0]?.[0]?.transcript ?? '').trim();
				if (transcript) {
					promptInput = promptInput ? `${promptInput} ${transcript}` : transcript;
				}
			};
			rec.onerror = () => {
				recording = false;
			};
			rec.onend = () => {
				recording = false;
				speechRec = null;
			};
			speechRec = rec;
			recording = true;
			rec.start();
		} catch {
			recording = false;
			ui.toast({ title: 'Could not start voice recognition' });
		}
	}

	async function submit() {
		const value = promptInput.trim();
		if ((!value && attachments.length === 0) || aiAssistant.busy) return;
		const pending = [...attachments];
		promptInput = '';
		attachments = [];
		historyOpen = false;
		await onSend(value, pending);
		onSent?.();
	}

	function handleInputKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			void submit();
		}
	}
</script>

<input
	bind:this={fileInputEl}
	type="file"
	accept="image/*,.csv,.json,.txt,.md,.pdf"
	multiple
	onchange={handleFilesSelected}
	class="hidden"
/>
<input
	bind:this={cameraInputEl}
	type="file"
	accept="image/*"
	capture="environment"
	onchange={handleFilesSelected}
	class="hidden"
/>

{#if attachments.length > 0}
	<div class="mb-2 flex flex-wrap gap-1.5">
		{#each attachments as att (att.id)}
			<div
				class="border-app bg-surface-2 flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px]"
			>
				{#if att.kind === 'image' && att.dataUrl}
					<img src={att.dataUrl} alt={att.name} class="h-6 w-6 rounded object-cover" />
				{:else}
					<Icon name="file-text" size={12} class="text-accent" />
				{/if}
				<span class="max-w-[110px] truncate">{att.name}</span>
				<button
					type="button"
					onclick={() => removeAttachment(att.id)}
					aria-label="Remove attachment"
					class="text-muted hover:text-negative"
				>
					<Icon name="x" size={11} />
				</button>
			</div>
		{/each}
	</div>
{/if}

{#if recording || transcribing}
	<div class="mb-2 flex items-center gap-2 text-[11px] font-medium">
		<span class="h-2 w-2 animate-pulse rounded-full bg-red-500"></span>
		<span class="text-muted">
			{transcribing ? 'Transcribing voice…' : 'Listening… tap stop when done'}
		</span>
	</div>
{/if}

<div class="relative">
	{#if historyOpen}
		<div
			class="bento-card absolute bottom-full left-0 z-30 mb-2 max-h-56 w-full overflow-y-auto rounded-2xl p-1.5 shadow-xl"
		>
			<div class="flex items-center justify-between gap-2 px-2 py-1">
				<span class="text-muted text-[10px] font-semibold tracking-wider uppercase">
					{t('ai.promptHistory')}
				</span>
				<button
					type="button"
					onclick={clearHistory}
					class="text-muted hover:text-fg text-[10px] font-medium transition"
				>
					{t('ai.clearHistory')}
				</button>
			</div>
			{#each aiAssistant.promptHistory as item (item)}
				<button
					type="button"
					onclick={() => useHistoryPrompt(item)}
					class="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-[var(--surface-2)]"
				>
					<Icon name="history" size={11} class="text-accent mt-0.5 shrink-0" />
					<span class="text-fg/90 line-clamp-2 text-[11px] leading-snug">{item}</span>
				</button>
			{/each}
		</div>
	{/if}

	<div
		class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 pt-2.5 pb-2 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20"
	>
		<textarea
			bind:this={promptInputEl}
			rows="2"
			bind:value={promptInput}
			onkeydown={handleInputKeydown}
			placeholder={t('ai.inputPlaceholder')}
			class="max-h-28 min-h-[38px] w-full resize-none bg-transparent text-xs leading-relaxed text-[var(--fg)] outline-none placeholder:text-[var(--muted)]"
		></textarea>

		<div class="mt-1 flex items-center justify-between gap-2">
			<div class="flex items-center gap-1">
				{#if aiAssistant.promptHistory.length > 0}
					<button
						type="button"
						onclick={() => (historyOpen = !historyOpen)}
						title={t('ai.promptHistory')}
						aria-label={t('ai.promptHistory')}
						class="flex h-8 w-8 items-center justify-center rounded-full transition {historyOpen
							? 'bg-[var(--accent-dim)] text-[var(--accent)]'
							: 'text-muted hover:text-fg hover:bg-[var(--surface-2)]'}"
					>
						<Icon name="history" size={16} />
					</button>
				{/if}
				<button
					type="button"
					onclick={() => fileInputEl?.click()}
					disabled={aiAssistant.busy}
					title="Upload image or file"
					aria-label="Upload image or file"
					class="text-muted hover:text-fg flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-[var(--surface-2)] disabled:opacity-40"
				>
					<Icon name="image" size={16} />
				</button>

				<button
					type="button"
					onclick={() => cameraInputEl?.click()}
					disabled={aiAssistant.busy}
					title="Take photo"
					aria-label="Take photo"
					class="text-muted hover:text-fg flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-[var(--surface-2)] disabled:opacity-40"
				>
					<Icon name="camera" size={16} />
				</button>

				<button
					type="button"
					onclick={() => void toggleVoiceRecord()}
					disabled={aiAssistant.busy || transcribing}
					title={recording ? 'Stop recording' : 'Voice record'}
					aria-label={recording ? 'Stop recording' : 'Voice record'}
					class="flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-40 {recording
						? 'bg-red-500/15 text-red-500'
						: 'text-muted hover:text-fg hover:bg-[var(--surface-2)]'}"
				>
					<Icon name={recording ? 'square' : 'mic'} size={16} />
				</button>
			</div>

			{#if aiAssistant.busy}
				<button
					type="button"
					onclick={() => aiAssistant.stop()}
					title={t('ai.stopGenerating')}
					aria-label={t('ai.stopGenerating')}
					class="text-fg flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] transition hover:border-red-500/50 hover:text-red-400"
				>
					<Icon name="square" size={13} class="fill-current" />
				</button>
			{:else}
				<button
					type="button"
					onclick={() => void submit()}
					disabled={!promptInput.trim() && attachments.length === 0}
					aria-label="Send message"
					class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm transition hover:opacity-90 disabled:opacity-40"
				>
					<Icon name="send" size={14} />
				</button>
			{/if}
		</div>
	</div>
</div>
