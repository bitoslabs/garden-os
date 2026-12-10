/**
 * Shared definition of all Settings sections and their visual grouping.
 *
 * Used by both the settings index (iOS-style grouped list) and the sub-page
 * layout (back button + title), so labels, icons and colors stay in sync.
 */

export interface SettingsSectionDef {
	key: string;
	to: string;
	/** i18n key for the row label, e.g. 'settings.account' */
	labelKey: string;
	/** lucide icon name (kebab-case) */
	icon: string;
	/** hex background color for the iOS-style icon tile (white icon on top) */
	color: string;
}

export interface SettingsGroupDef {
	/** optional i18n key for a small uppercase group header */
	titleKey?: string;
	items: SettingsSectionDef[];
}

export const settingsGroups: SettingsGroupDef[] = [
	{
		items: [
			{
				key: 'account',
				to: '/settings/account',
				labelKey: 'settings.account',
				icon: 'key-round',
				color: '#3b82f6'
			},
			{
				key: 'profile',
				to: '/settings/profile',
				labelKey: 'settings.profile',
				icon: 'tractor',
				color: '#22c55e'
			},
			{
				key: 'modules',
				to: '/settings/modules',
				labelKey: 'settings.modules',
				icon: 'blocks',
				color: '#84cc16'
			},
			{
				key: 'ai',
				to: '/settings/ai',
				labelKey: 'settings.ai',
				icon: 'sparkles',
				color: '#a855f7'
			}
		]
	},
	{
		items: [
			{
				key: 'appearance',
				to: '/settings/appearance',
				labelKey: 'settings.appearance',
				icon: 'palette',
				color: '#8b5cf6'
			},
			{
				key: 'locale',
				to: '/settings/locale',
				labelKey: 'settings.locale',
				icon: 'globe',
				color: '#f59e0b'
			},
			{
				key: 'weather',
				to: '/settings/weather',
				labelKey: 'settings.weather',
				icon: 'cloud-sun',
				color: '#0ea5e9'
			},
			{
				key: 'notifications',
				to: '/settings/notifications',
				labelKey: 'settings.notifications',
				icon: 'bell',
				color: '#ef4444'
			}
		]
	},
	{
		items: [
			{
				key: 'relays',
				to: '/settings/relays',
				labelKey: 'settings.relays',
				icon: 'radio',
				color: '#14b8a6'
			},
			{
				key: 'data',
				to: '/settings/data',
				labelKey: 'settings.data',
				icon: 'database',
				color: '#6366f1'
			}
		]
	},
	{
		items: [
			{
				key: 'about',
				to: '/settings/about',
				labelKey: 'settings.about',
				icon: 'info',
				color: '#64748b'
			}
		]
	}
];

export const allSettingsSections: SettingsSectionDef[] = settingsGroups.flatMap((g) => g.items);

/** Find the section that matches a given pathname (exact match preferred). */
export function findSettingsSection(pathname: string): SettingsSectionDef | undefined {
	return (
		allSettingsSections.find((s) => pathname === s.to) ??
		allSettingsSections.find((s) => pathname.startsWith(s.to + '/'))
	);
}
