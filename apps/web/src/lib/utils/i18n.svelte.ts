import { settings } from '$lib/stores/settings.svelte';
import { translate, type Locale } from '$lib/i18n';

/** Reactive translation function bound to the active locale. */
export function t(key: string, vars?: Record<string, string | number>): string {
	return translate(settings.state.locale.lang, key, vars);
}

/**
 * Resolve a finance category to a localized label.
 * Accepts either a dictionary key (e.g. 'inputs') or a legacy display
 * string (e.g. 'Inputs', 'Livestock sale'). Falls back to the raw value
 * when no translation is found, so old data still renders readably.
 */
export function financeCategoryLabel(category: string): string {
	const key = `finance.cats.${category}`;
	const resolved = translate(settings.state.locale.lang, key);
	return resolved === key ? category : resolved;
}

export function locale(): Locale {
	return settings.state.locale.lang;
}
