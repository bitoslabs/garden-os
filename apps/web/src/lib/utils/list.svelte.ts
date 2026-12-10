import { browser } from '$app/environment';

export interface SortOption<T> {
	key: string;
	label: string;
	value: (item: T) => string | number;
}

export interface ListControlsOptions<T> {
	items: () => T[];
	search: (item: T, query: string) => boolean;
	sortOptions: () => SortOption<T>[];
	defaultSortKey: string;
	defaultSortDir?: 'asc' | 'desc';
	defaultViewMode?: 'grid' | 'table';
	/** Default rows per page. Defaults to 10. */
	defaultPageSize?: number;
	/** Page-size options offered in the pagination control. */
	pageSizeOptions?: number[];
	storageKey: string;
}

/** Default page-size options surfaced in the pagination toolbar. */
const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50];

/** Reactive search + sort + view-mode + pagination controls for list pages. */
export function createListControls<T>(opts: ListControlsOptions<T>) {
	const pageSizeOptions = opts.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;

	let search = $state('');
	let sortKey = $state(opts.defaultSortKey);
	let sortDir = $state<'asc' | 'desc'>(opts.defaultSortDir ?? 'asc');
	let viewMode = $state<'grid' | 'table'>(opts.defaultViewMode ?? 'grid');
	let pageSize = $state(opts.defaultPageSize ?? 10);
	let page = $state(1);

	// hydrate from localStorage
	if (browser) {
		try {
			const raw = localStorage.getItem(`gardenos:list:${opts.storageKey}`);
			if (raw) {
				const saved = JSON.parse(raw);
				if (saved.sortKey) sortKey = saved.sortKey;
				if (saved.sortDir) sortDir = saved.sortDir;
				if (saved.viewMode) viewMode = saved.viewMode;
				if (saved.pageSize && Number.isFinite(saved.pageSize)) pageSize = saved.pageSize;
			}
		} catch {
			/* ignore */
		}
	}

	function persist() {
		if (!browser) return;
		localStorage.setItem(
			`gardenos:list:${opts.storageKey}`,
			JSON.stringify({ sortKey, sortDir, viewMode, pageSize })
		);
	}

	const sortItems = $derived(opts.sortOptions());

	const list = $derived.by(() => {
		const items = opts.items();
		const q = search.trim().toLowerCase();
		// `items` can be a reactive store array. Always copy before sorting so this
		// derived computation never mutates its source state.
		const filtered = q ? items.filter((item) => opts.search(item, q)) : [...items];

		const option = opts.sortOptions().find((o) => o.key === sortKey);
		if (option) {
			const dir = sortDir === 'asc' ? 1 : -1;
			filtered.sort((a, b) => {
				const va = option.value(a);
				const vb = option.value(b);
				if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
				return String(va).localeCompare(String(vb)) * dir;
			});
		}
		return filtered;
	});

	const totalPages = $derived(Math.max(1, Math.ceil(list.length / pageSize)));
	/** Current page, clamped to the valid range (defensive — never exceeds bounds). */
	const currentPage = $derived(Math.min(Math.max(1, page), totalPages));
	const rangeStart = $derived(list.length === 0 ? 0 : (currentPage - 1) * pageSize + 1);
	const rangeEnd = $derived(Math.min(currentPage * pageSize, list.length));
	const pagedList = $derived(list.slice((currentPage - 1) * pageSize, currentPage * pageSize));

	// Keep the `page` state inside the valid range whenever the underlying
	// list shrinks (e.g. due to a non-search filter or items being deleted).
	$effect(() => {
		const tp = totalPages;
		if (page < 1) page = 1;
		else if (page > tp) page = tp;
	});

	function applySort(key: string) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = key;
			sortDir = 'asc';
		}
		page = 1;
		persist();
	}

	function setViewMode(mode: 'grid' | 'table') {
		viewMode = mode;
		persist();
	}

	function setPageSize(n: number) {
		pageSize = n;
		page = 1;
		persist();
	}

	function setPage(n: number) {
		page = Math.min(Math.max(1, n), totalPages);
	}

	function nextPage() {
		setPage(page + 1);
	}

	function prevPage() {
		setPage(page - 1);
	}

	return {
		get search() {
			return search;
		},
		set search(v: string) {
			search = v;
			// Reset to the first page whenever the query changes so the user never
			// lands on an out-of-range page after narrowing results.
			page = 1;
		},
		get sortKey() {
			return sortKey;
		},
		get sortDir() {
			return sortDir;
		},
		get viewMode() {
			return viewMode;
		},
		get sortItems() {
			return sortItems;
		},
		get list() {
			return list;
		},
		/** Total number of rows after filtering/sorting. */
		get total() {
			return list.length;
		},
		get pageSize() {
			return pageSize;
		},
		get pageSizeOptions() {
			return pageSizeOptions;
		},
		get page() {
			return currentPage;
		},
		get totalPages() {
			return totalPages;
		},
		get rangeStart() {
			return rangeStart;
		},
		get rangeEnd() {
			return rangeEnd;
		},
		get pagedList() {
			return pagedList;
		},
		applySort,
		setViewMode,
		setPageSize,
		setPage,
		nextPage,
		prevPage
	};
}

export type ListControls<T> = ReturnType<typeof createListControls<T>>;
