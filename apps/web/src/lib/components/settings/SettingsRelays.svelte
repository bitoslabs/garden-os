<script lang="ts">
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import SettingsSection from './SettingsSection.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';

	let newUrl = $state('');
	const status = $state<Record<string, 'connected' | 'connecting' | 'offline'>>({});

	// Seed + maintain a simulated connection status per relay URL.
	$effect(() => {
		const urls = settings.state.relays.map((r) => r.url);
		for (const u of urls) {
			if (status[u] === undefined) {
				status[u] = 'connecting';
				setTimeout(() => (status[u] = 'connected'), 800 + Math.random() * 1200);
			}
		}
		for (const k of Object.keys(status)) {
			if (!urls.includes(k)) delete status[k];
		}
	});

	const statusMeta = (key: string) => {
		const s = status[key] ?? 'offline';
		if (s === 'connected') return { label: t('sec.connected'), dot: 'var(--positive)' };
		if (s === 'connecting') return { label: t('sec.connecting'), dot: 'var(--warning)' };
		return { label: t('sec.offline'), dot: 'var(--muted-2)' };
	};

	function isWss(url: string) {
		return /^wss?:\/\/.+/i.test(url.trim());
	}
	function add() {
		if (!isWss(newUrl)) {
			ui.toast({ title: '', icon: 'alert-circle', variant: 'error' });
			return;
		}
		settings.addRelay(newUrl.trim());
		newUrl = '';
	}

	const readCount = $derived(settings.state.relays.filter((r) => r.enabled && r.read).length);
	const writeCount = $derived(settings.state.relays.filter((r) => r.enabled && r.write).length);
</script>

<SettingsSection icon="radio" title={t('sec.relaysTitle')} description={t('sec.relaysDesc')}>
	<GlassCard class="p-4 sm:p-6">
		<!-- Stats -->
		<div class="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
			<div class="bg-surface-2 rounded-xl p-2.5 sm:p-3">
				<div class="text-muted mb-1 text-[11px] sm:text-xs">{t('common.total')}</div>
				<div class="text-base font-semibold sm:text-lg">{settings.state.relays.length}</div>
			</div>
			<div class="bg-surface-2 rounded-xl p-2.5 sm:p-3">
				<div class="text-muted mb-1 text-[11px] sm:text-xs">{t('sec.relaysRead')}</div>
				<div class="text-info text-base font-semibold sm:text-lg">{readCount}</div>
			</div>
			<div class="bg-surface-2 rounded-xl p-2.5 sm:p-3">
				<div class="text-muted mb-1 text-[11px] sm:text-xs">{t('sec.relaysWrite')}</div>
				<div class="text-accent text-base font-semibold sm:text-lg">{writeCount}</div>
			</div>
		</div>

		{#if settings.state.relays.length === 0}
			<div class="text-muted-2 flex flex-col items-center gap-2 py-8 text-center text-sm">
				<Icon name="radio" size={28} class="text-muted" />
				<span>No relays configured. Add one below to start syncing.</span>
			</div>
		{:else}
			<div class="space-y-2">
				{#each settings.state.relays as r (r.url)}
					{@const meta = statusMeta(r.url)}
					<!-- wraps on small screens: url row first, controls wrap below right-aligned -->
					<div class="bg-surface-2 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-xl p-3">
						<span
							class="pulse-dot h-2.5 w-2.5 shrink-0 rounded-full"
							style={`background: ${meta.dot}`}
						></span>
						<div class="min-w-0 flex-1 basis-[55%]">
							<div class="truncate font-mono text-[13px] sm:text-sm">{r.url}</div>
							<div class="text-[11px]" style={`color: ${meta.dot}`}>{meta.label}</div>
						</div>
						<div class="ml-auto flex items-center gap-1.5">
							<button
								class="h-9 min-w-9 rounded-md px-2 text-[11px] font-bold transition {r.read
									? 'bg-accent-dim text-accent'
									: 'bg-surface text-muted-2'}"
								title={t('sec.relaysRead')}
								aria-label={t('sec.relaysRead')}
								onclick={() => settings.updateRelay(r.url, { read: !r.read })}>R</button
							>
							<button
								class="h-9 min-w-9 rounded-md px-2 text-[11px] font-bold transition {r.write
									? 'bg-accent-dim text-accent'
									: 'bg-surface text-muted-2'}"
								title={t('sec.relaysWrite')}
								aria-label={t('sec.relaysWrite')}
								onclick={() => settings.updateRelay(r.url, { write: !r.write })}>W</button
							>
							<Toggle
								checked={r.enabled}
								ariaLabel={t('common.active')}
								onToggle={(v) => settings.updateRelay(r.url, { enabled: v })}
							/>
							<button
								class="text-muted-2 hover:text-negative flex h-9 w-9 items-center justify-center rounded-md transition"
								title="Remove"
								aria-label="Remove relay"
								onclick={() => settings.removeRelay(r.url)}
							>
								<Icon name="trash-2" size={14} />
							</button>
						</div>
					</div>
				{/each}
			</div>
		{/if}

		<!-- Add relay -->
		<div class="mt-5 flex flex-col gap-2 sm:flex-row">
			<input
				class="input-glass w-full rounded-lg px-3 py-2.5 font-mono text-sm sm:flex-1"
				placeholder="wss://relay.example.com"
				bind:value={newUrl}
				onkeydown={(e) => e.key === 'Enter' && add()}
			/>
			<button
				class="btn-accent flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold sm:w-auto"
				onclick={add}
			>
				<Icon name="plus" size={14} />{t('sec.addRelay')}
			</button>
		</div>
		<p class="text-muted-2 mt-3 flex items-center gap-1.5 text-[11px]">
			<Icon name="info" size={10} /> nostr-01.yakihonne.com · nos.lol · relay.bitos.space · offchain.pub
		</p>
	</GlassCard>
</SettingsSection>
