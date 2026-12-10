<script lang="ts">
	import { isNip07Available, encodeNsec } from '$lib/utils/nostr';
	import { browser } from '$app/environment';
	import { settings } from '$lib/stores/settings.svelte';
	import { auth } from '$lib/stores/auth.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';

	let passphrase = $state('');
	let unlockPass = $state('');
	let secMsg = $state('');
	let secBusy = $state(false);

	async function enableLock() {
		secMsg = '';
		secBusy = true;
		const r = await settings.setPassphrase(passphrase);
		secBusy = false;
		if (!r.ok) {
			secMsg = r.error!;
			return;
		}
		passphrase = '';
		ui.success('✓', undefined);
	}
	async function doUnlock() {
		secMsg = '';
		secBusy = true;
		const r = await settings.unlock(unlockPass);
		secBusy = false;
		if (!r.ok) {
			secMsg = r.error!;
			return;
		}
		unlockPass = '';
		ui.success('✓', undefined);
	}
	function removeLock() {
		settings.disableEncryption();
		ui.toast({ title: '', icon: 'shield-off', variant: 'warning' as any });
	}

	let showKey = $state(false);
	const backedUpNsec = $derived(
		settings.state.identity.secretKey ? encodeNsec(settings.state.identity.secretKey) : ''
	);
	function downloadIdentity() {
		if (!browser) return;
		const id = settings.state.identity;
		if (!id.secretKey || !id.pubkey) return;
		const content = `GardenOS — Nostr identity backup\n\nCreated: ${new Date().toISOString()}\n\nPublic key (npub):\n${id.npub ?? settings.npub}\n\nPrivate key (nsec):\n${backedUpNsec}\n`;
		const blob = new Blob([content], { type: 'text/plain' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gardenos-identity-${new Date().toISOString().slice(0, 10)}.txt`;
		a.click();
		URL.revokeObjectURL(url);
	}

	let nip07 = $derived(isNip07Available());

	let tab = $state<'extension' | 'nsec' | 'npub' | 'new'>('extension');
	let nsecInput = $state('');
	let npubInput = $state('');
	let errorMsg = $state('');
	let busy = $state(false);
	let generated = $state<{ nsec: string; npub: string } | null>(null);
	let showSecret = $state(false);
	let copied = $state<'npub' | 'nsec' | null>(null);

	async function doLoginNsec() {
		errorMsg = '';
		busy = true;
		const res = await settings.loginWithNsec(nsecInput);
		busy = false;
		if (!res.ok) errorMsg = res.error!;
		else {
			nsecInput = '';
			ui.success('✓');
		}
	}
	async function doLoginNpub() {
		errorMsg = '';
		busy = true;
		const res = await settings.loginWithNpub(npubInput);
		busy = false;
		if (!res.ok) errorMsg = res.error!;
		else {
			npubInput = '';
			ui.toast({ title: '', icon: 'eye', variant: 'info' });
		}
	}
	async function doLoginExtension() {
		errorMsg = '';
		busy = true;
		const res = await settings.loginWithExtension();
		busy = false;
		if (!res.ok) errorMsg = res.error!;
		else ui.success('✓');
	}
	function doGenerate() {
		const kp = settings.generateNewIdentity();
		generated = { nsec: kp.nsec, npub: kp.npub };
		showSecret = false;
		ui.toast({ title: '', icon: 'key', variant: 'warning' as any });
	}
	function copy(text: string, which: 'npub' | 'nsec') {
		navigator.clipboard?.writeText(text);
		copied = which;
		setTimeout(() => (copied = null), 1500);
	}

	const tabs = $derived([
		{ key: 'extension', label: t('auth.extension'), icon: 'puzzle', disabled: !nip07 },
		{ key: 'nsec', label: t('auth.privateKey'), icon: 'key-round', disabled: false },
		{ key: 'npub', label: t('auth.readOnly'), icon: 'eye', disabled: false },
		{ key: 'new', label: t('auth.createNew'), icon: 'user-plus', disabled: false }
	] as const);
	const methodDesc = $derived.by(() => {
		switch (settings.state.identity.method) {
			case 'nsec':
				return t('sec.readWrite');
			case 'nip07':
				return t('sec.extManaged');
			case 'nip46':
				return auth.remoteSignerLost ? 'Remote signer disconnected' : 'Remote signer (NIP-46)';
			default:
				return t('sec.readOnlyMode');
		}
	});
</script>

<SettingsSection icon="key-round" title={t('sec.accountTitle')} description={t('sec.accountDesc')}>
	{#if settings.isLoggedIn}
		<GlassCard class="p-4 sm:p-6">
			<div class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
				<div class="flex min-w-0 items-center gap-3.5">
					{#if settings.state.identity.picture}
						<img
							src={settings.state.identity.picture}
							alt={settings.state.identity.name || 'G'}
							class="avatar-grad h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[var(--accent)]"
						/>
					{:else}
						<div
							class="avatar-grad flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold text-[var(--bg)] ring-2 ring-[var(--accent)]"
						>
							{settings.state.identity.name?.[0]?.toUpperCase() ?? 'G'}
						</div>
					{/if}
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-2">
							<h3 class="truncate text-base font-semibold">
								{settings.state.identity.name || t('account.anonymous')}
							</h3>
							<span
								class="bg-accent-dim text-accent rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
							>
								{settings.state.identity.method === 'nip46'
									? 'NIP-46'
									: settings.state.identity.method === 'nip07'
										? 'NIP-07'
										: settings.state.identity.method}
							</span>
						</div>
						<div class="mt-0.5 flex flex-wrap items-center gap-2">
							<button
								type="button"
								class="text-muted hover:text-accent inline-flex items-center gap-1.5 font-mono text-xs transition"
								onclick={() => copy(settings.npub, 'npub')}
							>
								<Icon name={copied === 'npub' ? 'check' : 'copy'} size={11} />
								{settings.npub.slice(0, 18)}…{settings.npub.slice(-8)}
							</button>
							<span class="text-muted-2 text-[11px]">· {methodDesc}</span>
						</div>
					</div>
				</div>
				<div class="flex items-center gap-2">
					<a
						href="/u/{settings.npub}"
						class="btn-ghost flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
					>
						<Icon name="external-link" size={13} />{t('account.publicProfile')}
					</a>
					<button
						type="button"
						class="btn-ghost text-negative flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
						onclick={() => auth.logout()}
					>
						<Icon name="log-out" size={13} />{t('sec.signOut')}
					</button>
				</div>
			</div>

			<div class="border-app mt-6 space-y-4 border-t pt-5">
				<div class="flex items-center justify-between gap-2">
					<div class="text-muted text-[11px] font-semibold tracking-wider uppercase">
						{t('sec.metaTitle')}
					</div>
					<span
						class="border-app bg-surface-2 text-muted rounded-full border px-2.5 py-0.5 font-mono text-[10px]"
					>
						kind 0
					</span>
				</div>

				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<label class="block">
						<span class="text-muted-2 mb-1.5 block text-xs font-medium">
							{t('sec.displayName')}
						</span>
						<input
							type="text"
							class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
							placeholder="e.g. Somchai Organic"
							value={settings.state.identity.name ?? ''}
							oninput={(e) => settings.updateProfile({ name: e.currentTarget.value })}
						/>
					</label>
					<label class="block">
						<span class="text-muted-2 mb-1.5 block text-xs font-medium">
							{t('sec.avatarUrl')}
						</span>
						<input
							type="url"
							class="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
							placeholder="https://…"
							value={settings.state.identity.picture ?? ''}
							oninput={(e) => settings.updateProfile({ picture: e.currentTarget.value })}
						/>
					</label>
				</div>

				<label class="block">
					<span class="text-muted-2 mb-1.5 block text-xs font-medium">{t('sec.about')}</span>
					<textarea
						rows="2"
						class="input-glass w-full resize-none rounded-xl px-3.5 py-2.5 text-sm"
						placeholder="Tell buyers and neighbors about your farm or garden…"
						value={settings.state.identity.about ?? ''}
						oninput={(e) => settings.updateProfile({ about: e.currentTarget.value })}
					></textarea>
				</label>

				<div class="text-muted flex items-center gap-1.5 text-xs">
					<Icon name="check-circle-2" size={13} class="text-accent" />
					<span>Changes save automatically and sync to your Nostr profile metadata.</span>
				</div>
			</div>

			{#if settings.state.identity.method === 'nsec' && backedUpNsec}
				<div class="border-app mt-6 border-t pt-6">
					<div class="mb-1 flex items-center gap-2">
						<Icon name="shield-check" size={14} class="text-accent" />
						<div class="text-muted text-xs font-semibold tracking-wider uppercase">
							{t('sec.security')}
						</div>
					</div>
					<p class="text-muted mb-4 text-xs">{t('sec.securityDesc')}</p>
					<label class="block">
						<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.yourNsec')}</span>
						<div class="flex gap-2">
							<input
								class="input-glass w-full rounded-lg px-3 py-2 font-mono"
								type={showKey ? 'text' : 'password'}
								readonly
								value={backedUpNsec}
							/>
							<button
								class="btn-ghost shrink-0 rounded-lg px-3"
								onclick={() => (showKey = !showKey)}
							>
								<Icon name={showKey ? 'eye-off' : 'eye'} size={14} />
							</button>
							<button
								class="btn-ghost shrink-0 rounded-lg px-3"
								onclick={() => copy(backedUpNsec, 'nsec')}
							>
								<Icon name={copied === 'nsec' ? 'check' : 'copy'} size={14} />
							</button>
						</div>
					</label>
					<button
						class="btn-ghost mt-3 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
						onclick={downloadIdentity}
					>
						<Icon name="download" size={12} />{t('auth.download')}
					</button>
					<p class="text-muted-2 mt-3 flex items-start gap-1.5 text-[11px]">
						<Icon name="info" size={10} class="mt-0.5" />
						{t('sec.neverShare')}
					</p>
				</div>
			{/if}

			{#if settings.state.identity.method === 'nsec'}
				<div class="border-app mt-6 border-t pt-6">
					<div class="mb-1 flex items-center gap-2">
						<Icon name="lock" size={14} class="text-accent" />
						<div class="text-muted text-xs font-semibold tracking-wider uppercase">
							{t('sec.passphrase')}
						</div>
					</div>
					<p class="text-muted mb-4 text-xs">{t('sec.passphraseDesc')}</p>
					{#if secMsg}
						<p class="text-negative mb-3 flex items-center gap-1.5 text-xs">
							<Icon name="alert-circle" size={10} />{secMsg}
						</p>
					{/if}

					{#if !settings.state.identity.encrypted}
						<label class="block">
							<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.setPassphrase')}</span>
							<input
								class="input-glass w-full rounded-lg px-3 py-2"
								type="password"
								bind:value={passphrase}
								onkeydown={(e) => e.key === 'Enter' && enableLock()}
							/>
						</label>
						<button
							class="btn-accent mt-3 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
							disabled={secBusy || !passphrase}
							onclick={enableLock}
						>
							<Icon name="shield-check" size={12} />{t('sec.enable')}
						</button>
					{:else if settings.locked}
						<GlassCard
							class="mb-3 p-4"
							style="background: linear-gradient(135deg, var(--accent-dim), transparent)"
						>
							<div class="flex items-center gap-2 text-sm">
								<Icon name="lock" size={14} class="text-accent" />
								<span>{t('sec.lockedMsg')}</span>
							</div>
						</GlassCard>
						<label class="block">
							<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.passphrase')}</span>
							<input
								class="input-glass w-full rounded-lg px-3 py-2"
								type="password"
								bind:value={unlockPass}
								onkeydown={(e) => e.key === 'Enter' && doUnlock()}
							/>
						</label>
						<button
							class="btn-accent mt-3 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
							disabled={secBusy || !unlockPass}
							onclick={doUnlock}
						>
							<Icon name="unlock" size={12} />{t('sec.unlock')}
						</button>
					{:else}
						<div class="flex flex-wrap items-center gap-2">
							<span
								class="bg-accent-dim text-accent flex items-center gap-1 rounded-md px-2 py-1 text-[11px]"
							>
								<Icon name="shield-check" size={10} />{t('sec.protectedUnlocked')}
							</span>
							<button
								class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
								onclick={() => settings.lock()}
							>
								<Icon name="lock" size={10} />{t('sec.lockNow')}
							</button>
							<button
								class="btn-ghost text-negative flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
								onclick={removeLock}
							>
								<Icon name="shield-off" size={10} />{t('sec.removePass')}
							</button>
						</div>
					{/if}
				</div>
			{/if}
		</GlassCard>
	{:else}
		<div
			class="no-scrollbar border-app bg-surface mb-5 flex w-full gap-1 overflow-x-auto rounded-lg border p-1 sm:w-fit sm:flex-wrap"
		>
			{#each tabs as tb (tb.key)}
				<button
					disabled={tb.disabled}
					class="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition {tab ===
					tb.key
						? 'bg-surface-2 text-fg'
						: tb.disabled
							? 'text-muted-2 cursor-not-allowed'
							: 'text-muted'}"
					onclick={() => !tb.disabled && (tab = tb.key)}
				>
					<Icon name={tb.icon} size={10} />{tb.label}
				</button>
			{/each}
		</div>
		{#if errorMsg}
			<p class="text-negative mb-4 flex items-center gap-2 text-sm">
				<Icon name="alert-circle" size={12} />{errorMsg}
			</p>
		{/if}

		<GlassCard class="p-4 sm:p-6">
			{#if tab === 'extension'}
				<div>
					<div class="mb-4 flex items-center gap-3">
						<Icon name="puzzle" size={20} class="text-accent" />
						<div>
							<div class="font-semibold">{t('sec.extCard')}</div>
							<div class="text-muted text-xs">{t('sec.extCardDesc')}</div>
						</div>
					</div>
					<button
						class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 sm:w-auto"
						disabled={busy}
						onclick={doLoginExtension}
					>
						<Icon name="shield-check" size={12} />
						{busy ? t('auth.connecting') : t('sec.connectExt')}
					</button>
					{#if !nip07}
						<p class="text-muted-2 mt-4 text-xs">{t('auth.noExt')}</p>
					{/if}
				</div>
			{:else if tab === 'nsec'}
				<div>
					<label class="block">
						<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.pkField')}</span>
						<span class="text-muted-2 block text-[10px]">{t('sec.pkStored')}</span>
						<input
							class="input-glass w-full rounded-lg px-3 py-2 font-mono"
							type={showSecret ? 'text' : 'password'}
							placeholder="nsec1…"
							bind:value={nsecInput}
						/>
					</label>
					<div class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
						<button
							class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 sm:w-auto"
							disabled={busy || !nsecInput}
							onclick={doLoginNsec}
						>
							<Icon name="log-in" size={12} />{t('auth.signIn')}
						</button>
						<button
							class="btn-ghost flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm sm:w-auto"
							onclick={() => (showSecret = !showSecret)}
						>
							<Icon name={showSecret ? 'eye-off' : 'eye'} size={12} />
							{showSecret ? t('auth.hide') : t('auth.show')}
						</button>
					</div>
				</div>
			{:else if tab === 'npub'}
				<div>
					<label class="block">
						<span class="text-muted-2 mb-1 block text-[11px]">{t('sec.pubField')}</span>
						<span class="text-muted-2 block text-[10px]">{t('sec.pubRo')}</span>
						<input
							class="input-glass w-full rounded-lg px-3 py-2 font-mono"
							placeholder="npub1…"
							bind:value={npubInput}
						/>
					</label>
					<button
						class="btn-accent mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 sm:w-auto"
						disabled={busy || !npubInput}
						onclick={doLoginNpub}
					>
						<Icon name="eye" size={12} />{t('account.publicProfile')}
					</button>
				</div>
			{:else}
				<div>
					<div class="mb-4 flex items-center gap-3">
						<Icon name="sparkles" size={20} class="text-accent" />
						<div>
							<div class="font-semibold">{t('auth.generateNew')}</div>
							<div class="text-muted text-xs">{t('auth.generateDesc')}</div>
						</div>
					</div>
					{#if !generated}
						<button
							class="btn-accent flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold sm:w-auto"
							onclick={doGenerate}
						>
							<Icon name="plus" size={12} />{t('sec.generateKeypair')}
						</button>
					{:else}
						<div class="space-y-4">
							<GlassCard
								class="p-4"
								style="background: linear-gradient(135deg, rgba(248,113,113,0.10), transparent)"
							>
								<div class="flex items-start gap-2 text-sm">
									<Icon name="shield-alert" size={14} class="text-negative mt-0.5" />
									<span>{t('auth.backupWarn')}</span>
								</div>
							</GlassCard>
							<label class="block">
								<span class="text-muted-2 mb-1 block text-[11px]">{t('auth.pubShare')}</span>
								<div class="flex gap-2">
									<input
										class="input-glass w-full rounded-lg px-3 py-2 font-mono"
										readonly
										value={generated.npub}
									/>
									<button
										class="btn-ghost rounded-lg px-3"
										onclick={() => copy(generated!.npub, 'npub')}
									>
										<Icon name={copied === 'npub' ? 'check' : 'copy'} size={14} />
									</button>
								</div>
							</label>
							<label class="block">
								<span class="text-muted-2 mb-1 block text-[11px]">{t('auth.nsecSecret')}</span>
								<div class="flex gap-2">
									<input
										class="input-glass w-full rounded-lg px-3 py-2 font-mono"
										type={showSecret ? 'text' : 'password'}
										readonly
										value={generated.nsec}
									/>
									<button
										class="btn-ghost rounded-lg px-3"
										onclick={() => (showSecret = !showSecret)}
									>
										<Icon name={showSecret ? 'eye-off' : 'eye'} size={14} />
									</button>
									<button
										class="btn-ghost rounded-lg px-3"
										onclick={() => copy(generated!.nsec, 'nsec')}
									>
										<Icon name={copied === 'nsec' ? 'check' : 'copy'} size={14} />
									</button>
								</div>
							</label>
						</div>
					{/if}
				</div>
			{/if}
		</GlassCard>
	{/if}
</SettingsSection>
