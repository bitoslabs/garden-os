<script lang="ts">
	import { browser } from '$app/environment';
	import Icon from '$lib/components/Icon.svelte';
	import { cn } from '$lib/utils';
	import { t } from '$lib/utils/i18n.svelte';
	import type { ListControls } from '$lib/utils/list.svelte';

	/**
	 * Floating Bento pagination pill shared by every list/data-table page.
	 * Hidden when all items fit on a single page (0 or 1 page at min page size).
	 * Reveals when scrolling down / near bottom, hides when scrolling back up.
	 */
	let {
		controls,
		class: className
	}: {
		controls: ListControls<any>;
		class?: string;
	} = $props();

	const minPageSize = $derived(controls.pageSizeOptions[0] ?? 10);
	const shouldRender = $derived(
		controls.total > 0 && (controls.totalPages > 1 || controls.total > minPageSize)
	);

	let rootEl = $state<HTMLDivElement | null>(null);
	let hidden = $state(false);

	$effect(() => {
		if (!browser || !rootEl || !shouldRender) {
			hidden = false;
			return;
		}
		const scroller = rootEl.closest('main') ?? window;
		let lastY = scroller === window ? window.scrollY : (scroller as HTMLElement).scrollTop;

		const onScroll = () => {
			const curY = scroller === window ? window.scrollY : (scroller as HTMLElement).scrollTop;
			const maxY =
				scroller === window
					? document.documentElement.scrollHeight - window.innerHeight
					: (scroller as HTMLElement).scrollHeight - (scroller as HTMLElement).clientHeight;

			if (maxY <= 40) {
				hidden = false;
				return;
			}

			const nearBottom = maxY - curY < 100;
			const delta = curY - lastY;

			// Show when scrolling down toward next page or near bottom; hide when scrolling back up
			if (nearBottom || delta > 8) {
				hidden = false;
			} else if (delta < -12 && curY > 32) {
				hidden = true;
			}
			lastY = curY;
		};

		scroller.addEventListener('scroll', onScroll, { passive: true });
		return () => scroller.removeEventListener('scroll', onScroll);
	});

	const pageNumbers = $derived.by(() => {
		const total = controls.totalPages;
		const cur = controls.page;
		const out: (number | '…')[] = [];
		if (total <= 7) {
			for (let i = 1; i <= total; i++) out.push(i);
			return out;
		}
		out.push(1);
		const start = Math.max(2, cur - 1);
		const end = Math.min(total - 1, cur + 1);
		if (start > 2) out.push('…');
		for (let i = start; i <= end; i++) out.push(i);
		if (end < total - 1) out.push('…');
		out.push(total);
		return out;
	});
</script>

{#if shouldRender}
<div
	bind:this={rootEl}
	class={cn(
		'list-pagination bento-card fade-up transition-all duration-200',
		hidden && 'pointer-events-none translate-y-16 opacity-0',
		className
	)}
>
	<div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
		<!-- rows-per-page + range summary -->
		<div class="text-muted flex flex-wrap items-center gap-3 text-xs">
			<label class="flex items-center gap-2">
				<span>{t('listControls.rowsPerPage')}</span>
				<div class="relative">
					<select
						value={controls.pageSize}
						onchange={(e) =>
							controls.setPageSize(Number((e.currentTarget as HTMLSelectElement).value))}
						class="appearance-none rounded-full border border-[var(--border)] bg-[var(--surface-2)] py-1 pr-7 pl-3 text-xs font-semibold text-[var(--fg)] tabular-nums outline-none transition focus:border-[var(--accent)]"
						aria-label={t('listControls.rowsPerPage')}
					>
						{#each controls.pageSizeOptions as opt (opt)}
							<option value={opt}>{opt}</option>
						{/each}
					</select>
					<Icon
						name="chevron-down"
						size={12}
						class="text-muted pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
					/>
				</div>
			</label>
			<span class="whitespace-nowrap font-medium tabular-nums">
				{#if controls.total === 0}
					{t('listControls.showingEmpty')}
				{:else}
					{t('listControls.showing', {
						from: controls.rangeStart,
						to: controls.rangeEnd,
						total: controls.total
					})}
				{/if}
			</span>
		</div>

		<!-- subtle pill divider -->
		<span class="hidden h-4 w-px bg-[var(--border)] sm:block"></span>

		<!-- circular pill pager -->
		<div class="flex items-center gap-1.5">
			<button
				type="button"
				class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] transition hover:border-[var(--accent)] disabled:pointer-events-none disabled:opacity-40"
				title={t('listControls.prev')}
				aria-label={t('listControls.prev')}
				disabled={controls.page <= 1}
				onclick={() => controls.prevPage()}
			>
				<Icon name="chevron-left" size={14} />
			</button>

			{#each pageNumbers as p (p)}
				{#if p === '…'}
					<span class="text-muted-2 px-1 text-xs">…</span>
				{:else}
					<button
						type="button"
						class="flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 text-xs font-semibold tabular-nums transition {p ===
						controls.page
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
							: 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--fg)]'}"
						onclick={() => controls.setPage(p)}
						aria-current={p === controls.page ? 'page' : undefined}
						aria-label={t('listControls.page', { page: p, total: controls.totalPages })}
					>
						{p}
					</button>
				{/if}
			{/each}

			<button
				type="button"
				class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] transition hover:border-[var(--accent)] disabled:pointer-events-none disabled:opacity-40"
				title={t('listControls.next')}
				aria-label={t('listControls.next')}
				disabled={controls.page >= controls.totalPages}
				onclick={() => controls.nextPage()}
			>
				<Icon name="chevron-right" size={14} />
			</button>
		</div>
	</div>
</div>
{/if}
