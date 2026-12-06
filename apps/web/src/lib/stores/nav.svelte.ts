export interface NavLink {
	label: string;
	to: string;
	icon: string;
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
			{ label: 'nav.simulator', to: '/simulator', icon: 'flask-conical' }
		]
	},
	{
		title: 'navGroups.cultivation',
		links: [
			{ label: 'nav.land', to: '/land', icon: 'map-pinned' },
			{ label: 'nav.crops', to: '/crops', icon: 'wheat' },
			{ label: 'nav.orchards', to: '/orchards', icon: 'trees' },
			{ label: 'nav.plantings', to: '/plantings', icon: 'sprout' },
			{ label: 'nav.harvest', to: '/harvest', icon: 'shopping-basket' }
		]
	},
	{
		title: 'navGroups.operations',
		farmOnly: true,
		links: [
			{ label: 'nav.tasks', to: '/tasks', icon: 'list-checks', badge: 'tasks' },
			{ label: 'nav.inventory', to: '/inventory', icon: 'boxes', badge: 'stock' },
			{ label: 'nav.livestock', to: '/livestock', icon: 'egg' },
			{ label: 'nav.assets', to: '/assets', icon: 'tractor', badge: 'maintenance' }
		]
	},
	{
		title: 'navGroups.environment',
		links: [
			{ label: 'nav.irrigation', to: '/irrigation', icon: 'droplets' },
			{ label: 'nav.pests', to: '/pests', icon: 'bug' }
		]
	},
	{
		title: 'navGroups.business',
		farmOnly: true,
		links: [
			{ label: 'nav.finance', to: '/finance', icon: 'banknote' },
			{ label: 'reports.title', to: '/reports', icon: 'chart-bar' },
			{ label: 'nav.marketplace', to: '/marketplace', icon: 'store' }
		]
	},
	{
		title: 'navGroups.community',
		links: [{ label: 'nav.knowledge', to: '/knowledge', icon: 'book-open' }]
	},
	{
		title: 'navGroups.system',
		links: [{ label: 'nav.settings', to: '/settings', icon: 'settings' }]
	}
];

class NavStore {
	mode = $state<'garden' | 'farm'>('farm');

	get groups(): NavGroup[] {
		return NAV.filter((g) => (g.farmOnly ? this.mode === 'farm' : true));
	}

	toggleMode() {
		this.mode = this.mode === 'farm' ? 'garden' : 'farm';
	}
}

export const nav = new NavStore();
