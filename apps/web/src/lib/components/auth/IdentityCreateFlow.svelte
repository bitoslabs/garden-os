<script lang="ts">
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import Icon from '$lib/components/Icon.svelte';
	import { auth } from '$lib/stores/auth.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		onBack,
		onDone
	}: {
		onBack?: () => void;
		onDone?: () => void;
	} = $props();

	let generated = $state<{ pubkey: string; npub: string; nsec: string } | null>(null);
	let backedUp = $state(false);
	let showSecret = $state(false);
	let copied = $state<'npub' | 'nsec' | null>(null);
	let busy = $state(false);

	const step = $derived(generated ? 1 : 0);
	const steps = $derived([
		{ label: t('auth.stepGenerate'), done: !!generated },
		{ label: t('auth.stepBackup'), done: backedUp },
		{ label: t('auth.stepEnter'), done: false }
	]);

	function generate() {
		generated = auth.generateAccount();
		backedUp = false;
		showSecret = false;
		ui.info(t('auth.createHint'));
	}

	async function copy(text: string, which: 'npub' | 'nsec') {
		try {
			await navigator.clipboard?.writeText(text);
			copied = which;
			setTimeout(() => (copied = null), 1600);
		} catch {
			ui.warn(t('auth.copyFailed'), t('auth.copyManually'));
		}
	}

	function download() {
		if (!generated || !browser) return;
		const content = `GardenOS — Nostr identity backup\n\nCreated: ${new Date().toISOString()}\n\nPublic key (npub):\n${generated.npub}\n\nPrivate key (nsec):\n${generated.nsec}\n`;
		const blob = new Blob([content], { type: 'text/plain' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gardenos-identity-${new Date().toISOString().slice(0, 10)}.txt`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function finish() {
		if (!generated || !backedUp || busy) return;
		busy = true;
		const res = await auth.loginWithNsec(generated.nsec);
		busy = false;
		if (!res.ok) {
			ui.error(t('auth.wrongKey'), res.error);
			return;
		}
		ui.success(t('auth.identityCreated'));
		if (onDone) onDone();
		else void goto('/', { replaceState: true });
	}
</script>

<div class="space-y-5">
	<!-- Step indicator -->
	<div class="flex items-center gap-2">
		{#each steps as s, i (s.label)}
			<div class="flex min-w-0 items-center gap-1.5">
				<span
					class="grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold transition-colors {i <
						step || s.done
						? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
						: i === step
							? 'text-accent bg-[var(--accent-dim)] ring-1 ring-[var(--accent-glow)]'
							: 'text-muted-2 bg-[var(--surface-2)]'}"
				>
					{#if i < step || s.done}
						<Icon name="check" size={11} />
					{:else}
						{i + 1}
					{/if}
				</span>
				<span class="truncate text-[11px] font-semibold {i === step ? 'text-fg' : 'text-muted-2'}"
					>{s.label}</span
				>
			</div>
			{#if i < steps.length - 1}
				<span class="h-px flex-1 bg-[var(--border)]"></span>
			{/if}
		{/each}
	</div>

	{#if !generated}
		<div class="space-y-4 py-2 text-center">
			<div
				class="accent-glow mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent)]"
			>
				<Icon name="sparkles" size={26} class="text-[var(--accent-contrast)]" />
			</div>
			<div>
				<h2 class="display-font text-lg font-bold">{t('auth.generateNew')}</h2>
				<p class="text-muted mx-auto mt-1 max-w-xs text-sm">{t('auth.generateDesc')}</p>
			</div>
			<button
				class="btn-accent inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
				onclick={generate}
			>
				<Icon name="key-round" size={13} />{t('auth.generateNew')}
			</button>
			<p class="text-muted-2 flex items-center justify-center gap-1.5 text-[11px]">
				<Icon name="shield-check" size={11} />{t('auth.offlineKeys')}
			</p>
		</div>
	{:else}
		<div class="space-y-4">
			<div
				class="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-sm"
			>
				<Icon name="shield-alert" size={15} class="text-negative mt-0.5 shrink-0" />
				<span>{t('auth.backupWarn')}</span>
			</div>

			<label class="block">
				<span class="text-muted text-[11px] font-semibold tracking-wider uppercase"
					>{t('auth.pubShare')}</span
				>
				<div class="mt-1.5 flex gap-2">
					<input
						value={generated.npub}
						readonly
						class="input-glass w-full rounded-lg px-3 py-2 font-mono text-xs"
					/>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => copy(generated!.npub, 'npub')}
						aria-label={t('auth.copy')}
					>
						<Icon name={copied === 'npub' ? 'check' : 'copy'} size={13} />
					</button>
				</div>
			</label>

			<label class="block">
				<span class="text-muted text-[11px] font-semibold tracking-wider uppercase"
					>{t('auth.nsecSecret')}</span
				>
				<div class="mt-1.5 flex gap-2">
					<input
						value={generated.nsec}
						type={showSecret ? 'text' : 'password'}
						readonly
						class="input-glass w-full rounded-lg px-3 py-2 font-mono text-xs"
					/>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => (showSecret = !showSecret)}
						aria-label={showSecret ? t('auth.hide') : t('auth.show')}
					>
						<Icon name={showSecret ? 'eye-off' : 'eye'} size={13} />
					</button>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => copy(generated!.nsec, 'nsec')}
						aria-label={t('auth.copy')}
					>
						<Icon name={copied === 'nsec' ? 'check' : 'copy'} size={13} />
					</button>
				</div>
			</label>

			<button
				class="btn-ghost flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium"
				onclick={download}
			>
				<Icon name="download" size={13} />{t('auth.download')}
			</button>

			<label class="flex cursor-pointer items-start gap-3 rounded-xl bg-[var(--surface)] p-3">
				<input
					type="checkbox"
					bind:checked={backedUp}
					class="mt-0.5 h-4 w-4 accent-[var(--accent)]"
				/>
				<span class="text-muted text-[12.5px] leading-relaxed">{t('auth.ackBox')}</span>
			</label>

			<button
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-40"
				disabled={!backedUp || busy}
				onclick={finish}
			>
				{#if busy}
					<Icon name="loader-circle" size={13} class="animate-spin" />
				{:else}
					<Icon name="arrow-right" size={13} />
				{/if}
				{t('auth.enter')}
			</button>

			{#if onBack}
				<button
					class="text-muted hover:text-fg w-full text-center text-[12px] font-semibold"
					onclick={() => {
						generated = null;
						onBack?.();
					}}
				>
					← {t('auth.backToSignIn')}
				</button>
			{/if}
		</div>
	{/if}
</div>
