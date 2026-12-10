import { localeTag, type Locale } from '$lib/i18n';

export function currency(
	amount: number,
	currencyCode = 'USD',
	locale: Locale = 'en',
	opts: Intl.NumberFormatOptions = {}
): string {
	return new Intl.NumberFormat(localeTag(locale), {
		style: 'currency',
		currency: currencyCode,
		maximumFractionDigits: 0,
		...opts
	}).format(amount);
}

/** Compact currency for space-constrained UI (e.g. dashboard KPI cards). */
export function compactCurrency(
	amount: number,
	currencyCode = 'USD',
	locale: Locale = 'en'
): string {
	if (Math.abs(amount) < 1_000_000)
		return currency(amount, currencyCode, locale, {
			maximumFractionDigits: currencyCode === 'LAK' ? 0 : 2
		});
	return new Intl.NumberFormat(localeTag(locale), {
		style: 'currency',
		currency: currencyCode,
		notation: 'compact',
		compactDisplay: 'short',
		minimumFractionDigits: 0,
		maximumFractionDigits: 1
	}).format(amount);
}

export function number(
	n: number,
	locale: Locale = 'en',
	opts: Intl.NumberFormatOptions = {}
): string {
	return new Intl.NumberFormat(localeTag(locale), opts).format(n);
}

export function date(
	iso: string,
	locale: Locale = 'en',
	opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
): string {
	return new Date(iso).toLocaleDateString(localeTag(locale), opts);
}

export function relTime(iso: string, locale: Locale = 'en'): string {
	const diff = Date.now() - new Date(iso).getTime();
	const day = 86_400_000;
	const fmt = new Intl.RelativeTimeFormat(localeTag(locale), { numeric: 'auto' });
	if (diff < 0) {
		const d = Math.round(-diff / day);
		return fmt.format(d, 'day');
	}
	const d = Math.round(diff / day);
	if (d < 7) return fmt.format(-d, 'day');
	return new Date(iso).toLocaleDateString(localeTag(locale), { month: 'short', day: 'numeric' });
}

/** Compact time for chat bubbles: clock time today, date for older messages. */
export function chatTime(iso: string, locale: Locale = 'en'): string {
	const d = new Date(iso);
	if (!Number.isFinite(d.getTime())) return '';
	const now = new Date();
	if (d.toDateString() === now.toDateString()) {
		return d.toLocaleTimeString(localeTag(locale), { hour: '2-digit', minute: '2-digit' });
	}
	return d.toLocaleDateString(localeTag(locale), { month: 'short', day: 'numeric' });
}

/** Full localized date + time for tooltips. */
export function fullTime(iso: string, locale: Locale = 'en'): string {
	const d = new Date(iso);
	if (!Number.isFinite(d.getTime())) return '';
	return d.toLocaleString(localeTag(locale), {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

export function greeting(): string {
	const h = new Date().getHours();
	if (h < 12) return 'Good morning';
	if (h < 18) return 'Good afternoon';
	return 'Good evening';
}

export function todayLabel(locale: Locale = 'en'): string {
	return new Date().toLocaleDateString(localeTag(locale), {
		weekday: 'long',
		month: 'long',
		day: 'numeric'
	});
}
