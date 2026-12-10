import { settings, type FeatureKey } from './settings.svelte';

export interface NavLink {
	label: string;
	to: string;
	icon: string;
	feature?: FeatureKey;
	badge?: 'tasks' | 'stock' | 'maintenance';
}

export interface NavGroup {
	title: string;
	links: NavLink[];
	farmOnly?: boolean;
}

export const NAV: NavGroup[] = [
	{
		title: 'navGroups.overview',
		links: [
			{ label: 'nav.dashboard', to: '/', icon: 'layout-dashboard' },
			{ label: 'nav.ai', to: '/ai', icon: 'sparkles' },
			{ label: 'nav.simulator', to: '/simulator', icon: 'flask-conical', feature: 'simulator' }
		]
	},
	{
		title: 'navGroups.cultivation',
		links: [
			{ label: 'nav.land', to: '/land', icon: 'map-pinned', feature: 'land' },
			{ label: 'nav.crops', to: '/crops', icon: 'wheat', feature: 'crops' },
			{ label: 'nav.orchards', to: '/orchards', icon: 'trees', feature: 'orchards' },
			{ label: 'nav.plantings', to: '/plantings', icon: 'sprout', feature: 'plantings' },
			{ label: 'nav.harvest', to: '/harvest', icon: 'shopping-basket', feature: 'harvest' }
		]
	},
	{
		title: 'navGroups.operations',
		links: [
			{ label: 'nav.tasks', to: '/tasks', icon: 'list-checks', badge: 'tasks', feature: 'tasks' },
			{
				label: 'nav.inventory',
				to: '/inventory',
				icon: 'boxes',
				badge: 'stock',
				feature: 'inventory'
			},
			{ label: 'nav.livestock', to: '/livestock', icon: 'egg', feature: 'livestock' },
			{
				label: 'nav.assets',
				to: '/assets',
				icon: 'tractor',
				badge: 'maintenance',
				feature: 'assets'
			}
		]
	},
	{
		title: 'navGroups.environment',
		links: [
			{ label: 'nav.irrigation', to: '/irrigation', icon: 'droplets', feature: 'irrigation' },
			{ label: 'nav.pests', to: '/pests', icon: 'bug', feature: 'pests' }
		]
	},
	{
		title: 'navGroups.business',
		links: [
			{ label: 'nav.finance', to: '/finance', icon: 'banknote', feature: 'finance' },
			{ label: 'reports.title', to: '/reports', icon: 'chart-bar', feature: 'reports' },
			{ label: 'nav.marketplace', to: '/marketplace', icon: 'store', feature: 'marketplace' }
		]
	},
	{
		title: 'navGroups.community',
		links: [{ label: 'nav.knowledge', to: '/knowledge', icon: 'book-open', feature: 'knowledge' }]
	},
	{
		title: 'navGroups.system',
		links: [{ label: 'nav.settings', to: '/settings', icon: 'settings' }]
	}
];

class NavStore {
	mode = $state<'garden' | 'farm'>('garden');

	get groups(): NavGroup[] {
		return NAV.map((group) => ({
			...group,
			links: group.links.filter((link) => settings.isFeatureEnabled(link.feature))
		})).filter((group) => group.links.length > 0);
	}

	get allEnabledLinks(): NavLink[] {
		return this.groups.flatMap((g) => g.links);
	}

	toggleMode() {
		this.mode = this.mode === 'farm' ? 'garden' : 'farm';
		settings.applyFeaturePreset(this.mode === 'farm' ? 'commercial' : 'garden');
	}
}

export const nav = new NavStore();
