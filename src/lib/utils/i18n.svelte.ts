import { settings } from '$lib/stores/settings.svelte';
import { translate, type Locale } from '$lib/i18n';

/** Reactive translation function bound to the active locale. */
export function t(key: string, vars?: Record<string, string | number>): string {
	return translate(settings.state.locale.lang, key, vars);
}

export function locale(): Locale {
	return settings.state.locale.lang;
}
