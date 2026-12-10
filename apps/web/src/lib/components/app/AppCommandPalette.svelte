<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { goto } from '$app/navigation';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { nav } from '$lib/stores/nav.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let query = $state('');

	function go(to: string) {
		ui.cmdkOpen = false;
		goto(to);
	}

	interface CmdItem {
		label: string;
		suffix?: string;
		icon: string;
		to: string;
	}

	const groups = $derived.by(() => {
		const navItems: CmdItem[] = [];
		for (const g of nav.groups)
			for (const l of g.links) navItems.push({ label: t(l.label), icon: l.icon, to: l.to });

		const records: CmdItem[] = [];
		for (const p of garden.state.plots)
			records.push({ label: p.name, suffix: 'Plot', icon: 'map-pin', to: '/land' });
		for (const c of garden.state.crops)
			records.push({ label: c.name, suffix: 'Crop', icon: 'wheat', to: '/crops' });
		for (const a of garden.state.assets)
			records.push({ label: a.name, suffix: 'Asset', icon: 'tractor', to: '/assets' });
		for (const task of garden.state.tasks.slice(0, 12))
			records.push({ label: task.title, suffix: 'Task', icon: 'list-checks', to: '/tasks' });

		const actions: CmdItem[] = [
			{ label: 'Add planting', icon: 'sprout', to: '/plantings' },
			{ label: 'Record harvest', icon: 'shopping-basket', to: '/harvest' },
			{ label: 'Add task', icon: 'plus', to: '/tasks' },
			{ label: 'Add space', icon: 'map-pinned', to: '/land' },
			{ label: 'Add finance', icon: 'banknote', to: '/finance' },
			{ label: 'Add asset', icon: 'tractor', to: '/assets' },
			{ label: 'Open settings', icon: 'settings', to: '/settings' }
		];
		if (!settings.isLoggedIn) {
			actions.unshift(
				{ label: 'Sign in', icon: 'log-in', to: '/login' },
				{ label: 'Create identity', icon: 'user-plus', to: '/register' }
			);
		}

		const q = query.trim().toLowerCase();
		const filter = (arr: CmdItem[]) =>
			q ? arr.filter((i) => i.label.toLowerCase().includes(q)) : arr;

		return [
			{ id: 'nav', label: 'Navigation', items: filter(navItems) },
			{ id: 'actions', label: 'Actions', items: filter(actions) },
			{ id: 'records', label: 'Records', items: filter(records) }
		].filter((g) => g.items.length);
	});

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') ui.cmdkOpen = false;
	}
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && (ui.cmdkOpen = false)} />

{#if ui.cmdkOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="overlay-backdrop fixed inset-0 z-50 flex items-start justify-center p-4 pt-[10vh]"
		transition:fade={{ duration: 160 }}
		onclick={() => (ui.cmdkOpen = false)}
	>
		<div
			class="overlay-panel w-full max-w-2xl overflow-hidden rounded-3xl"
			transition:scale={{ start: 0.96, duration: 180, easing: cubicOut }}
			role="dialog"
			aria-modal="true"
			aria-label="Command palette"
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={onKeydown}
		>
			<div class="border-app flex items-center gap-3 border-b px-5 py-4">
				<Icon name="search" size={16} class="text-muted-2" />
				<input
					bind:value={query}
					placeholder="Search…"
					class="text-fg placeholder:text-muted-2 flex-1 bg-transparent text-base outline-none"
				/>
				<kbd class="bg-surface-2 text-muted rounded px-1.5 py-0.5 font-mono text-[10px]">ESC</kbd>
			</div>
			<div class="max-h-80 overflow-y-auto p-2">
				{#each groups as group (group.id)}
					<div class="text-muted-2 px-3 py-2 text-[10px] font-semibold tracking-[0.15em] uppercase">
						{group.label}
					</div>
					{#each group.items as item (item.label + item.to)}
						<button
							class="hover:bg-surface flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition"
							onclick={() => go(item.to)}
						>
							<Icon name={item.icon} size={14} class="text-muted shrink-0" />
							<span class="flex-1 truncate">{item.label}</span>
							{#if item.suffix}
								<span class="text-muted-2 text-[10px]">{item.suffix}</span>
							{/if}
						</button>
					{/each}
				{/each}
				{#if !groups.length}
					<div class="text-muted-2 py-10 text-center text-sm">No results</div>
				{/if}
			</div>
		</div>
	</div>
{/if}
