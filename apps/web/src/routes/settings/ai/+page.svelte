<script lang="ts">
	import { untrack } from 'svelte';
	import { browser } from '$app/environment';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import SettingsSection from '$lib/components/settings/SettingsSection.svelte';
	import {
		settings,
		type AiDomainWritePermissions,
		type AiPolicyPreset,
		type AiPrivacyScopes,
		type BdgoTier,
		type CustomAiProvider
	} from '$lib/stores/settings.svelte';
	import {
		aiSecrets,
		CUSTOM_PROVIDER_LIST,
		CUSTOM_PROVIDER_PRESETS,
		type SecretStoragePolicy
	} from '$lib/stores/ai-secrets.svelte';
	import { aiAssistant, type ConnectionTestResult } from '$lib/stores/ai-assistant.svelte';
	import { bdgoAi } from '$lib/stores/bdgo-ai-client.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let showKey = $state(false);
	let testing = $state(false);
	let testResult = $state<ConnectionTestResult | null>(null);
	let auditOpen = $state(false);
	let showBdgoAdvanced = $state(false);
	let keyDraft = $state('');

	const ai = $derived(settings.value.ai);
	const currentPreset = $derived(CUSTOM_PROVIDER_PRESETS[ai.custom.provider]);
	const hasSavedKey = $derived(aiSecrets.hasKey(ai.custom.provider));

	// Sync keyDraft from device-local aiSecrets whenever provider changes
	$effect(() => {
		if (!browser) return;
		const policy = ai.custom.storagePolicy;
		const enabled = ai.enabled;
		const mode = ai.mode;
		const loggedIn = settings.isLoggedIn;
		untrack(() => {
			aiSecrets.load(policy);
			aiAssistant.loadAuditLog();
			if (enabled && mode === 'bdgo' && loggedIn) {
				void bdgoAi.autoConnect();
			}
		});
	});

	$effect(() => {
		keyDraft = aiSecrets.getKey(ai.custom.provider);
	});

	const privacyScopes: {
		key: keyof AiPrivacyScopes;
		label: string;
		desc: string;
		icon: string;
	}[] = [
		{
			key: 'sharePlotsAndCrops',
			label: 'Plots, Crops & Plantings',
			desc: 'Bed names, crop varieties, active growth stages & open tasks',
			icon: 'sprout'
		},
		{
			key: 'shareHarvests',
			label: 'Harvest Yields & Lots',
			desc: 'Recorded harvest quantities, dates, grades & traceable lots',
			icon: 'shopping-basket'
		},
		{
			key: 'shareAgronomy',
			label: 'Agronomy, Pests & Irrigation',
			desc: 'Pest sightings, PHI/REI treatment locks, irrigation & soil tests',
			icon: 'bug'
		},
		{
			key: 'shareLivestock',
			label: 'Livestock & Herds',
			desc: 'Flock/herd counts, health & withdrawal status',
			icon: 'egg'
		},
		{
			key: 'shareFinance',
			label: 'Finance & Inventory',
			desc: 'Income, expense totals, net profit & stock levels',
			icon: 'banknote'
		},
		{
			key: 'shareSalesCustomers',
			label: 'Sales, POS & Customers',
			desc: 'SKUs, orders, CSA plans, buyers & co-op members (no raw PII)',
			icon: 'store'
		},
		{
			key: 'shareCrewCompliance',
			label: 'Crew, IoT & Compliance',
			desc: 'Worker directory, labor logs, sensor readings & certifications',
			icon: 'shield-check'
		}
	];

	const domainWriteItems: {
		key: keyof AiDomainWritePermissions;
		label: string;
		desc: string;
		icon: string;
	}[] = [
		{
			key: 'tasksAndPlanning',
			label: 'Tasks, Plots & Crops',
			desc: 'Draft tasks, create beds/plots & add crop varieties',
			icon: 'list-todo'
		},
		{
			key: 'agronomyAndPests',
			label: 'Agronomy, Pests & Soil',
			desc: 'Log pest sightings, PHI/REI treatments, watering & soil tests',
			icon: 'bug'
		},
		{
			key: 'harvestAndInventory',
			label: 'Harvests & Inventory',
			desc: 'Record harvests & add inventory stock items',
			icon: 'shopping-basket'
		},
		{
			key: 'livestockAndPlf',
			label: 'Livestock & Health',
			desc: 'Log vaccinations, vet treatments & herd health checks',
			icon: 'egg'
		},
		{
			key: 'financeAndSales',
			label: 'Finance, Sales & CRM',
			desc: 'Record income/expenses, add buyers & log market quotes',
			icon: 'banknote'
		},
		{
			key: 'crewAndCompliance',
			label: 'Crew, IoT & Compliance',
			desc: 'Log labor hours, sensor readings & GAP audit checks',
			icon: 'shield-check'
		}
	];

	const policyPresets: {
		id: Exclude<AiPolicyPreset, 'custom'>;
		label: string;
		desc: string;
		icon: string;
	}[] = [
		{
			id: 'read_only',
			label: 'Read-Only Advisor',
			desc: 'Answers questions from enabled scopes; zero write proposals',
			icon: 'eye'
		},
		{
			id: 'copilot_approved',
			label: 'Standard Copilot',
			desc: 'Core garden/sales proposals with approval cards (Recommended)',
			icon: 'sparkles'
		},
		{
			id: 'full_access_approved',
			label: 'Full App Access',
			desc: 'All 7 read scopes + all 6 write domains + navigation (Approval-gated)',
			icon: 'shield-check'
		}
	];

	function handleSelectProvider(provider: CustomAiProvider) {
		const preset = CUSTOM_PROVIDER_PRESETS[provider];
		settings.setAiCustom({
			provider,
			baseUrl: preset.defaultBaseUrl,
			model: preset.defaultModel
		});
		keyDraft = aiSecrets.getKey(provider);
		testResult = null;
	}

	function handleSaveKey() {
		aiSecrets.setKey(ai.custom.provider, keyDraft, ai.custom.storagePolicy);
		testResult = null;
		ui.toast({
			title: keyDraft.trim()
				? `Saved ${currentPreset.label} key locally (${ai.custom.storagePolicy === 'session' ? 'this session' : 'this device'})`
				: `Cleared ${currentPreset.label} key`
		});
	}

	function handleClearKey() {
		keyDraft = '';
		aiSecrets.clearKey(ai.custom.provider, ai.custom.storagePolicy);
		testResult = null;
		ui.toast({ title: `Removed ${currentPreset.label} API key from this device` });
	}

	function handleStoragePolicyChange(policy: SecretStoragePolicy) {
		aiSecrets.migratePolicy(policy);
		settings.setAiCustom({ storagePolicy: policy });
		ui.toast({
			title:
				policy === 'session'
					? 'API keys now clear automatically when tab closes'
					: 'API keys saved locally on this device only'
		});
	}

	async function runTestConnection() {
		testing = true;
		testResult = null;
		try {
			// Ensure any typed key is saved to device-local store before testing
			if (ai.mode === 'custom' && keyDraft !== aiSecrets.getKey(ai.custom.provider)) {
				aiSecrets.setKey(ai.custom.provider, keyDraft, ai.custom.storagePolicy);
			}
			testResult = await aiAssistant.testConnection();
		} finally {
			testing = false;
		}
	}

	function formatAuditTime(iso: string): string {
		try {
			return new Date(iso).toLocaleString(undefined, {
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return iso;
		}
	}

	const tiers: { id: BdgoTier; label: string; hint: string }[] = [
		{ id: 'fast', label: 'Fast', hint: 'Quick answers & daily tasks' },
		{ id: 'balanced', label: 'Balanced', hint: 'Crop planning & summaries' },
		{ id: 'reasoning', label: 'Reasoning', hint: 'Deep agronomy & P&L analysis' }
	];
</script>

<SettingsSection
	icon="sparkles"
	title={t('settings.ai')}
	description="Zero-retention GardenOS AI or your own BYOK key, with privacy scopes & approval gates."
>
<div class="space-y-4">
	<!-- Master Toggle + Privacy Status Strip -->
	<GlassCard class="space-y-4 p-5">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div class="flex items-start gap-3">
				<div
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-400"
				>
					<Icon name="sparkles" size={20} />
				</div>
				<div>
					<h2 class="text-base font-semibold text-[var(--fg)]">AI Assistant &amp; Privacy</h2>
					<p class="text-muted mt-0.5 text-xs">
						Private farm copilot that reads only the scopes you allow and never changes your farm
						without your approval.
					</p>
				</div>
			</div>

			<div class="flex items-center gap-2.5">
				<span class="text-xs font-medium text-[var(--fg)]">
					{ai.enabled ? 'Enabled' : 'Disabled'}
				</span>
				<Toggle
					checked={ai.enabled}
					ariaLabel="Enable AI Assistant"
					onToggle={(next) => settings.setAi({ enabled: next })}
				/>
			</div>
		</div>

		<!-- Privacy Status Strip -->
		<div class="flex flex-wrap gap-2">
			{#if ai.mode === 'bdgo'}
				<span
					class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium {ai
						.bdgo.zeroRetention
						? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
						: 'border-amber-500/30 bg-amber-500/10 text-amber-400'}"
				>
					<Icon name="shield-check" size={13} />
					{ai.bdgo.zeroRetention ? 'Zero Retention ON' : 'Zero Retention OFF'}
				</span>
			{:else}
				<span
					class="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-400"
				>
					<Icon name="key-round" size={13} />
					BYOK Direct ({currentPreset.label})
				</span>
			{/if}

			<span
				class="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400"
			>
				<Icon name="lock" size={13} />
				API Keys Device-Local Only
			</span>

			<span
				class="inline-flex items-center gap-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-medium text-purple-400"
			>
				<Icon name="check-circle-2" size={13} />
				Human Approval Required
			</span>

			{#if ai.enabled}
				<button
					type="button"
					onclick={() => aiAssistant.toggleDrawer(true)}
					class="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
				>
					<Icon name="message-square" size={12} />
					Open Copilot
				</button>
			{/if}
		</div>
	</GlassCard>

	<!-- Provider Mode Picker (2-Card Radio Group) -->
	<GlassCard class="space-y-4 p-5">
		<div>
			<h3 class="text-sm font-semibold text-[var(--fg)]">1. Choose Your AI Provider</h3>
			<p class="text-muted text-xs">
				Switch freely between the zero-setup GardenOS AI service or your own API key / local Ollama.
			</p>
		</div>

		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<!-- Option 1: Built-in GardenOS AI (bdgo) -->
			<button
				type="button"
				onclick={() => {
					settings.setAi({ mode: 'bdgo' });
					testResult = null;
				}}
				class="flex flex-col gap-1.5 rounded-2xl border p-4 text-left transition {ai.mode === 'bdgo'
					? 'border-[var(--accent)] bg-[var(--accent-dim)]/50'
					: 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-bright)]'}"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-sm font-semibold text-[var(--fg)]">
						Option 1: Built-in GardenOS AI
					</span>
					<span
						class="rounded-full px-2 py-0.5 text-[10px] font-semibold {ai.mode === 'bdgo'
							? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
							: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
					>
						Recommended
					</span>
				</div>
				<p class="text-muted text-xs leading-relaxed">
					No API key needed. Uses <code class="text-[11px]">bdgo-ai-service</code> with
					<code class="text-[11px]">X-App-Id: gardenos</code>, automatic fallback, and Zero
					Retention ON by default.
				</p>
			</button>

			<!-- Option 2: Custom Provider (BYOK) -->
			<button
				type="button"
				onclick={() => {
					settings.setAi({ mode: 'custom' });
					testResult = null;
				}}
				class="flex flex-col gap-1.5 rounded-2xl border p-4 text-left transition {ai.mode ===
				'custom'
					? 'border-[var(--accent)] bg-[var(--accent-dim)]/50'
					: 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-bright)]'}"
			>
				<div class="flex items-center justify-between gap-2">
					<span class="text-sm font-semibold text-[var(--fg)]">
						Option 2: Custom Provider (BYOK)
					</span>
					<span
						class="rounded-full px-2 py-0.5 text-[10px] font-semibold {ai.mode === 'custom'
							? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
							: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
					>
						Own Key / Local
					</span>
				</div>
				<p class="text-muted text-xs leading-relaxed">
					Connect directly to OpenAI, Anthropic Claude, Google Gemini, OpenRouter, or offline Local
					Ollama. Keys never leave this device.
				</p>
			</button>
		</div>

		<!-- Active Mode Configuration Form -->
		{#if ai.mode === 'bdgo'}
			<div class="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
				<!-- Live Auto-Connect Status & Connect / Disconnect Buttons -->
				<div
					class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5"
				>
					<div class="flex min-w-0 items-center gap-2.5">
						<span
							class="h-2.5 w-2.5 shrink-0 rounded-full {bdgoAi.status === 'connected'
								? 'bg-emerald-400'
								: bdgoAi.status === 'connecting'
									? 'animate-pulse bg-amber-400'
									: bdgoAi.status === 'auth-required'
										? 'bg-amber-400'
										: 'bg-[var(--muted)]'}"
						></span>
						<div class="min-w-0 text-xs">
							<div class="font-semibold text-[var(--fg)]">
								{bdgoAi.status === 'connected'
									? 'Connected to bdgo-ai-service'
									: bdgoAi.status === 'connecting'
										? 'Connecting to bdgo-ai-service…'
										: bdgoAi.status === 'auth-required'
											? 'Nostr Sign-In Required'
											: 'Not Connected (Offline Assistant Active)'}
							</div>
							<div class="text-muted truncate text-[11px]">
								{#if bdgoAi.status === 'connected'}
									{bdgoAi.models.length} models available{bdgoAi.balanceUnits !== null
										? ` · ${Number(bdgoAi.balanceUnits).toLocaleString()} credits`
										: ''}{bdgoAi.freeTier && typeof bdgoAi.freeTier.remaining === 'number'
										? ` · ${bdgoAi.freeTier.remaining}/${bdgoAi.freeTier.limit ?? 2} free today`
										: ''}
								{:else if bdgoAi.lastError}
									{bdgoAi.lastError}
								{:else}
									Click Connect to authenticate with your Nostr key
								{/if}
							</div>
						</div>
					</div>

					<div class="flex flex-wrap items-center gap-2">
						{#if bdgoAi.status === 'connected'}
							<button
								type="button"
								onclick={() => bdgoAi.openTopup()}
								class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]"
							>
								<Icon name="zap" size={13} />
								Top Up Credits
							</button>
						{/if}
						<button
							type="button"
							disabled={bdgoAi.status === 'connecting'}
							onclick={async () => {
								const ok = await bdgoAi.autoConnect(true);
								ui.toast({
									title: ok
										? 'Connected to bdgo-ai-service'
										: (bdgoAi.lastError ?? 'Could not connect to bdgo-ai-service')
								});
							}}
							class="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-50"
						>
							<Icon
								name={bdgoAi.status === 'connecting' ? 'loader-2' : 'plug-zap'}
								size={13}
								class={bdgoAi.status === 'connecting' ? 'animate-spin' : ''}
							/>
							{bdgoAi.status === 'connected' ? 'Reconnect' : 'Connect'}
						</button>
						{#if bdgoAi.status === 'connected' || bdgoAi.session}
							<button
								type="button"
								onclick={() => {
									bdgoAi.disconnect();
									ui.toast({ title: 'Disconnected from bdgo-ai-service' });
								}}
								class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:border-red-500/40 hover:text-red-400"
							>
								Disconnect
							</button>
						{/if}
					</div>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="text-xs">
						<span class="text-muted">Nostr Identity:</span>
						<span class="ml-1 font-mono font-medium text-[var(--fg)]">
							{settings.isLoggedIn
								? `${settings.npub.slice(0, 14)}…${settings.npub.slice(-6)}`
								: 'Guest mode (offline local assistant ready)'}
						</span>
					</div>
					<span class="text-muted rounded-md bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px]">
						X-App-Id: gardenos
					</span>
				</div>

				<!-- Logical Tier Picker -->
				<div class="space-y-1.5">
					<div class="text-xs font-medium text-[var(--fg)]">Model Tier</div>
					<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
						{#each tiers as tier (tier.id)}
							<button
								type="button"
								onclick={() => settings.setAiBdgo({ tier: tier.id })}
								class="rounded-xl border px-3 py-2 text-left transition {ai.bdgo.tier === tier.id
									? 'border-[var(--accent)] bg-[var(--accent-dim)]/50'
									: 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-bright)]'}"
							>
								<div class="text-xs font-semibold text-[var(--fg)]">{tier.label}</div>
								<div class="text-muted text-[11px]">{tier.hint}</div>
							</button>
						{/each}
					</div>
				</div>

				<!-- Zero Retention Toggle -->
				<div
					class="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
				>
					<div>
						<div class="text-xs font-semibold text-[var(--fg)]">Zero Retention Mode</div>
						<div class="text-muted text-[11px]">
							Sends <code class="text-[10px]">zeroRetention: true</code> so prompts &amp; replies are
							never logged on the AI server.
						</div>
					</div>
					<Toggle
						checked={ai.bdgo.zeroRetention}
						ariaLabel="Zero Retention Mode"
						onToggle={(next) => settings.setAiBdgo({ zeroRetention: next })}
					/>
				</div>

				<!-- Collapsible Advanced: Service URL & Workspace ID -->
				<div class="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
					<button
						type="button"
						onclick={() => (showBdgoAdvanced = !showBdgoAdvanced)}
						class="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)]"
					>
						<span>Advanced (Service Base URL &amp; Workspace ID)</span>
						<Icon name={showBdgoAdvanced ? 'chevron-up' : 'chevron-down'} size={14} />
					</button>
					{#if showBdgoAdvanced}
						<div class="grid grid-cols-1 gap-3 border-t border-[var(--border)] p-3 sm:grid-cols-2">
							<label class="space-y-1">
								<span class="text-xs font-medium text-[var(--fg)]">Service Base URL</span>
								<input
									type="url"
									value={ai.bdgo.baseUrl}
									oninput={(e) => settings.setAiBdgo({ baseUrl: e.currentTarget.value })}
									placeholder="https://ai.bitdigo.com"
									class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
								/>
							</label>
							<label class="space-y-1">
								<span class="text-xs font-medium text-[var(--fg)]">
									Workspace ID <span class="text-muted font-normal">(optional)</span>
								</span>
								<input
									type="text"
									value={ai.bdgo.workspaceId ?? ''}
									oninput={(e) =>
										settings.setAiBdgo({ workspaceId: e.currentTarget.value || undefined })}
									placeholder="Commercial / Enterprise farm ID"
									class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
								/>
							</label>
						</div>
					{/if}
				</div>
			</div>
		{:else}
			<div class="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
				<!-- Provider Preset Selector -->
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<label class="space-y-1">
						<span class="text-xs font-medium text-[var(--fg)]">Provider Preset</span>
						<select
							value={ai.custom.provider}
							onchange={(e) => handleSelectProvider(e.currentTarget.value as CustomAiProvider)}
							class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
						>
							{#each CUSTOM_PROVIDER_LIST as preset (preset.id)}
								<option value={preset.id}>{preset.label}</option>
							{/each}
						</select>
						<p class="text-muted text-[11px]">{currentPreset.note}</p>
					</label>

					<div class="space-y-1">
						<span class="text-xs font-medium text-[var(--fg)]">Key Storage Policy</span>
						<div class="grid grid-cols-2 gap-2">
							<button
								type="button"
								onclick={() => handleStoragePolicyChange('local')}
								class="rounded-xl border px-2.5 py-2 text-xs font-medium transition {ai.custom
									.storagePolicy === 'local'
									? 'border-[var(--accent)] bg-[var(--accent-dim)]/50 text-[var(--fg)]'
									: 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'}"
							>
								This device
							</button>
							<button
								type="button"
								onclick={() => handleStoragePolicyChange('session')}
								class="rounded-xl border px-2.5 py-2 text-xs font-medium transition {ai.custom
									.storagePolicy === 'session'
									? 'border-[var(--accent)] bg-[var(--accent-dim)]/50 text-[var(--fg)]'
									: 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'}"
							>
								This session only
							</button>
						</div>
						<p class="text-muted text-[11px]">
							Stored ONLY in <code class="text-[10px]">gardenos:ai-secrets</code> — never synced to
							Nostr.
						</p>
					</div>
				</div>

				<!-- API Key Input (Device-Local Only) -->
				<div class="space-y-1.5">
					<div class="flex items-center justify-between">
						<label for="ai-byok-key" class="text-xs font-medium text-[var(--fg)]">
							API Key ({currentPreset.label})
						</label>
						<span class="text-[11px] {hasSavedKey ? 'text-emerald-400' : 'text-muted'}">
							{hasSavedKey ? 'Saved locally on this device' : 'Not set'}
						</span>
					</div>
					<div class="flex flex-wrap gap-2">
						<div class="relative min-w-[200px] flex-1">
							<input
								id="ai-byok-key"
								type={showKey ? 'text' : 'password'}
								bind:value={keyDraft}
								placeholder={currentPreset.keyPlaceholder}
								autocomplete="off"
								class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pr-10 pl-3 font-mono text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
							/>
							<button
								type="button"
								aria-label={showKey ? 'Hide API key' : 'Show API key'}
								onclick={() => (showKey = !showKey)}
								class="text-muted hover:text-fg absolute top-1/2 right-2.5 -translate-y-1/2"
							>
								<Icon name={showKey ? 'eye-off' : 'eye'} size={15} />
							</button>
						</div>
						<button
							type="button"
							onclick={handleSaveKey}
							class="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
						>
							Save Key
						</button>
						<button
							type="button"
							onclick={handleClearKey}
							disabled={!hasSavedKey && !keyDraft}
							class="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--fg)] transition hover:border-red-500/50 hover:text-red-400 disabled:opacity-40"
						>
							Clear Key
						</button>
					</div>
				</div>

				{#if currentPreset.corsNotice}
					<div
						class="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300"
					>
						<Icon name="alert-triangle" size={15} class="mt-0.5 shrink-0" />
						<span>{currentPreset.corsNotice}</span>
					</div>
				{/if}

				<!-- Base URL + Model -->
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<label class="space-y-1">
						<span class="text-xs font-medium text-[var(--fg)]">Base URL</span>
						<input
							type="url"
							value={ai.custom.baseUrl}
							oninput={(e) => settings.setAiCustom({ baseUrl: e.currentTarget.value })}
							placeholder="https://api.openai.com/v1"
							class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
						/>
					</label>

					<label class="space-y-1">
						<span class="text-xs font-medium text-[var(--fg)]">Model</span>
						<input
							type="text"
							value={ai.custom.model}
							oninput={(e) => settings.setAiCustom({ model: e.currentTarget.value })}
							placeholder={currentPreset.defaultModel || 'model-id'}
							class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
						/>
					</label>
				</div>

				{#if currentPreset.suggestedModels.length > 0}
					<div class="flex flex-wrap items-center gap-1.5">
						<span class="text-muted text-[11px]">Presets:</span>
						{#each currentPreset.suggestedModels as modelId (modelId)}
							<button
								type="button"
								onclick={() => settings.setAiCustom({ model: modelId })}
								class="rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition {ai.custom
									.model === modelId
									? 'border-[var(--accent)] bg-[var(--accent-dim)]/50 text-[var(--fg)]'
									: 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]'}"
							>
								{modelId}
							</button>
						{/each}
					</div>
				{/if}

				<!-- Temperature & Max Tokens -->
				<div class="grid grid-cols-2 gap-3">
					<label class="space-y-1">
						<span class="text-xs font-medium text-[var(--fg)]">
							Temperature ({ai.custom.temperature.toFixed(1)})
						</span>
						<input
							type="range"
							min="0"
							max="1"
							step="0.1"
							value={ai.custom.temperature}
							oninput={(e) =>
								settings.setAiCustom({ temperature: Number(e.currentTarget.value) })}
							class="w-full accent-[var(--accent)]"
						/>
					</label>
					<label class="space-y-1">
						<span class="text-xs font-medium text-[var(--fg)]">Max Output Tokens</span>
						<input
							type="number"
							min="256"
							max="8192"
							step="256"
							value={ai.custom.maxOutputTokens}
							oninput={(e) =>
								settings.setAiCustom({
									maxOutputTokens: Math.max(256, Number(e.currentTarget.value) || 2048)
								})}
							class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
						/>
					</label>
				</div>
			</div>
		{/if}

		<!-- Test Connection Bar (Custom BYOK only; bdgo uses Connect/Reconnect above) -->
		{#if ai.mode === 'custom'}
			<div class="flex flex-wrap items-center gap-3">
				<button
					type="button"
					onclick={runTestConnection}
					disabled={testing}
					class="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--fg)] transition hover:border-[var(--accent)] disabled:opacity-50"
				>
					<Icon name={testing ? 'loader-2' : 'plug-zap'} size={14} class={testing ? 'animate-spin' : ''} />
					{testing ? 'Testing connection…' : 'Test Connection'}
				</button>

				{#if testResult}
					<div
						class="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs {testResult.ok
							? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
							: 'border-red-500/30 bg-red-500/10 text-red-400'}"
					>
						<Icon name={testResult.ok ? 'check-circle-2' : 'alert-circle'} size={14} />
						<span>{testResult.message}</span>
					</div>
				{/if}
			</div>
		{/if}
	</GlassCard>

	<!-- Data Privacy Scope Toggles -->
	<GlassCard class="space-y-4 p-5">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h3 class="text-sm font-semibold text-[var(--fg)]">2. Farm Data Privacy &amp; Policy Presets</h3>
				<p class="text-muted text-xs">
					Pick a quick access preset or customize exactly which farm sections the AI can read.
				</p>
			</div>
			<span
				class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]"
			>
				Policy: {ai.policy.preset.replace(/_/g, ' ')}
			</span>
		</div>

		<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
			{#each policyPresets as p (p.id)}
				{@const active = ai.policy.preset === p.id}
				<button
					type="button"
					onclick={() => {
						settings.applyAiPolicyPreset(p.id);
						ui.toast({ title: `Applied AI Policy: ${p.label}` });
					}}
					class="rounded-2xl border p-3 text-left transition {active
						? 'border-[var(--accent)] bg-[var(--accent-dim)]'
						: 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/40'}"
				>
					<div class="flex items-center gap-2">
						<Icon name={p.icon} size={14} class={active ? 'text-accent' : 'text-muted'} />
						<span class="text-xs font-semibold text-[var(--fg)]">{p.label}</span>
					</div>
					<p class="text-muted mt-1 text-[11px] leading-snug">{p.desc}</p>
				</button>
			{/each}
		</div>

		<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
			{#each privacyScopes as scope (scope.key)}
				{@const allowed = ai.privacy[scope.key]}
				<div
					class="flex items-center justify-between gap-3 rounded-2xl border p-3 transition {allowed
						? 'border-[var(--accent)]/40 bg-[var(--accent-dim)]/30'
						: 'border-[var(--border)] bg-[var(--surface)]'}"
				>
					<div class="flex min-w-0 items-center gap-3">
						<div
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl {allowed
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
						>
							<Icon name={scope.icon} size={15} />
						</div>
						<div class="min-w-0">
							<div class="truncate text-xs font-semibold text-[var(--fg)]">{scope.label}</div>
							<div class="text-muted truncate text-[11px]">{scope.desc}</div>
						</div>
					</div>
					<Toggle
						checked={allowed}
						ariaLabel={`Share ${scope.label} with AI`}
						onToggle={(next) => settings.setAiPrivacy({ [scope.key]: next })}
					/>
				</div>
			{/each}
		</div>
	</GlassCard>

	<!-- App Control & Domain Write Policies -->
	<GlassCard class="space-y-4 p-5">
		<div>
			<h3 class="text-sm font-semibold text-[var(--fg)]">3. App Control &amp; Domain Write Policies</h3>
			<p class="text-muted text-xs">
				Control which modules the AI can open or propose changes for. Disabled domains are blocked
				automatically even if requested.
			</p>
		</div>

		<div
			class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"
		>
			<div class="flex items-center gap-3">
				<div
					class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl {ai.policy.allowNavigation
						? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
						: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
				>
					<Icon name="compass" size={15} />
				</div>
				<div>
					<div class="text-xs font-semibold text-[var(--fg)]">Allow Page Navigation</div>
					<div class="text-muted text-[11px]">
						Let AI propose opening pages (e.g. "Open POS", "Go to Pests") with an Approve button.
					</div>
				</div>
			</div>
			<Toggle
				checked={ai.policy.allowNavigation}
				ariaLabel="Allow Page Navigation"
				onToggle={(next) => settings.setAiPolicy({ allowNavigation: next, preset: 'custom' })}
			/>
		</div>

		<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
			{#each domainWriteItems as item (item.key)}
				{@const allowed = ai.policy.domainWritePermissions[item.key]}
				<div
					class="flex items-center justify-between gap-3 rounded-2xl border p-3 transition {allowed
						? 'border-[var(--accent)]/40 bg-[var(--accent-dim)]/30'
						: 'border-[var(--border)] bg-[var(--surface)]'}"
				>
					<div class="flex min-w-0 items-center gap-3">
						<div
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl {allowed
								? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
						>
							<Icon name={item.icon} size={15} />
						</div>
						<div class="min-w-0">
							<div class="truncate text-xs font-semibold text-[var(--fg)]">{item.label}</div>
							<div class="text-muted truncate text-[11px]">{item.desc}</div>
						</div>
					</div>
					<Toggle
						checked={allowed}
						ariaLabel={`Allow AI write proposals for ${item.label}`}
						onToggle={(next) => settings.setAiDomainPermissions({ [item.key]: next })}
					/>
				</div>
			{/each}
		</div>

		<label class="block space-y-1.5">
			<span class="text-xs font-semibold text-[var(--fg)]">Custom AI Policy &amp; Guardrail Rules</span>
			<textarea
				rows="2"
				value={ai.policy.customRulesText}
				oninput={(e) => settings.setAiPolicy({ customRulesText: e.currentTarget.value })}
				placeholder="e.g. Never suggest synthetic pesticides for Plot 1; keep all prices in LAK; always remind me about PHI before harvest."
				class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
			></textarea>
			<span class="text-muted block text-[11px]">
				Injected into AI context on every prompt so the assistant obeys your farm's rules.
			</span>
		</label>
	</GlassCard>

	<!-- Approval & Safety Controls -->
	<GlassCard class="space-y-4 p-5">
		<div>
			<h3 class="text-sm font-semibold text-[var(--fg)]">4. Approval &amp; Safety Controls</h3>
			<p class="text-muted text-xs">
				All farm calculations run locally. AI can only draft proposals — you always decide before
				anything is saved.
			</p>
		</div>

		<div class="space-y-2.5">
			<div
				class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"
			>
				<div>
					<div class="text-xs font-semibold text-[var(--fg)]">Allow Local Read Tools</div>
					<div class="text-muted text-[11px]">
						Let AI summarize your enabled farm scopes locally before answering.
					</div>
				</div>
				<Toggle
					checked={ai.safety.allowLocalReadTools}
					ariaLabel="Allow Local Read Tools"
					onToggle={(next) => settings.setAiSafety({ allowLocalReadTools: next })}
				/>
			</div>

			<div
				class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"
			>
				<div>
					<div class="text-xs font-semibold text-[var(--fg)]">Allow Propose Write Tools</div>
					<div class="text-muted text-[11px]">
						Let AI draft tasks, harvests, and expenses as reviewable confirmation cards.
					</div>
				</div>
				<Toggle
					checked={ai.safety.allowProposeWriteTools}
					ariaLabel="Allow Propose Write Tools"
					onToggle={(next) => settings.setAiSafety({ allowProposeWriteTools: next })}
				/>
			</div>

			<div
				class="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3"
			>
				<div>
					<div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)]">
						<Icon name="lock" size={13} class="text-emerald-400" />
						Always Require User Approval
					</div>
					<div class="text-muted text-[11px]">
						Enforced by GardenOS architecture — AI can never auto-mutate tasks, harvests, or
						finances without your click.
					</div>
				</div>
				<span
					class="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400"
				>
					Enforced ON
				</span>
			</div>

			<div
				class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"
			>
				<div>
					<div class="text-xs font-semibold text-[var(--fg)]">Show Tool Call Details</div>
					<div class="text-muted text-[11px]">
						Display which local read tools and privacy scopes were used in each Copilot reply.
					</div>
				</div>
				<Toggle
					checked={ai.safety.showToolCallDetails}
					ariaLabel="Show Tool Call Details"
					onToggle={(next) => settings.setAiSafety({ showToolCallDetails: next })}
				/>
			</div>
		</div>

		<!-- Collapsible Recent AI Approval Audit Log -->
		<div class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50">
			<button
				type="button"
				onclick={() => (auditOpen = !auditOpen)}
				class="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
			>
				<div class="flex items-center gap-2">
					<Icon name="history" size={15} class="text-muted" />
					<span class="text-xs font-semibold text-[var(--fg)]">Recent AI Approval Audit Log</span>
					<span class="text-muted rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px]">
						{aiAssistant.auditLog.length}
					</span>
				</div>
				<Icon name={auditOpen ? 'chevron-up' : 'chevron-down'} size={15} class="text-muted" />
			</button>

			{#if auditOpen}
				<div class="border-t border-[var(--border)] p-4">
					{#if aiAssistant.auditLog.length === 0}
						<p class="text-muted text-xs">
							No AI proposals approved or rejected yet. Try asking the Copilot to draft a watering
							task or record an expense.
						</p>
					{:else}
						<div class="space-y-2">
							{#each aiAssistant.auditLog as entry (entry.id)}
								<div
									class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
								>
									<div class="min-w-0">
										<div class="flex items-center gap-2">
											<span
												class="rounded-full px-2 py-0.5 text-[10px] font-semibold {entry.decision ===
												'approved'
													? 'bg-emerald-500/15 text-emerald-400'
													: 'bg-red-500/15 text-red-400'}"
											>
												{entry.decision === 'approved' ? 'Approved' : 'Rejected'}
											</span>
											<span class="font-mono text-[11px] text-[var(--muted)]">
												{entry.command}
											</span>
										</div>
										<div class="mt-0.5 truncate text-[var(--fg)]">{entry.summary}</div>
									</div>
									<span class="text-muted shrink-0 text-[11px]">
										{formatAuditTime(entry.timestamp)}
									</span>
								</div>
							{/each}
						</div>

						<div class="mt-3 flex justify-end">
							<button
								type="button"
								onclick={() => aiAssistant.clearAuditLog()}
								class="text-muted hover:text-fg text-[11px] underline"
							>
								Clear audit log
							</button>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</GlassCard>
</div>
</SettingsSection>
