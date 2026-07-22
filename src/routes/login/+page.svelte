<script lang="ts">
	import { goto } from '$app/navigation';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from '$lib/components/app/AppLogo.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { isNip07Available } from '$lib/utils/nostr';
	import { t } from '$lib/utils/i18n.svelte';

	const nip07 = $state(isNip07Available());
	let tab = $state<'extension' | 'nsec' | 'npub'>('extension');
	let nsecInput = $state('');
	let npubInput = $state('');
	let showSecret = $state(false);
	let busy = $state(false);
	let error = $state('');

	const tabs = [
		{ key: 'extension', label: 'Extension', icon: 'puzzle' },
		{ key: 'nsec', label: 'Private key', icon: 'key-round' },
		{ key: 'npub', label: 'Read-only', icon: 'eye' }
	] as const;

	function redirect() {
		goto('/');
	}

	async function doExtension() {
		error = '';
		busy = true;
		const res = await settings.loginWithExtension();
		busy = false;
		if (!res.ok) {
			error = res.error!;
			return;
		}
		ui.success('Signed in');
		redirect();
	}

	async function doNsec() {
		error = '';
		busy = true;
		const res = await settings.loginWithNsec(nsecInput);
		busy = false;
		if (!res.ok) {
			error = res.error!;
			return;
		}
		ui.success('Signed in');
		redirect();
	}

	async function doNpub() {
		error = '';
		busy = true;
		const res = await settings.loginWithNpub(npubInput);
		busy = false;
		if (!res.ok) {
			error = res.error!;
			return;
		}
		ui.info('Viewing in read-only mode');
		redirect();
	}
</script>

<svelte:head><title>Sign in · GardenOS</title></svelte:head>

<div class="mb-8 flex justify-center">
	<a href="/"><AppLogo size={44} /></a>
</div>

<GlassCard class="w-full max-w-md p-7">
	<div class="mb-6 text-center">
		<h1 class="display-font text-2xl font-bold">{t('auth.signInTitle')}</h1>
		<p class="text-muted mt-1.5 text-sm">{t('auth.signInSub')}</p>
	</div>

	<div class="bg-surface border-app mb-5 flex items-center gap-1 rounded-lg border p-1">
		{#each tabs as tb (tb.key)}
			<button
				disabled={tb.key === 'extension' && !nip07}
				class="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition {tab ===
				tb.key
					? 'bg-surface-2 text-fg'
					: tb.key === 'extension' && !nip07
						? 'text-muted-2 cursor-not-allowed'
						: 'text-muted'}"
				onclick={() => !(tb.key === 'extension' && !nip07) && (tab = tb.key)}
			>
				<Icon name={tb.icon} size={10} />{tb.label}
			</button>
		{/each}
	</div>

	{#if error}
		<p class="text-negative mb-4 flex items-center gap-2 text-sm">
			<Icon name="alert-circle" size={12} />{error}
		</p>
	{/if}

	{#if tab === 'extension'}
		<div class="space-y-4">
			<p class="text-muted text-sm">{t('auth.extDesc')}</p>
			<button
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm font-semibold"
				disabled={busy}
				onclick={doExtension}
			>
				<Icon name="shield-check" size={12} />{busy ? 'Connecting…' : 'Connect extension'}
			</button>
			{#if !nip07}
				<p class="text-muted-2 text-center text-xs">
					No extension detected. Install nos2x or Alby.
				</p>
			{/if}
		</div>
	{:else if tab === 'nsec'}
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('auth.pkLabel')}</span>
				<span class="text-muted-2 mb-1 block text-xs">{t('auth.pkDesc')}</span>
				<input
					bind:value={nsecInput}
					type={showSecret ? 'text' : 'password'}
					placeholder="nsec1…"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 font-mono"
					onkeydown={(e) => e.key === 'Enter' && doNsec()}
				/>
			</label>
			<div class="flex items-center gap-2">
				<button
					class="btn-accent flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold"
					disabled={busy || !nsecInput}
					onclick={doNsec}
				>
					<Icon name="log-in" size={12} />Sign in
				</button>
				<button
					class="btn-ghost flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm"
					onclick={() => (showSecret = !showSecret)}
				>
					<Icon name={showSecret ? 'eye-off' : 'eye'} size={12} />
				</button>
			</div>
		</div>
	{:else}
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('auth.pubLabel')}</span>
				<span class="text-muted-2 mb-1 block text-xs">{t('auth.pubDesc')}</span>
				<input
					bind:value={npubInput}
					placeholder="npub1…"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 font-mono"
					onkeydown={(e) => e.key === 'Enter' && doNpub()}
				/>
			</label>
			<button
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold"
				disabled={busy || !npubInput}
				onclick={doNpub}
			>
				<Icon name="eye" size={12} />{t('auth.continueRo')}
			</button>
		</div>
	{/if}

	<div class="border-app text-muted mt-6 border-t pt-5 text-center text-sm">
		{t('auth.noAccount')}
		<a href="/register" class="text-accent font-semibold hover:underline"
			>{t('auth.createIdentity')}</a
		>
	</div>
</GlassCard>
