import en from './locales/en.json';
import lo from './locales/lo.json';

export type Locale = 'en' | 'lo';

const dictionaries: Record<Locale, Record<string, any>> = { en, lo };

const LOCALE_TAG: Record<Locale, string> = { en: 'en-US', lo: 'lo-LA' };

export function localeTag(locale: Locale): string {
	return LOCALE_TAG[locale] ?? 'en-US';
}

/** Resolve a dotted key path against a nested dictionary object. */
function resolve(
	dict: Record<string, any>,
	key: string,
	vars?: Record<string, string | number>
): string {
	const parts = key.split('.');
	let cur: any = dict;
	for (const p of parts) {
		if (cur && typeof cur === 'object' && p in cur) {
			cur = cur[p];
		} else {
			return key;
		}
	}
	if (typeof cur !== 'string') return key;
	if (!vars) return cur;
	return cur.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

/** Translate a key for a specific locale. */
export function translate(
	locale: Locale,
	key: string,
	vars?: Record<string, string | number>
): string {
	return resolve(dictionaries[locale] ?? dictionaries.en, key, vars);
}
