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
	storageKey: string;
}

/** Reactive search + sort + view-mode controls for list pages. */
export function createListControls<T>(opts: ListControlsOptions<T>) {
	let search = $state('');
	let sortKey = $state(opts.defaultSortKey);
	let sortDir = $state<'asc' | 'desc'>(opts.defaultSortDir ?? 'asc');
	let viewMode = $state<'grid' | 'table'>(opts.defaultViewMode ?? 'grid');

	// hydrate from localStorage
	if (browser) {
		try {
			const raw = localStorage.getItem(`gardenos:list:${opts.storageKey}`);
			if (raw) {
				const saved = JSON.parse(raw);
				if (saved.sortKey) sortKey = saved.sortKey;
				if (saved.sortDir) sortDir = saved.sortDir;
				if (saved.viewMode) viewMode = saved.viewMode;
			}
		} catch {
			/* ignore */
		}
	}

	function persist() {
		if (!browser) return;
		localStorage.setItem(
			`gardenos:list:${opts.storageKey}`,
			JSON.stringify({ sortKey, sortDir, viewMode })
		);
	}

	function applySort(key: string) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = key;
			sortDir = 'asc';
		}
		persist();
	}

	function setViewMode(mode: 'grid' | 'table') {
		viewMode = mode;
		persist();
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

	return {
		get search() {
			return search;
		},
		set search(v: string) {
			search = v;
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
		applySort,
		setViewMode
	};
}
