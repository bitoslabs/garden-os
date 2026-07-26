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
		'fade-up flex flex-wrap items-center gap-2',
		embedded ? 'list-toolbar-embedded' : '',
		className
	)}
	style={delay ? `--motion-delay: ${delay}s` : undefined}
>
	<div class="relative min-w-[180px] flex-1">
		<Icon name="search" size={14} class="text-muted-2 absolute top-1/2 left-3 -translate-y-1/2" />
		<input
			bind:value={search}
			placeholder={searchPlaceholder}
			class="input-glass w-full rounded-lg py-2 pr-3 pl-9 text-sm"
		/>
	</div>
	<div class="ml-auto flex items-center gap-2">
		{@render children?.()}
		{#if sortItems.length > 1}
			<div class="relative">
				<select
					bind:value={sortKey}
					class="input-glass appearance-none rounded-lg py-2 pr-8 pl-3 text-sm"
					onchange={(e) => applySort?.((e.currentTarget as HTMLSelectElement).value)}
				>
					{#each sortItems as opt (opt.key)}
						<option value={opt.key}>{opt.label}</option>
					{/each}
				</select>
				<Icon
					name="chevron-down"
					size={12}
					class="text-muted-2 pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
				/>
			</div>
		{/if}
		<button
			class="btn-ghost flex h-9 w-9 items-center justify-center rounded-lg"
			title={sortDir === 'asc' ? 'Ascending' : 'Descending'}
			onclick={() => applySort?.(sortKey)}
		>
			<Icon
				name={sortDir === 'asc' ? 'arrow-up-narrow-wide' : 'arrow-down-narrow-wide'}
				size={14}
			/>
		</button>
		{#if setViewMode}
			<div class="bg-surface border-app flex items-center gap-0.5 rounded-lg border p-0.5">
				<button
					class={cn(
						'flex h-8 w-8 items-center justify-center rounded-md transition',
						viewMode === 'grid' ? 'bg-surface-2 text-fg' : 'text-muted'
					)}
					title="Grid view"
					onclick={() => setViewMode('grid')}
				>
					<Icon name="layout-grid" size={14} />
				</button>
				<button
					class={cn(
						'flex h-8 w-8 items-center justify-center rounded-md transition',
						viewMode === 'table' ? 'bg-surface-2 text-fg' : 'text-muted'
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
