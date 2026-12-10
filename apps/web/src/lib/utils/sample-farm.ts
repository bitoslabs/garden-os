import { browser } from '$app/environment';
import { garden } from '$lib/stores/garden.svelte';
import { settings } from '$lib/stores/settings.svelte';

export const WELCOME_SEEN_KEY = 'gardenos:welcome-seen';

export function hasSeenWelcome(): boolean {
	if (!browser) return true;
	try {
		return window.localStorage.getItem(WELCOME_SEEN_KEY) === '1';
	} catch {
		return true;
	}
}

export function markWelcomeSeen(): void {
	if (!browser) return;
	try {
		window.localStorage.setItem(WELCOME_SEEN_KEY, '1');
	} catch {
		/* ignore */
	}
}

/**
 * Populate a realistic sample farm (plots, crops, plantings, harvests, tasks & cashflow)
 * so first-time visitors can explore charts, simulator, and AI Copilot in 1 click.
 */
export function loadSampleFarm(): { plots: number; plantings: number; harvests: number } {
	const today = new Date();
	const isoDaysAgo = (d: number) =>
		new Date(today.getTime() - d * 86_400_000).toISOString().slice(0, 10);
	const isoDaysAhead = (d: number) =>
		new Date(today.getTime() + d * 86_400_000).toISOString().slice(0, 10);
	const currency = settings.value.locale.currency || 'USD';

	if (!garden.state.farm.name || garden.state.farm.name === 'My Garden') {
		garden.state.farm = {
			...garden.state.farm,
			name: 'Mekong Organic Garden',
			location: 'Vientiane, LA',
			totalArea: 420,
			areaUnit: 'm²',
			mode: 'farm'
		};
	}

	const bedA = garden.addPlot({
		name: 'Greenhouse Bay 1',
		type: 'greenhouse',
		area: 120,
		areaUnit: 'm²',
		soilType: 'Loam + Compost',
		sunExposure: 'full',
		zone: 'North',
		notes: 'Drip irrigation line A'
	});

	const bedB = garden.addPlot({
		name: 'Raised Herb Beds',
		type: 'bed',
		area: 60,
		areaUnit: 'm²',
		soilType: 'Sandy Loam',
		sunExposure: 'partial',
		zone: 'East',
		notes: 'Culinary herbs & leafy greens'
	});

	const bedC = garden.addPlot({
		name: 'South Open Plot',
		type: 'plot',
		area: 240,
		areaUnit: 'm²',
		soilType: 'Alluvial Loam',
		sunExposure: 'full',
		zone: 'South',
		notes: 'Seasonal fruiting vegetables'
	});

	const tomato = garden.addCrop({
		name: 'Roma Tomato',
		species: 'Solanum lycopersicum',
		family: 'Solanaceae',
		daysToMaturity: 75,
		spacingCm: 45,
		season: ['dry'],
		notes: 'High-brix paste & market tomato'
	});

	const basil = garden.addCrop({
		name: 'Thai Sweet Basil',
		species: 'Ocimum basilicum',
		family: 'Lamiaceae',
		daysToMaturity: 40,
		spacingCm: 25,
		season: ['wet', 'dry'],
		notes: 'Cut-and-come-again aromatic herb'
	});

	const lettuce = garden.addCrop({
		name: 'Green Oak Lettuce',
		species: 'Lactuca sativa',
		family: 'Asteraceae',
		daysToMaturity: 45,
		spacingCm: 25,
		season: ['dry'],
		notes: 'Crisp salad head for local market'
	});

	const p1 = garden.addPlanting({
		plotId: bedA.id,
		cropId: tomato.id,
		method: 'seedling',
		stage: 'fruiting',
		quantity: 140,
		unit: 'piece',
		plantedAt: isoDaysAgo(52),
		expectedHarvest: isoDaysAhead(18),
		notes: 'Trellised, strong fruit set'
	});

	const p2 = garden.addPlanting({
		plotId: bedB.id,
		cropId: basil.id,
		method: 'cutting',
		stage: 'ready',
		quantity: 85,
		unit: 'bunch',
		plantedAt: isoDaysAgo(36),
		expectedHarvest: isoDaysAhead(2),
		notes: 'Ready for Saturday market harvest'
	});

	const p3 = garden.addPlanting({
		plotId: bedC.id,
		cropId: lettuce.id,
		method: 'seedling',
		stage: 'vegetative',
		quantity: 220,
		unit: 'piece',
		plantedAt: isoDaysAgo(21),
		expectedHarvest: isoDaysAhead(24),
		notes: 'Shade net 30% installed'
	});

	garden.addHarvest({
		plantingId: p1.id,
		cropId: tomato.id,
		plotId: bedA.id,
		quantity: 48.5,
		unit: 'kg',
		quality: 'A',
		harvestedAt: isoDaysAgo(4),
		notes: 'First main pick — high grade'
	});

	garden.addHarvest({
		plantingId: p2.id,
		cropId: basil.id,
		plotId: bedB.id,
		quantity: 32,
		unit: 'bunch',
		quality: 'A',
		harvestedAt: isoDaysAgo(1),
		notes: 'Fresh morning cut for restaurant delivery'
	});

	garden.addTask({
		title: 'Inspect drip emitters in Greenhouse Bay 1',
		description: 'Check pressure and flush main filter before morning cycle.',
		status: 'todo',
		priority: 'high',
		dueAt: isoDaysAhead(1),
		plotId: bedA.id,
		category: 'irrigation'
	});

	garden.addTask({
		title: 'Harvest Thai Sweet Basil bunches',
		description: 'Harvest 40 bunches before 08:00 for weekend farmstand.',
		status: 'in_progress',
		priority: 'medium',
		dueAt: isoDaysAhead(2),
		plotId: bedB.id,
		category: 'harvest'
	});

	garden.addTask({
		title: 'Side-dress compost on South Open Plot',
		description: 'Apply 2 kg/m² mature vermicompost along lettuce rows.',
		status: 'todo',
		priority: 'low',
		dueAt: isoDaysAhead(4),
		plotId: bedC.id,
		category: 'planting'
	});

	garden.addFinance({
		type: 'income',
		category: 'Harvest Sales',
		amount: 340,
		currency,
		date: isoDaysAgo(3),
		description: 'Roma Tomato wholesale delivery (48.5 kg)',
		plotId: bedA.id,
		cropId: tomato.id,
		plantingId: p1.id
	});

	garden.addFinance({
		type: 'income',
		category: 'Farmstand',
		amount: 145,
		currency,
		date: isoDaysAgo(1),
		description: 'Fresh herbs & salad greens weekend stand',
		plotId: bedB.id,
		cropId: basil.id,
		plantingId: p2.id
	});

	garden.addFinance({
		type: 'expense',
		category: 'Seeds & Inputs',
		amount: 95,
		currency,
		date: isoDaysAgo(12),
		description: 'Organic vermicompost & drip line fittings',
		plotId: bedC.id
	});

	settings.applyFeaturePreset('smallholder');
	markWelcomeSeen();

	return { plots: 3, plantings: 3, harvests: 2 };
}
