<script lang="ts">
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';
	import AppLogo from './AppLogo.svelte';
	import { nav } from '$lib/stores/nav.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import { cn } from '$lib/utils';

	/** Sidebar inner content (logo + nav + mode card). Shared by desktop + mobile. */
	let { onNavigate }: { onNavigate?: () => void } = $props();

	const taskCount = $derived(garden.pendingTasks.length);
	const stockCount = $derived(garden.lowStockItems.length);
	const maintCount = $derived(garden.assetsInMaintenance.length);

	function badgeValue(b?: 'tasks' | 'stock' | 'maintenance'): number {
		if (b === 'tasks') return taskCount;
		if (b === 'stock') return stockCount;
		if (b === 'maintenance') return maintCount;
		return 0;
	}
</script>

<div
	class="flex h-full min-h-0 flex-col overflow-hidden px-[var(--sidebar-padding-x)] py-[var(--sidebar-padding-y)]"
>
	<div class="mb-8 px-2">
		<a href="/" onclick={onNavigate}><AppLogo /></a>
	</div>

	<nav
		class="sidebar-nav -mx-2.5 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-2.5"
	>
		{#each nav.groups as group (group.title)}
			<div
				class="text-muted-2 mt-3 mb-2 px-3 text-[10px] font-semibold tracking-[0.15em] uppercase first:mt-0"
			>
				{t(group.title)}
			</div>
			{#each group.links as link (link.to)}
				{@const active =
					link.to === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(link.to)}
				<a
					href={link.to}
					onclick={onNavigate}
					class={cn(
						'nav-item flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
						active && 'router-link-active'
					)}
				>
					<Icon name={link.icon} size={16} class="h-4 w-4 shrink-0 text-center" />
					<span class="flex-1">{t(link.label)}</span>
					{#if link.badge && badgeValue(link.badge) > 0}
						<span
							class="text-accent rounded-md bg-[var(--accent-dim)] px-1.5 py-0.5 text-[10px] font-bold"
						>
							{badgeValue(link.badge)}
						</span>
					{/if}
				</a>
			{/each}
		{/each}
	</nav>

	<!-- Mode toggle card -->
	<div class="glass relative mt-4 overflow-hidden rounded-2xl p-4">
		<div
			class="absolute inset-0"
			style="background: linear-gradient(135deg, var(--accent-dim), transparent)"
		></div>
		<div class="relative">
			<div class="mb-2 flex items-center gap-2">
				<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)]">
					<Icon name="tractor" size={12} class="text-[var(--bg)]" />
				</div>
				<div>
					<div class="text-sm font-semibold capitalize">{nav.mode} Mode</div>
					<div class="text-muted text-[10px]">{garden.farm.location || '—'}</div>
				</div>
			</div>
			<p class="text-muted mb-3 text-[11px] leading-relaxed">
				{nav.mode === 'farm'
					? 'Full operations, labor & finance enabled.'
					: 'Simplified for home gardens.'}
			</p>
			<button
				class="btn-ghost flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold"
				onclick={() => nav.toggleMode()}
			>
				<Icon name="arrow-left-right" size={10} />
				Switch to {nav.mode === 'farm' ? 'Garden' : 'Farm'}
			</button>
		</div>
	</div>
</div>
