<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from '$lib/components/app/AppLogo.svelte';
	import IdentityCreateFlow from '$lib/components/auth/IdentityCreateFlow.svelte';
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

	async function copyLink() {
		if (!nostrConnectUri) return;
		try {
			await navigator.clipboard.writeText(nostrConnectUri);
			ui.success(t('auth.copied'));
		} catch {
			ui.warn(t('auth.copyFailed'), t('auth.copyManually'));
		}
	}

	const qr = $derived.by(() => {
		if (!nostrConnectUri) return null;
		try {
			return encodeQrMatrix(nostrConnectUri);
		} catch {
			return null;
		}
	});
</script>

<svelte:head><title>{t('auth.signInTitle')} · GardenOS</title></svelte:head>

<div class="w-full max-w-md">
	<!-- Brand -->
	<div class="mb-6 text-center">
		<a href="/" class="group inline-flex items-center gap-3">
			<span class="transition-transform group-hover:-translate-y-0.5">
				<AppLogo size={44} compact />
			</span>
			<span class="text-left">
				<span class="display-font block text-[26px] leading-none font-bold tracking-tight"
					>GardenOS</span
				>
				<span
					class="text-muted-2 mt-1.5 block text-[9.5px] font-semibold tracking-[0.22em] uppercase"
					>Farm · Garden · Nostr</span
				>
			</span>
		</a>
		<h1 class="display-font mt-5 text-2xl font-bold tracking-tight">{t('auth.signInTitle')}</h1>
		<p class="text-muted mt-1 text-sm">{t('auth.signInSub')}</p>
	</div>

	<GlassCard class="overflow-hidden p-0">
		<div class="p-5 sm:p-7">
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

			<!-- Method switcher -->
			<div
				class="no-scrollbar mb-5 flex items-center gap-1 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
				role="tablist"
				aria-label="Sign-in method"
			>
				{#each tabs as tb (tb.key)}
					<button
						type="button"
						role="tab"
						aria-selected={tab === tb.key}
						disabled={tb.key === 'extension' && !nip07}
						class="flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11.5px] font-semibold transition {tab ===
						tb.key
							? 'text-accent bg-[var(--accent-dim)] ring-1 ring-[var(--accent-glow)]'
							: tb.key === 'extension' && !nip07
								? 'text-muted-2 cursor-not-allowed opacity-60'
								: 'text-muted hover:text-fg hover:bg-[var(--surface-2)]'}"
						onclick={() => !(tb.key === 'extension' && !nip07) && (tab = tb.key)}
					>
						<Icon name={tb.icon} size={11} />{tb.label}
					</button>
				{/each}
			</div>

			{#if error}
				<p
					class="text-negative mb-4 flex items-center gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm"
				>
					<Icon name="alert-circle" size={12} />{error}
				</p>
			{/if}

			{#if tab === 'extension'}
				<div class="space-y-4">
					<div class="flex items-start gap-3">
						<div
							class="text-accent grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-dim)]"
						>
							<Icon name="puzzle" size={18} />
						</div>
						<div>
							<h2 class="text-sm font-semibold">Browser extension</h2>
							<p class="text-muted mt-0.5 text-xs leading-relaxed">{t('auth.extDesc')}</p>
						</div>
					</div>
					<button
						class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
						disabled={busy || !nip07}
						onclick={doExtension}
					>
						{#if busy}
							<Icon name="loader-circle" size={13} class="animate-spin" />
						{:else}
							<Icon name="shield-check" size={13} />
						{/if}
						{busy ? t('auth.connecting') : t('auth.connectExt')}
					</button>
					{#if !nip07}
						<p
							class="text-muted-2 flex items-center justify-center gap-1.5 rounded-lg bg-[var(--surface)] px-3 py-2 text-center text-xs"
						>
							<Icon name="info" size={11} />{t('auth.noExt')}
						</p>
					{/if}
				</div>
			{:else if tab === 'nsec'}
				<div class="space-y-4">
					<label class="block">
						<span class="text-muted text-[11px] font-semibold tracking-wider uppercase"
							>{t('auth.pkLabel')}</span
						>
						<span class="text-muted-2 mt-0.5 mb-1.5 block text-xs">{t('auth.pkDesc')}</span>
						<div class="relative">
							<Icon
								name="key-round"
								size={14}
								class="text-muted-2 pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
							/>
							<input
								bind:value={nsecInput}
								type={showSecret ? 'text' : 'password'}
								placeholder="nsec1…"
								autocomplete="off"
								class="input-glass w-full rounded-xl py-3 pr-10 pl-9 font-mono text-xs"
								onkeydown={(e) => e.key === 'Enter' && doNsec()}
							/>
							<button
								type="button"
								class="text-muted-2 hover:text-fg absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5"
								onclick={() => (showSecret = !showSecret)}
								aria-label={showSecret ? t('auth.hide') : t('auth.show')}
							>
								<Icon name={showSecret ? 'eye-off' : 'eye'} size={13} />
							</button>
						</div>
					</label>
					<button
						class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
						disabled={busy || !nsecInput.trim()}
						onclick={doNsec}
					>
						{#if busy}
							<Icon name="loader-circle" size={13} class="animate-spin" />
						{:else}
							<Icon name="log-in" size={13} />
						{/if}
						{busy ? t('auth.connecting') : t('auth.signIn')}
					</button>
					<p class="text-muted-2 text-center text-[11px]">{t('auth.keyNeverLeaves')}</p>
				</div>
			{:else if tab === 'npub'}
				<div class="space-y-4">
					<label class="block">
						<span class="text-muted text-[11px] font-semibold tracking-wider uppercase"
							>{t('auth.pubLabel')}</span
						>
						<span class="text-muted-2 mt-0.5 mb-1.5 block text-xs">{t('auth.pubDesc')}</span>
						<div class="relative">
							<Icon
								name="eye"
								size={14}
								class="text-muted-2 pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
							/>
							<input
								bind:value={npubInput}
								placeholder="npub1…"
								class="input-glass w-full rounded-xl py-3 pr-3 pl-9 font-mono text-xs"
								onkeydown={(e) => e.key === 'Enter' && doNpub()}
							/>
						</div>
					</label>
					<button
						class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
						disabled={busy || !npubInput.trim()}
						onclick={doNpub}
					>
						<Icon name="eye" size={13} />{t('auth.continueRo')}
					</button>
				</div>
			{:else if tab === 'remote'}
				<div class="space-y-4">
					<div class="flex items-start gap-3">
						<div
							class="text-accent grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-dim)]"
						>
							<Icon name="plug-zap" size={18} />
						</div>
						<div>
							<h2 class="text-sm font-semibold">{t('auth.remoteSigner')}</h2>
							<p class="text-muted mt-0.5 text-xs leading-relaxed">{t('auth.remoteDesc')}</p>
						</div>
					</div>

					{#if nostrConnectUri}
						<div class="space-y-3 rounded-xl border border-[var(--border)] p-4">
							{#if qr}
								<div class="flex justify-center">
									<div class="rounded-xl bg-white p-3 shadow-sm">
										<svg
											viewBox="0 0 {qr.size + 4} {qr.size + 4}"
											class="h-52 w-52"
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
							<p class="text-muted-2 text-center text-[11px] leading-relaxed">
								{t('auth.scanSigner')}
							</p>
							<div class="grid grid-cols-2 gap-2">
								<a
									href={nostrConnectUri}
									class="btn-accent flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold"
								>
									<Icon name="external-link" size={11} />{t('auth.openSigner')}
								</a>
								<button
									type="button"
									class="btn-ghost flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold"
									onclick={copyLink}
								>
									<Icon name="copy" size={11} />{t('auth.copy')}
								</button>
							</div>
							<button
								type="button"
								class="text-muted-2 hover:text-fg w-full text-center text-[11px] font-semibold"
								onclick={cancelNostrConnect}>{t('auth.cancel')}</button
							>
						</div>
					{:else}
						<label class="block">
							<span class="text-muted text-[11px] font-semibold tracking-wider uppercase"
								>{t('auth.bunkerUrl')}</span
							>
							<div class="relative mt-1.5">
								<Icon
									name="link"
									size={14}
									class="text-muted-2 pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
								/>
								<input
									bind:value={bunkerInput}
									placeholder="bunker://…?relay=wss://…"
									autocomplete="off"
									class="input-glass w-full rounded-xl py-3 pr-3 pl-9 font-mono text-xs"
								/>
							</div>
						</label>
						<button
							class="btn-accent flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
							disabled={busy || !bunkerInput.trim()}
							onclick={doBunker}
						>
							{#if busy}
								<Icon name="loader-circle" size={13} class="animate-spin" />
							{:else}
								<Icon name="plug-zap" size={13} />
							{/if}
							{t('auth.connectBunker')}
						</button>
						<div class="flex items-center gap-3">
							<div class="h-px flex-1 bg-[var(--border)]"></div>
							<span class="text-muted-2 text-[10px] font-semibold tracking-wider uppercase"
								>{t('auth.or')}</span
							>
							<div class="h-px flex-1 bg-[var(--border)]"></div>
						</div>
						<button
							class="btn-ghost flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
							disabled={busy}
							onclick={doNostrConnect}
						>
							<Icon name="qr-code" size={13} />{t('auth.connectSignerApp')}
						</button>
						<p class="text-muted-2 text-[10.5px] leading-relaxed">{t('auth.remotePrivacy')}</p>
					{/if}
				</div>
			{:else}
				<IdentityCreateFlow onBack={() => (tab = 'nsec')} />
			{/if}
		</div>

		<!-- Account switch footer -->
		<div
			class="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-4 sm:px-7"
		>
			{#if tab === 'create'}
				<div class="min-w-0">
					<p class="text-[12.5px] font-semibold">{t('auth.haveAccount')}</p>
					<p class="text-muted-2 mt-0.5 text-[11px]">{t('auth.signInSub')}</p>
				</div>
				<button
					class="btn-ghost flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
					onclick={() => (tab = 'nsec')}
				>
					<Icon name="log-in" size={11} />{t('auth.signIn')}
				</button>
			{:else}
				<div class="min-w-0">
					<p class="text-[12.5px] font-semibold">{t('auth.noAccount')}</p>
					<p class="text-muted-2 mt-0.5 text-[11px]">{t('auth.offlineKeys')}</p>
				</div>
				<button
					class="btn-accent flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
					onclick={() => (tab = 'create')}
				>
					<Icon name="user-plus" size={11} />{t('auth.createIdentity')}
				</button>
			{/if}
		</div>
	</GlassCard>

	<p class="text-muted-2 mt-4 flex items-center justify-center gap-1.5 text-center text-[11px]">
		<Icon name="shield-check" size={11} />{t('auth.keyNeverLeaves')}
	</p>
</div>
