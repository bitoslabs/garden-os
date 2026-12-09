<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from '$lib/components/app/AppLogo.svelte';
	import { auth } from '$lib/stores/auth.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { isNip07Available } from '$lib/utils/nostr';
	import { encodeQrMatrix } from '$lib/components/sales/qr';
	import { t } from '$lib/utils/i18n.svelte';

	type Tab = 'extension' | 'nsec' | 'npub' | 'remote' | 'create';

	let tab = $state<Tab>('extension');
	let nip07 = $state(false);
	let busy = $state(false);
	let error = $state('');

	let nsecInput = $state('');
	let npubInput = $state('');
	let showSecret = $state(false);

	let bunkerInput = $state('');
	let nostrConnectUri = $state<string | null>(null);
	let nostrConnectController: AbortController | null = null;

	let generated = $state<{ pubkey: string; npub: string; nsec: string } | null>(null);
	let backedUp = $state(false);
	let copied = $state<'npub' | 'nsec' | null>(null);

	const tabs = [
		{ key: 'extension', label: t('auth.extension'), icon: 'puzzle' },
		{ key: 'nsec', label: t('auth.privateKey'), icon: 'key-round' },
		{ key: 'npub', label: t('auth.readOnly'), icon: 'eye' },
		{ key: 'remote', label: t('auth.remoteSigner'), icon: 'plug-zap' },
		{ key: 'create', label: t('auth.createNew'), icon: 'user-plus' }
	] as const;

	onMount(() => {
		auth.load();
		nip07 = isNip07Available();
		if (!nip07 && tab === 'extension') tab = 'nsec';
		if (auth.isAuthenticated) redirect();
	});

	onDestroy(() => nostrConnectController?.abort());

	function redirect() {
		void goto('/', { replaceState: true });
	}

	async function doExtension() {
		error = '';
		busy = true;
		const res = await auth.loginWithExtension();
		busy = false;
		if (!res.ok) {
			error = res.error ?? 'Extension login failed';
			return;
		}
		ui.success(t('auth.signedIn'));
		redirect();
	}

	async function doNsec() {
		error = '';
		busy = true;
		const res = await auth.loginWithNsec(nsecInput);
		busy = false;
		if (!res.ok) {
			error = res.error ?? t('auth.wrongKey');
			return;
		}
		nsecInput = '';
		ui.success(t('auth.signedIn'));
		redirect();
	}

	async function doNpub() {
		error = '';
		busy = true;
		const res = await auth.loginWithNpub(npubInput);
		busy = false;
		if (!res.ok) {
			error = res.error ?? t('auth.wrongNpub');
			return;
		}
		npubInput = '';
		ui.info(t('auth.readOnlyStarted'));
		redirect();
	}

	async function doBunker() {
		error = '';
		busy = true;
		const res = await auth.loginWithBunker(bunkerInput, authChallenge);
		busy = false;
		if (!res.ok) {
			error = res.error ?? 'Remote signer connection failed';
			return;
		}
		bunkerInput = '';
		ui.success(t('auth.signedIn'));
		redirect();
	}

	async function doNostrConnect() {
		error = '';
		nostrConnectController?.abort();
		const controller = new AbortController();
		nostrConnectController = controller;
		nostrConnectUri = null;
		busy = true;
		const res = await auth.loginWithNostrConnect({
			signal: controller.signal,
			onUri: (uri) => (nostrConnectUri = uri),
			onAuth: authChallenge
		});
		busy = false;
		if (nostrConnectController === controller) nostrConnectController = null;
		if (!res.ok) {
			if (!controller.signal.aborted) error = res.error ?? 'Signer app connection failed';
			return;
		}
		ui.success(t('auth.signedIn'));
		redirect();
	}

	function cancelNostrConnect() {
		nostrConnectController?.abort();
		nostrConnectController = null;
		nostrConnectUri = null;
	}

	function authChallenge(url: string) {
		ui.info('Signer approval needed', url);
	}

	function generate() {
		generated = auth.generateAccount();
		backedUp = false;
		showSecret = false;
	}

	async function copy(text: string, which: 'npub' | 'nsec') {
		try {
			await navigator.clipboard?.writeText(text);
			copied = which;
			setTimeout(() => (copied = null), 1500);
		} catch {
			ui.warn('Copy failed', 'Select and copy manually.');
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

	async function finishCreate() {
		if (!generated || !backedUp) return;
		const res = await auth.loginWithNsec(generated.nsec);
		if (!res.ok) {
			error = res.error ?? t('auth.wrongKey');
			return;
		}
		generated = null;
		ui.success(t('auth.identityCreated'));
		redirect();
	}

	const qr = $derived.by(() => {
		if (!nostrConnectUri) return null;
		const bytes = new TextEncoder().encode(nostrConnectUri).length;
		if (bytes > 134) return null;
		return encodeQrMatrix(nostrConnectUri);
	});
</script>

<svelte:head><title>{t('auth.signInTitle')} · GardenOS</title></svelte:head>

<div class="mb-8 flex justify-center">
	<a href="/"><AppLogo size={44} /></a>
</div>

<GlassCard class="w-full max-w-md p-7">
	<div class="mb-6 text-center">
		<h1 class="display-font text-2xl font-bold">{t('auth.signInTitle')}</h1>
		<p class="text-muted mt-1.5 text-sm">{t('auth.signInSub')}</p>
	</div>

	{#if auth.sessionLost}
		<div
			class="border-app mb-4 flex items-start gap-3 rounded-xl border bg-[var(--surface-2)] p-3.5"
		>
			<Icon name="shield-alert" size={16} class="text-accent mt-0.5 shrink-0" />
			<div class="min-w-0 flex-1">
				<p class="text-[12.5px] font-semibold">{t('auth.sessionLostTitle')}</p>
				<p class="text-muted mt-0.5 text-[11.5px] leading-relaxed">
					{t('auth.sessionLostDesc')}
				</p>
			</div>
			<button
				type="button"
				class="text-muted-2 hover:text-fg shrink-0 rounded-md p-1"
				onclick={() => auth.dismissSessionLost()}
				aria-label={t('auth.sessionLostDismiss')}
			>
				<Icon name="x" size={12} />
			</button>
		</div>
	{/if}

	<div
		class="bg-surface border-app mb-5 flex items-center gap-1 overflow-x-auto rounded-lg border p-1"
	>
		{#each tabs as tb (tb.key)}
			<button
				disabled={tb.key === 'extension' && !nip07}
				class="flex shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition {tab ===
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
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm font-semibold disabled:opacity-50"
				disabled={busy || !nip07}
				onclick={doExtension}
			>
				<Icon name="shield-check" size={12} />{busy ? t('auth.connecting') : t('auth.connectExt')}
			</button>
			{#if !nip07}
				<p class="text-muted-2 text-center text-xs">{t('auth.noExt')}</p>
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
					autocomplete="off"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 font-mono"
					onkeydown={(e) => e.key === 'Enter' && doNsec()}
				/>
			</label>
			<div class="flex items-center gap-2">
				<button
					class="btn-accent flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50"
					disabled={busy || !nsecInput.trim()}
					onclick={doNsec}
				>
					<Icon name="log-in" size={12} />{busy ? t('auth.connecting') : t('auth.signIn')}
				</button>
				<button
					class="btn-ghost flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm"
					onclick={() => (showSecret = !showSecret)}
					aria-label={showSecret ? t('auth.hide') : t('auth.show')}
				>
					<Icon name={showSecret ? 'eye-off' : 'eye'} size={12} />
				</button>
			</div>
		</div>
	{:else if tab === 'npub'}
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
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50"
				disabled={busy || !npubInput.trim()}
				onclick={doNpub}
			>
				<Icon name="eye" size={12} />{t('auth.continueRo')}
			</button>
		</div>
	{:else if tab === 'remote'}
		<div class="space-y-4">
			<p class="text-muted text-sm">{t('auth.remoteDesc')}</p>

			{#if nostrConnectUri}
				<div class="border-app space-y-3 rounded-xl border p-3">
					{#if qr}
						<div class="flex justify-center">
							<div class="rounded-lg bg-white p-2">
								<svg
									viewBox="0 0 {qr.size + 4} {qr.size + 4}"
									class="h-40 w-40"
									role="img"
									aria-label="NIP-46 connection QR"
									shape-rendering="crispEdges"
								>
									<rect width={qr.size + 4} height={qr.size + 4} fill="#ffffff" />
									{#each qr.modules as row, r (r)}
										{#each row as dark, c (c)}
											{#if dark}
												<rect x={c + 2} y={r + 2} width="1" height="1" fill="#0f172a" />
											{/if}
										{/each}
									{/each}
								</svg>
							</div>
						</div>
					{/if}
					<p class="text-muted-2 text-center text-[11px]">{t('auth.scanSigner')}</p>
					<a
						href={nostrConnectUri}
						class="text-accent inline-flex items-center gap-1 text-[11.5px] font-semibold hover:underline"
					>
						<Icon name="external-link" size={10} />{t('auth.openSigner')}
					</a>
					<button
						class="btn-ghost flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs"
						onclick={cancelNostrConnect}>{t('auth.cancel')}</button
					>
				</div>
			{:else}
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('auth.bunkerUrl')}</span>
					<input
						bind:value={bunkerInput}
						placeholder="bunker://…?relay=wss://…"
						autocomplete="off"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 font-mono text-xs"
					/>
				</label>
				<button
					class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50"
					disabled={busy || !bunkerInput.trim()}
					onclick={doBunker}
				>
					<Icon name="plug-zap" size={12} />{t('auth.connectBunker')}
				</button>
				<div class="flex items-center gap-3">
					<div class="h-px flex-1 bg-[var(--border)]"></div>
					<span class="text-muted-2 text-[10px] font-semibold tracking-wider uppercase"
						>{t('auth.or')}</span
					>
					<div class="h-px flex-1 bg-[var(--border)]"></div>
				</div>
				<button
					class="btn-ghost flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50"
					disabled={busy}
					onclick={doNostrConnect}
				>
					<Icon name="qr-code" size={12} />{t('auth.connectSignerApp')}
				</button>
				<p class="text-muted-2 text-[10.5px] leading-relaxed">{t('auth.remotePrivacy')}</p>
			{/if}
		</div>
	{:else if !generated}
		<div class="space-y-4 py-2 text-center">
			<div
				class="accent-glow mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent)]"
			>
				<Icon name="sparkles" size={24} class="text-[var(--bg)]" />
			</div>
			<p class="text-muted text-sm">{t('auth.generateDesc')}</p>
			<button
				class="btn-accent inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold"
				onclick={generate}
			>
				<Icon name="key-round" size={12} />{t('auth.generateNew')}
			</button>
		</div>
	{:else}
		<div class="space-y-4">
			<div
				class="border-app flex items-start gap-2.5 rounded-xl border bg-[var(--surface-2)] p-3.5 text-sm"
			>
				<Icon name="shield-alert" size={14} class="text-negative mt-0.5 shrink-0" />
				<span>{t('auth.backupWarn')}</span>
			</div>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('auth.pubShare')}</span>
				<div class="mt-1 flex gap-2">
					<input
						value={generated.npub}
						readonly
						class="input-glass w-full rounded-lg px-3 py-2 font-mono text-xs"
					/>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => copy(generated!.npub, 'npub')}
					>
						<Icon name={copied === 'npub' ? 'check' : 'copy'} size={12} />
					</button>
				</div>
			</label>

			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('auth.nsecSecret')}</span>
				<div class="mt-1 flex gap-2">
					<input
						value={generated.nsec}
						type={showSecret ? 'text' : 'password'}
						readonly
						class="input-glass w-full rounded-lg px-3 py-2 font-mono text-xs"
					/>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => (showSecret = !showSecret)}
					>
						<Icon name={showSecret ? 'eye-off' : 'eye'} size={12} />
					</button>
					<button
						class="btn-ghost shrink-0 rounded-lg px-3"
						onclick={() => copy(generated!.nsec, 'nsec')}
					>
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

			<label class="flex cursor-pointer items-start gap-3 py-1">
				<input
					type="checkbox"
					bind:checked={backedUp}
					class="mt-0.5 h-4 w-4 accent-[var(--accent)]"
				/>
				<span class="text-muted text-sm">{t('auth.ackBox')}</span>
			</label>

			<button
				class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm font-semibold disabled:opacity-40"
				disabled={!backedUp}
				onclick={finishCreate}
			>
				<Icon name="arrow-right" size={12} />{t('auth.enter')}
			</button>
			<button
				class="text-muted hover:text-fg w-full text-center text-[12px] font-semibold"
				onclick={() => (generated = null)}
			>
				← {t('auth.backToSignIn')}
			</button>
		</div>
	{/if}

	<div class="border-app text-muted mt-6 border-t pt-5 text-center text-sm">
		{t('auth.noAccount')}
		<button class="text-accent font-semibold hover:underline" onclick={() => (tab = 'create')}
			>{t('auth.createIdentity')}</button
		>
	</div>

	<p class="text-muted-2 mt-4 text-center text-[11px]">{t('auth.keyNeverLeaves')}</p>
</GlassCard>
