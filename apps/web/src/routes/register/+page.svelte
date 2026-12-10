<script lang="ts">
	import { goto } from '$app/navigation';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from '$lib/components/app/AppLogo.svelte';
	import IdentityCreateFlow from '$lib/components/auth/IdentityCreateFlow.svelte';
	import { t } from '$lib/utils/i18n.svelte';
</script>

<svelte:head><title>{t('auth.createTitle')} · GardenOS</title></svelte:head>

<div class="w-full max-w-md">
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
		<h1 class="display-font mt-5 text-2xl font-bold tracking-tight">{t('auth.createTitle')}</h1>
		<p class="text-muted mt-1 text-sm">{t('auth.createSub')}</p>
	</div>

	<GlassCard class="overflow-hidden p-0">
		<div class="p-5 sm:p-7">
			<IdentityCreateFlow onBack={() => goto('/login')} />
		</div>

		<div
			class="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-4 sm:px-7"
		>
			<div class="min-w-0">
				<p class="text-[12.5px] font-semibold">{t('auth.haveAccount')}</p>
				<p class="text-muted-2 mt-0.5 text-[11px]">{t('auth.signInSub')}</p>
			</div>
			<a
				href="/login"
				class="btn-ghost flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
			>
				<Icon name="log-in" size={11} />{t('auth.signIn')}
			</a>
		</div>
	</GlassCard>

	<p class="text-muted-2 mt-4 flex items-center justify-center gap-1.5 text-center text-[11px]">
		<Icon name="shield-check" size={11} />{t('auth.keyNeverLeaves')}
	</p>
</div>
