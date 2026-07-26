<script lang="ts">
	/**
	 * SortableTh — table header cell bound to a createListControls() column.
	 *
	 * Clicking toggles the sort: first click activates the key ascending, a
	 * second click flips to descending (handled by `applySort`). Renders an
	 * up/down chevron when this column is the active sort key. Uses a real
	 * <button> inside the <th> for keyboard accessibility.
	 *
	 * Usage:
	 *   <SortableTh column="crop" active={sortKey === 'crop'} direction={sortDir} {applySort}>Crop</SortableTh>
	 */
	import Icon from '$lib/components/Icon.svelte';
	import { cn } from '$lib/utils';

	let {
		column,
		active = false,
		direction = 'asc',
		align = 'left',
		applySort,
		children
	}: {
		column: string;
		active?: boolean;
		direction?: 'asc' | 'desc';
		align?: 'left' | 'right' | 'center';
		applySort?: (key: string) => void;
		children?: import('svelte').Snippet;
	} = $props();
</script>

<th
	class={cn(
		'px-5 py-3 text-xs font-semibold tracking-wider uppercase',
		align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
		active ? 'text-fg' : 'text-muted'
	)}
>
	{#if applySort}
		<button
			type="button"
			class={cn(
				'inline-flex cursor-pointer items-center gap-1 hover:text-fg',
				align === 'right' ? 'flex-row-reverse' : ''
			)}
			onclick={() => applySort(column)}
		>
			{@render children?.()}
			{#if active}
				<Icon
					name={direction === 'asc' ? 'arrow-up-narrow-wide' : 'arrow-down-narrow-wide'}
					size={12}
					class="text-accent"
				/>
			{/if}
		</button>
	{:else}
		{@render children?.()}
	{/if}
</th>
