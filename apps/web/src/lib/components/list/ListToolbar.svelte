<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import type { SortOption } from '$lib/utils/list.svelte';
	import { cn } from '$lib/utils';

	let {
		search = $bindable(''),
		sortKey = $bindable(''),
		sortDir = $bindable('asc'),
		viewMode = $bindable<'grid' | 'table'>('grid'),
		sortItems = [],
		searchPlaceholder = 'Search…',
		embedded = false,
		applySort,
		setViewMode,
		delay = 0,
		class: className,
		children
	}: {
		search?: string;
		sortKey?: string;
		sortDir?: 'asc' | 'desc';
		viewMode?: 'grid' | 'table';
		sortItems?: SortOption<any>[];
		searchPlaceholder?: string;
		embedded?: boolean;
		applySort?: (key: string) => void;
		setViewMode?: (mode: 'grid' | 'table') => void;
		delay?: number;
		class?: string;
		children?: import('svelte').Snippet;
	} = $props();
</script>

<div
	class={cn(
		'fade-up flex flex-wrap items-center gap-2.5',
		embedded ? 'list-toolbar-embedded' : '',
		className
	)}
	style={delay ? `--motion-delay: ${delay}s` : undefined}
>
	<div class="relative min-w-[200px] flex-1">
		<Icon name="search" size={14} class="text-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2" />
		<input
			bind:value={search}
			placeholder={searchPlaceholder}
			class="w-full rounded-full border border-[var(--border)] bg-[var(--surface-2)] py-2 pr-4 pl-9 text-sm text-[var(--fg)] outline-none transition placeholder:text-[var(--muted-2)] focus:border-[var(--accent)]"
		/>
	</div>
	<div class="ml-auto flex flex-wrap items-center gap-2">
		{@render children?.()}
		{#if sortItems.length > 1}
			<div class="relative">
				<select
					bind:value={sortKey}
					class="appearance-none rounded-full border border-[var(--border)] bg-[var(--surface-2)] py-2 pr-8 pl-3.5 text-xs font-semibold text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
					onchange={(e) => applySort?.((e.currentTarget as HTMLSelectElement).value)}
				>
					{#each sortItems as opt (opt.key)}
						<option value={opt.key}>{opt.label}</option>
					{/each}
				</select>
				<Icon
					name="chevron-down"
					size={12}
					class="text-muted pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2"
				/>
			</div>
		{/if}
		<button
			type="button"
			class="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] transition hover:border-[var(--accent)]"
			title={sortDir === 'asc' ? 'Ascending' : 'Descending'}
			onclick={() => applySort?.(sortKey)}
		>
			<Icon
				name={sortDir === 'asc' ? 'arrow-up-narrow-wide' : 'arrow-down-narrow-wide'}
				size={14}
			/>
		</button>
		{#if setViewMode}
			<div class="flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
				<button
					type="button"
					class={cn(
						'flex h-8 w-8 items-center justify-center rounded-full transition',
						viewMode === 'grid'
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'text-[var(--muted)] hover:text-[var(--fg)]'
					)}
					title="Grid view"
					onclick={() => setViewMode('grid')}
				>
					<Icon name="layout-grid" size={14} />
				</button>
				<button
					type="button"
					class={cn(
						'flex h-8 w-8 items-center justify-center rounded-full transition',
						viewMode === 'table'
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'text-[var(--muted)] hover:text-[var(--fg)]'
					)}
					title="Table view"
					onclick={() => setViewMode('table')}
				>
					<Icon name="table" size={14} />
				</button>
			</div>
		{/if}
	</div>
</div>
