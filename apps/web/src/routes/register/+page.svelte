<script lang="ts">
	import { goto } from '$app/navigation';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from '$lib/components/app/AppLogo.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { generateKeyPair } from '$lib/utils/nostr';
	import { t } from '$lib/utils/i18n.svelte';

	let kp = $state<ReturnType<typeof generateKeyPair> | null>(null);
	let showSecret = $state(false);
	let backedUp = $state(false);
	let copied = $state<'npub' | 'nsec' | null>(null);

	function generate() {
		kp = generateKeyPair();
		backedUp = false;
	}

	function copy(text: string, which: 'npub' | 'nsec') {
		navigator.clipboard?.writeText(text);
		copied = which;
		setTimeout(() => (copied = null), 1500);
	}

	function download() {
		if (!kp) return;
		const content = `GardenOS — Nostr identity backup\n\nCreated: ${new Date().toISOString()}\n\nPublic key (npub):\n${kp.npub}\n\nPrivate key (nsec):\n${kp.nsec}\n`;
		const blob = new Blob([content], { type: 'text/plain' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gardenos-identity-${new Date().toISOString().slice(0, 10)}.txt`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function finish() {
		if (!kp || !backedUp) return;
		await settings.loginWithNsec(kp.nsec);
		ui.success('Identity created');
		goto('/');
	}
</script>

<svelte:head><title>Create identity · GardenOS</title></svelte:head>

<div class="mb-8 flex justify-center">
	<a href="/"><AppLogo size={44} /></a>
</div>

<GlassCard class="w-full max-w-md p-7">
	<div class="mb-6 text-center">
		<h1 class="display-font text-2xl font-bold">{t('auth.createTitle')}</h1>
		<p class="text-muted mt-1.5 text-sm">{t('auth.createSub')}</p>
	</div>

	{#if !kp}
		<div class="py-4 text-center">
			<div
				class="accent-glow mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent)]"
			>
				<Icon name="key-round" size={24} class="text-[var(--bg)]" />
			</div>
			<button
				class="btn-accent inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold"
				onclick={generate}
			>
				<Icon name="sparkles" size={12} />Generate new identity
			</button>
		</div>
	{:else}
		<div class="space-y-4">
			<GlassCard
				class="p-4"
				style="background: linear-gradient(135deg, rgba(248,113,113,0.12), transparent)"
			>
				<div class="flex items-start gap-2.5 text-sm">
					<Icon name="shield-alert" size={14} class="text-negative mt-0.5 shrink-0" />
					<span>{t('auth.backupWarn')}</span>
				</div>
			</GlassCard>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('auth.pubShare')}</span>
				<div class="mt-1 flex gap-2">
					<input
						value={kp.npub}
						readonly
						class="input-glass w-full rounded-lg px-3 py-2 font-mono"
					/>
					<button class="btn-ghost shrink-0 rounded-lg px-3" onclick={() => copy(kp!.npub, 'npub')}>
						<Icon name={copied === 'npub' ? 'check' : 'copy'} size={12} />
					</button>
				</div>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('auth.nsecSecret')}</span>
				<div class="mt-1 flex gap-2">
					<input
						value={kp.nsec}
						type={showSecret ? 'text' : 'password'}
						readonly
						class="input-glass w-full rounded-lg px-3 py-2 font-mono"
					/>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => (showSecret = !showSecret)}
					>
						<Icon name={showSecret ? 'eye-off' : 'eye'} size={12} />
					</button>
					<button class="btn-ghost shrink-0 rounded-lg px-3" onclick={() => copy(kp!.nsec, 'nsec')}>
						<Icon name={copied === 'nsec' ? 'check' : 'copy'} size={12} />
					</button>
				</div>
			</label>

			<button
				class="btn-ghost flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium"
				onclick={download}
			>
				<Icon name="download" size={12} />{t('auth.download')}
			</button>

			<label class="flex cursor-pointer items-start gap-3 py-2">
				<input
					type="checkbox"
					bind:checked={backedUp}
					class="mt-0.5 h-4 w-4 accent-[var(--accent)]"
				/>
				<span class="text-muted text-sm">{t('auth.ackBox')}</span>
			</label>

			<button
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm font-semibold {!backedUp
					? 'cursor-not-allowed opacity-40'
					: ''}"
				disabled={!backedUp}
				onclick={finish}
			>
				<Icon name="arrow-right" size={12} />{t('auth.enter')}
			</button>
		</div>
	{/if}

	<div class="border-app text-muted mt-6 border-t pt-5 text-center text-sm">
		{t('auth.haveAccount')}
		<a href="/login" class="text-accent font-semibold hover:underline">{t('auth.signIn')}</a>
	</div>
</GlassCard>
