import { browser } from '$app/environment';
import { goto } from '$app/navigation';
import { settings, type AiDomainWritePermissions } from './settings.svelte';
import { aiSecrets, CUSTOM_PROVIDER_PRESETS } from './ai-secrets.svelte';
import { bdgoAi, type BdgoChatMessage, type BdgoContentPart } from './bdgo-ai-client.svelte';
import { garden } from './garden.svelte';
import { agronomy } from './agronomy.svelte';
import { sales } from './sales.svelte';
import { enterprise } from './enterprise.svelte';
import { ui } from './ui.svelte';
import { t } from '$lib/utils/i18n.svelte';
import type {
	Task,
	FinanceRecord,
	Harvest,
	Plot,
	CropVariety,
	PlantingActivity,
	InventoryItem,
	LivestockHealthLog
} from '$lib/types/garden';
import type { PestSighting } from '$lib/core/generated/PestSighting';
import type { TreatmentRecord } from '$lib/core/generated/TreatmentRecord';
import type { SoilTest } from '$lib/core/generated/SoilTest';
import type { Customer } from '$lib/core/generated/Customer';
import type { PriceQuote } from '$lib/core/generated/PriceQuote';
import type { SensorReading } from '$lib/core/generated/SensorReading';
import type { LaborLog } from '$lib/core/generated/LaborLog';
import type { ComplianceLog } from '$lib/core/generated/ComplianceLog';

const AUDIT_STORAGE_KEY = 'gardenos:ai-audit-log';
const MAX_AUDIT_ENTRIES = 50;
const SESSIONS_STORAGE_KEY = 'gardenos:ai-sessions';
const PROMPTS_STORAGE_KEY = 'gardenos:ai-prompt-history';
const MAX_SESSIONS = 30;
const MAX_MESSAGES_PER_SESSION = 60;
const MAX_PROMPT_HISTORY = 20;

export type AiProposalTool =
	| 'propose_navigate'
	| 'propose_init_garden'
	| 'propose_add_task'
	| 'propose_add_plot'
	| 'propose_add_crop'
	| 'propose_log_activity'
	| 'propose_log_pest_sighting'
	| 'propose_log_treatment'
	| 'propose_log_soil_test'
	| 'propose_log_harvest'
	| 'propose_add_inventory'
	| 'propose_log_livestock_health'
	| 'propose_record_finance'
	| 'propose_upsert_customer'
	| 'propose_log_price_quote'
	| 'propose_log_sensor'
	| 'propose_log_labor'
	| 'propose_log_compliance';

export type AiProposalStatus = 'pending' | 'approved' | 'rejected';

export interface AiProposal {
	id: string;
	tool: AiProposalTool;
	command: string;
	domain: keyof AiDomainWritePermissions | 'navigation';
	title: string;
	summary: string;
	payload: Record<string, unknown>;
	status: AiProposalStatus;
	decidedAt?: string;
}

export interface AiToolTrace {
	tool: string;
	scope: string;
	summary: string;
}

export interface AiAttachment {
	id: string;
	kind: 'image' | 'file';
	name: string;
	mimeType: string;
	sizeBytes: number;
	dataUrl?: string;
	textPreview?: string;
}

export interface AiChatMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	createdAt: string;
	source?: 'bdgo' | 'custom' | 'local-offline';
	streaming?: boolean;
	attachments?: AiAttachment[];
	toolTraces?: AiToolTrace[];
	proposals?: AiProposal[];
}

export interface AiSessionSummary {
	id: string;
	title: string;
	createdAt: string;
	updatedAt: string;
	messageCount: number;
	pinned?: boolean;
	customTitle?: boolean;
}

interface AiSessionRecord extends AiSessionSummary {
	messages: AiChatMessage[];
}

interface AiSessionsSnapshot {
	version: 1;
	activeSessionId: string | null;
	sessions: AiSessionRecord[];
}

export interface AiAuditEntry {
	id: string;
	timestamp: string;
	tool: AiProposalTool;
	command: string;
	summary: string;
	decision: 'approved' | 'rejected';
	mode: 'bdgo' | 'custom' | 'local-offline';
}

export interface ConnectionTestResult {
	ok: boolean;
	status:
		| 'connected'
		| 'invalid_key'
		| 'cors_blocked'
		| 'unreachable'
		| 'missing_key'
		| 'placeholder_url';
	message: string;
	latencyMs?: number;
}

let msgSeq = 0;
const makeId = (prefix: string) =>
	`${prefix}_${Date.now().toString(36)}_${(msgSeq++).toString(36)}`;

function todayIso(): string {
	return new Date().toISOString().slice(0, 10);
}

function tomorrowIso(): string {
	const d = new Date();
	d.setDate(d.getDate() + 1);
	return d.toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
	const d = new Date();
	d.setDate(d.getDate() + days);
	return d.toISOString().slice(0, 10);
}

/** Build a compact, strictly privacy-scoped summary of local farm state across all modules. */
export function buildScopedFarmContext(): {
	contextText: string;
	traces: AiToolTrace[];
	counts: {
		plots: number;
		crops: number;
		plantings: number;
		harvests: number;
		tasksOpen: number;
		pestSightings: number;
		activePhiLocks: number;
		livestockCount: number;
		financeIncome: number;
		financeExpense: number;
		ordersCount: number;
		workersCount: number;
	};
} {
	const ai = settings.value.ai;
	const privacy = ai.privacy;
	const policy = ai.policy;
	const traces: AiToolTrace[] = [];
	const lines: string[] = [];

	const counts = {
		plots: 0,
		crops: 0,
		plantings: 0,
		harvests: 0,
		tasksOpen: 0,
		pestSightings: 0,
		activePhiLocks: 0,
		livestockCount: 0,
		financeIncome: 0,
		financeExpense: 0,
		ordersCount: 0,
		workersCount: 0
	};

	lines.push(
		`Farm: ${garden.state.farm.name || 'My Garden'} (${settings.value.locale.unitSystem}, ${settings.value.locale.currency}, locale=${settings.value.locale.lang})`
	);

	if (policy.customRulesText.trim()) {
		lines.push(`User Custom Policy Rules: ${policy.customRulesText.trim()}`);
	}

	if (!ai.safety.allowLocalReadTools) {
		lines.push('Local farm read tools are disabled by user safety settings.');
		traces.push({
			tool: 'local_read_guard',
			scope: 'safety',
			summary: 'Skipped local farm reads (allowLocalReadTools = false)'
		});
		return { contextText: lines.join('\n'), traces, counts };
	}

	if (privacy.sharePlotsAndCrops) {
		counts.plots = garden.state.plots.length;
		counts.crops = garden.state.crops.length;
		counts.plantings = garden.state.plantings.filter((p) => p.stage !== 'harvested').length;
		counts.tasksOpen = garden.state.tasks.filter((t) => t.status !== 'done').length;

		const plotNames = garden.state.plots
			.slice(0, 5)
			.map((p) => `${p.name} (${p.area}${p.areaUnit})`)
			.join(', ');
		const activePlantings = garden.state.plantings
			.filter((p) => p.stage !== 'harvested')
			.slice(0, 5)
			.map((p) => {
				const crop = garden.state.crops.find((c) => c.id === p.cropId)?.name ?? 'Crop';
				return `${crop} [${p.stage}]`;
			})
			.join(', ');

		lines.push(
			`Plots & Crops: ${counts.plots} plots (${plotNames || 'none'}), ${counts.crops} crop varieties, ${counts.plantings} active plantings (${activePlantings || 'none'}), ${counts.tasksOpen} open tasks.`
		);
		traces.push({
			tool: 'read_plots_and_crops',
			scope: 'sharePlotsAndCrops',
			summary: `${counts.plots} plots, ${counts.crops} crops, ${counts.plantings} active plantings, ${counts.tasksOpen} open tasks`
		});
	} else {
		lines.push('Plots & Crops: hidden by privacy scope.');
	}

	if (privacy.shareHarvests) {
		counts.harvests = garden.state.harvests.length;
		const totalKg = garden.state.harvests
			.filter((h) => h.unit === 'kg')
			.reduce((sum, h) => sum + h.quantity, 0);
		lines.push(
			`Harvests & Lots: ${counts.harvests} harvest logs (${totalKg.toFixed(1)} kg), ${sales.state.harvestLots.length} traceable lots.`
		);
		traces.push({
			tool: 'read_harvests',
			scope: 'shareHarvests',
			summary: `${counts.harvests} harvests (${totalKg.toFixed(1)} kg), ${sales.state.harvestLots.length} lots`
		});
	} else {
		lines.push('Harvests: hidden by privacy scope.');
	}

	if (privacy.shareAgronomy) {
		counts.pestSightings = agronomy.state.pestSightings.length;
		counts.activePhiLocks = agronomy.activePhiCount;
		lines.push(
			`Agronomy: ${counts.pestSightings} pest sightings, ${agronomy.state.treatments.length} treatments (${counts.activePhiLocks} active PHI locks), ${agronomy.state.irrigationSchedules.length} irrigation schedules, ${agronomy.state.soilTests.length} soil tests.`
		);
		traces.push({
			tool: 'read_agronomy',
			scope: 'shareAgronomy',
			summary: `${counts.pestSightings} sightings, ${counts.activePhiLocks} active PHI locks, ${agronomy.state.soilTests.length} soil tests`
		});
	} else {
		lines.push('Agronomy (Pests/Irrigation/Soil): hidden by privacy scope.');
	}

	if (privacy.shareLivestock) {
		const activeAnimals = garden.state.livestock.filter((l) => l.status === 'active');
		counts.livestockCount = activeAnimals.reduce((sum, l) => sum + l.count, 0);
		lines.push(
			`Livestock: ${activeAnimals.length} active groups (${counts.livestockCount} head total).`
		);
		traces.push({
			tool: 'read_livestock',
			scope: 'shareLivestock',
			summary: `${activeAnimals.length} groups, ${counts.livestockCount} head`
		});
	} else {
		lines.push('Livestock: hidden by privacy scope.');
	}

	if (privacy.shareFinance) {
		counts.financeIncome = garden.state.finance
			.filter((f) => f.type === 'income')
			.reduce((sum, f) => sum + f.amount, 0);
		counts.financeExpense = garden.state.finance
			.filter((f) => f.type === 'expense')
			.reduce((sum, f) => sum + f.amount, 0);
		const net = counts.financeIncome - counts.financeExpense;
		lines.push(
			`Finance & Inventory: Income ${counts.financeIncome.toFixed(2)} ${settings.value.locale.currency}, Expenses ${counts.financeExpense.toFixed(2)} ${settings.value.locale.currency}, Net ${net.toFixed(2)} ${settings.value.locale.currency}; ${garden.state.inventory.length} inventory items.`
		);
		traces.push({
			tool: 'read_finance',
			scope: 'shareFinance',
			summary: `Income ${counts.financeIncome.toFixed(2)}, Expense ${counts.financeExpense.toFixed(2)}, ${garden.state.inventory.length} stock items`
		});
	} else {
		lines.push('Finance & Inventory: hidden by privacy scope.');
	}

	if (privacy.shareSalesCustomers) {
		counts.ordersCount = sales.state.saleOrders.length;
		lines.push(
			`Sales & Customers: ${sales.state.productSkus.length} SKUs, ${counts.ordersCount} orders, ${sales.state.customers.length} buyers, ${sales.state.csaSubscriptions.length} CSA plans, ${sales.state.outgrowers.length} co-op members.`
		);
		traces.push({
			tool: 'read_sales_customers',
			scope: 'shareSalesCustomers',
			summary: `${sales.state.productSkus.length} SKUs, ${counts.ordersCount} orders, ${sales.state.customers.length} customers`
		});
	} else {
		lines.push('Sales & Customers: hidden by privacy scope.');
	}

	if (privacy.shareCrewCompliance) {
		counts.workersCount = enterprise.state.workers.length;
		lines.push(
			`Crew, IoT & Compliance: ${counts.workersCount} workers, ${enterprise.state.laborLogs.length} labor logs, ${enterprise.state.sensorReadings.length} sensor readings, ${enterprise.state.certifications.length} certifications.`
		);
		traces.push({
			tool: 'read_crew_compliance',
			scope: 'shareCrewCompliance',
			summary: `${counts.workersCount} workers, ${enterprise.state.sensorReadings.length} sensors, ${enterprise.state.certifications.length} certs`
		});
	} else {
		lines.push('Crew, IoT & Compliance: hidden by privacy scope.');
	}

	return { contextText: lines.join('\n'), traces, counts };
}

const ROUTE_TARGETS: { keywords: RegExp; route: string; label: string }[] = [
	{ keywords: /\b(pos|marketplace|market|shop|sales|csa|co-?op|outgrower)\b/, route: '/marketplace', label: 'Marketplace & POS' },
	{ keywords: /\b(pest|disease|phi|rei|spray)\b/, route: '/pests', label: 'Pests & PHI Safety' },
	{ keywords: /\b(irrigat|weather|soil|iot|sensor|hydroponic)\b/, route: '/irrigation', label: 'Irrigation, Weather & IoT' },
	{ keywords: /\b(livestock|chicken|cow|pig|duck|fish|fcr|herd)\b/, route: '/livestock', label: 'Livestock & PLF' },
	{ keywords: /\b(report|economics|margin|profit|gap|certif|compliance)\b/, route: '/reports', label: 'Reports & Compliance' },
	{ keywords: /\b(land|plot|bed|planner|succession)\b/, route: '/land', label: 'Land & 2D Bed Planner' },
	{ keywords: /\b(task|crew|worker|labor|kanban)\b/, route: '/tasks', label: 'Tasks & Crew' },
	{ keywords: /\b(harvest|yield)\b/, route: '/harvest', label: 'Harvests' },
	{ keywords: /\b(finance|money|ledger|invoice)\b/, route: '/finance', label: 'Finance' },
	{ keywords: /\b(inventory|stock|seed|fertilizer)\b/, route: '/inventory', label: 'Inventory' },
	{ keywords: /\b(simulator|twin|monte carlo)\b/, route: '/simulator', label: 'Farm Simulator' },
	{ keywords: /\b(ai settings|privacy|policy)\b/, route: '/settings/ai', label: 'AI & Privacy Settings' },
	{ keywords: /\b(settings|modules)\b/, route: '/settings/modules', label: 'Settings & Modules' },
	{ keywords: /\b(dashboard|home)\b/, route: '/', label: 'Dashboard' }
];

function checkPolicyGate(
	domain: keyof AiDomainWritePermissions | 'navigation'
): string | null {
	const ai = settings.value.ai;
	if (domain === 'navigation') {
		if (!ai.policy.allowNavigation) {
			return 'Page Navigation is turned OFF in your AI Policy (Settings → AI Assistant).';
		}
		return null;
	}
	if (!ai.safety.allowProposeWriteTools) {
		return 'Propose Write Tools are turned OFF in your AI Safety Settings (Settings → AI Assistant).';
	}
	if (!ai.policy.domainWritePermissions[domain]) {
		const labels: Record<keyof AiDomainWritePermissions, string> = {
			tasksAndPlanning: 'Tasks, Plots & Crops',
			agronomyAndPests: 'Agronomy, Pests & Irrigation',
			harvestAndInventory: 'Harvests & Inventory',
			livestockAndPlf: 'Livestock & PLF',
			financeAndSales: 'Finance, Sales & CRM',
			crewAndCompliance: 'Crew, IoT & Compliance'
		};
		return `Write access for "${labels[domain]}" is disabled in your AI Policy (Settings → AI Assistant).`;
	}
	return null;
}

/** Detect app navigation or write intents across all GardenOS modules, gated by user Policy. */
function detectAppProposal(prompt: string): {
	proposal: AiProposal | null;
	blockedReason?: string;
} {
	const lower = prompt.toLowerCase();
	const firstPlot = garden.state.plots[0];
	const firstCrop = garden.state.crops[0];
	const currency = settings.value.locale.currency || 'USD';

	// 1. App Navigation intent ("open POS", "go to pests", "show reports")
	if (/^(open|go to|navigate to|show|switch to|view)\b/.test(lower)) {
		const target = ROUTE_TARGETS.find((r) => r.keywords.test(lower));
		if (target) {
			const blocked = checkPolicyGate('navigation');
			if (blocked) return { proposal: null, blockedReason: blocked };
			return {
				proposal: {
					id: makeId('prop'),
					tool: 'propose_navigate',
					command: `Navigate(${target.route})`,
					domain: 'navigation',
					title: `Open ${target.label}`,
					summary: `Navigate to ${target.route}`,
					payload: { route: target.route, label: target.label },
					status: 'pending'
				}
			};
		}
	}

	// 1b. Plan & Init Garden batch intent (EN + LO)
	if (
		/\b(init garden|plan garden|plan my garden|setup garden|set up garden|start a garden|init farm|plan my farm|starter garden|plan & init)\b/.test(
			lower
		) ||
		prompt.includes('ວາງແຜນສວນ') ||
		prompt.includes('ສ້າງສວນ')
	) {
		const blocked = checkPolicyGate('tasksAndPlanning');
		if (blocked) return { proposal: null, blockedReason: blocked };

		const areaMatch = prompt.match(/(\d+(?:\.\d+)?)\s*(m2|m²|sqm|rai|ha|ໄລ່|ເຮັກຕາ)?/i);
		const rawArea = areaMatch ? Math.max(4, Number(areaMatch[1])) : Math.max(24, garden.state.farm.totalArea || 48);
		const rawUnit = (areaMatch?.[2] ?? '').toLowerCase();
		const areaUnit: Plot['areaUnit'] =
			rawUnit === 'ha' || rawUnit === 'ເຮັກຕາ' ? 'ha' : 'm²';
		const totalM2 =
			rawUnit === 'rai' || rawUnit === 'ໄລ່'
				? rawArea * 1600
				: areaUnit === 'ha'
					? rawArea * 10000
					: rawArea;
		const displayArea = areaUnit === 'ha' ? Number((totalM2 / 10000).toFixed(2)) : Math.round(totalM2);
		const bedArea = Number((displayArea / 4).toFixed(2));

		const plots: Omit<Plot, 'id'>[] = [
			{ name: 'Bed 1 · Leafy Greens', type: 'bed', area: bedArea, areaUnit, sunExposure: 'partial', notes: 'Quick-turn salads & greens' },
			{ name: 'Bed 2 · Tomatoes & Chili', type: 'bed', area: bedArea, areaUnit, sunExposure: 'full', notes: 'Full-sun fruiting block' },
			{ name: 'Bed 3 · Legumes (Soil Fixer)', type: 'bed', area: bedArea, areaUnit, sunExposure: 'full', notes: 'Nitrogen-fixing rotation bed' },
			{ name: 'Bed 4 · Kitchen Herbs', type: 'bed', area: bedArea, areaUnit, sunExposure: 'full', notes: 'Basil, coriander & companion herbs' }
		];

		const crops: Omit<CropVariety, 'id'>[] = [
			{ name: 'Butterhead Lettuce', species: 'Lactuca sativa', family: 'Asteraceae', daysToMaturity: 45, spacingCm: 25, season: ['dry', 'wet'] },
			{ name: 'Roma Tomato', species: 'Solanum lycopersicum', family: 'Solanaceae', daysToMaturity: 75, spacingCm: 45, season: ['dry'] },
			{ name: 'Yardlong Bean', species: 'Vigna unguiculata', family: 'Fabaceae', daysToMaturity: 60, spacingCm: 30, season: ['wet', 'dry'] },
			{ name: 'Sweet Basil', species: 'Ocimum basilicum', family: 'Lamiaceae', daysToMaturity: 40, spacingCm: 20, season: ['wet', 'dry'] }
		];

		const tasks: Omit<Task, 'id'>[] = [
			{ title: 'Prepare compost & level 4 starter beds', status: 'todo', priority: 'high', dueAt: todayIso(), category: 'planting' },
			{ title: 'Set up morning watering cycle', status: 'todo', priority: 'medium', dueAt: tomorrowIso(), category: 'irrigation' },
			{ title: 'Check germination & mulch seedlings', status: 'todo', priority: 'medium', dueAt: addDaysIso(7), category: 'maintenance' }
		];

		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_init_garden',
				command: 'InitGardenPlan',
				domain: 'tasksAndPlanning',
				title: `Initialize ${displayArea} ${areaUnit} Starter Garden`,
				summary: `4 Beds · 4 Starter Crops · 4 Plantings · 3 Care Tasks`,
				payload: {
					totalArea: displayArea,
					areaUnit,
					plots,
					crops,
					tasks
				},
				status: 'pending'
			}
		};
	}

	// 2. Pest Sighting / Chemical Treatment (Agronomy)
	if (/\b(pest sighting|spotted pest|aphid|thrip|fungus|mildew|blight|caterpillar)\b/.test(lower)) {
		const blocked = checkPolicyGate('agronomyAndPests');
		if (blocked) return { proposal: null, blockedReason: blocked };
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_log_pest_sighting',
				command: 'LogPestSighting',
				domain: 'agronomyAndPests',
				title: 'Log Pest Sighting',
				summary: `${firstPlot?.name ?? 'Plot 1'} · Medium severity · ${todayIso()}`,
				payload: {
					plotId: firstPlot?.id ?? 'plot_1',
					plantingId: null,
					pestName: prompt.trim().slice(0, 48),
					category: /\b(fung|mildew|blight|rust)\b/.test(lower) ? 'fungal' : 'insect',
					severity: /\b(high|severe|heavy)\b/.test(lower) ? 'high' : 'medium',
					affectedPct: 15,
					observedAt: todayIso(),
					photoRef: null,
					notes: prompt.trim()
				} satisfies Omit<PestSighting, 'id'>,
				status: 'pending'
			}
		};
	}

	if (/\b(spray|treatment|pesticide|fungicide|neem|phi|rei)\b/.test(lower)) {
		const blocked = checkPolicyGate('agronomyAndPests');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const phiMatch = prompt.match(/(\d+)\s*d(?:ay|ays)?\s*phi|phi\s*(\d+)/i);
		const phiDays = phiMatch ? Number(phiMatch[1] ?? phiMatch[2]) : 3;
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_log_treatment',
				command: 'LogTreatment',
				domain: 'agronomyAndPests',
				title: 'Log Crop Treatment (PHI/REI)',
				summary: `${firstPlot?.name ?? 'Plot 1'} · PHI ${phiDays}d (safe ${addDaysIso(phiDays)})`,
				payload: {
					plotId: firstPlot?.id ?? 'plot_1',
					plantingId: null,
					sightingId: null,
					inputId: null,
					productName: 'Organic / Crop Treatment',
					dosage: 1.0,
					unit: 'liter',
					appliedAt: todayIso(),
					phiDays,
					reiHours: 12,
					safeHarvestAt: addDaysIso(phiDays),
					safeReentryAt: addDaysIso(1),
					applicator: garden.state.farm.owner || 'Farmer',
					notes: prompt.trim()
				} satisfies Omit<TreatmentRecord, 'id'>,
				status: 'pending'
			}
		};
	}

	// 3. Soil Test
	if (/\b(soil test|soil ph|npk|organic matter)\b/.test(lower)) {
		const blocked = checkPolicyGate('agronomyAndPests');
		if (blocked) return { proposal: null, blockedReason: blocked };
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_log_soil_test',
				command: 'LogSoilTest',
				domain: 'agronomyAndPests',
				title: 'Log Soil Lab Test',
				summary: `${firstPlot?.name ?? 'Plot 1'} · pH 6.4 · ${todayIso()}`,
				payload: {
					plotId: firstPlot?.id ?? 'plot_1',
					testedAt: todayIso(),
					ph: 6.4,
					ecMs: 1.2,
					nPpm: 45,
					pPpm: 30,
					kPpm: 160,
					organicMatterPct: 3.8,
					labName: null,
					notes: prompt.trim()
				} satisfies Omit<SoilTest, 'id'>,
				status: 'pending'
			}
		};
	}

	// 4. Watering / Care Activity
	if (/\b(log watering|watered|fertilized|applied fertilizer|pruned|weeded)\b/.test(lower)) {
		const blocked = checkPolicyGate('agronomyAndPests');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const activePlanting =
			garden.state.plantings.find((p) => p.stage !== 'harvested') ?? garden.state.plantings[0];
		if (activePlanting) {
			const actType: PlantingActivity['type'] = /\bfertil/.test(lower)
				? 'fertilizing'
				: /\bprun/.test(lower)
					? 'pruning'
					: /\bweed/.test(lower)
						? 'weeding'
						: 'watering';
			return {
				proposal: {
					id: makeId('prop'),
					tool: 'propose_log_activity',
					command: 'LogPlantingActivity',
					domain: 'agronomyAndPests',
					title: `Log ${actType} activity`,
					summary: `${actType} · ${todayIso()}`,
					payload: {
						plantingId: activePlanting.id,
						type: actType,
						date: todayIso(),
						note: prompt.trim()
					} satisfies Omit<PlantingActivity, 'id'>,
					status: 'pending'
				}
			};
		}
	}

	// 5. Add Plot / Crop
	if (/\b(create plot|add plot|new plot|new bed|add bed)\b/.test(lower)) {
		const blocked = checkPolicyGate('tasksAndPlanning');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const areaMatch = prompt.match(/(\d+(?:\.\d+)?)/);
		const area = areaMatch ? Math.max(1, Number(areaMatch[1])) : 20;
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_add_plot',
				command: 'UpsertPlot',
				domain: 'tasksAndPlanning',
				title: 'Create New Plot / Bed',
				summary: `${area} m² · Full Sun`,
				payload: {
					name: `Bed ${garden.state.plots.length + 1}`,
					type: 'bed',
					area,
					areaUnit: 'm²',
					sunExposure: 'full',
					notes: prompt.trim()
				} satisfies Omit<Plot, 'id'>,
				status: 'pending'
			}
		};
	}

	if (/\b(add crop|new crop|new variety)\b/.test(lower)) {
		const blocked = checkPolicyGate('tasksAndPlanning');
		if (blocked) return { proposal: null, blockedReason: blocked };
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_add_crop',
				command: 'UpsertCrop',
				domain: 'tasksAndPlanning',
				title: 'Add Crop Variety',
				summary: `${prompt.trim().slice(0, 40)} · 60 days`,
				payload: {
					name: prompt.replace(/^(add crop|new crop|new variety)\s*/i, '').trim() || 'New Crop',
					species: 'Custom',
					family: 'Solanaceae',
					daysToMaturity: 60,
					spacingCm: 35,
					season: ['wet', 'dry']
				} satisfies Omit<CropVariety, 'id'>,
				status: 'pending'
			}
		};
	}

	// 6. Customer / Price Quote / Finance
	if (/\b(add customer|new customer|new buyer|add buyer)\b/.test(lower)) {
		const blocked = checkPolicyGate('financeAndSales');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const name =
			prompt.replace(/^(add customer|new customer|new buyer|add buyer)\s*/i, '').trim() ||
			'New Market Buyer';
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_upsert_customer',
				command: 'UpsertCustomer',
				domain: 'financeAndSales',
				title: 'Add Sales Customer',
				summary: `${name} · Retail`,
				payload: {
					name,
					customerType: /\brestaurant\b/.test(lower)
						? 'restaurant'
						: /\bwholesale\b/.test(lower)
							? 'wholesale'
							: 'retail',
					phone: null,
					email: null,
					address: null,
					deliveryZone: null,
					priceTier: /\bwholesale|restaurant\b/.test(lower) ? 'wholesale' : 'retail',
					paymentTermsDays: 0,
					creditLimit: null,
					notes: null
				} satisfies Omit<Customer, 'id'>,
				status: 'pending'
			}
		};
	}

	if (/\b(market price|price quote)\b/.test(lower)) {
		const blocked = checkPolicyGate('financeAndSales');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const priceMatch = prompt.match(/(\d+(?:\.\d{1,2})?)/);
		const pricePerUnit = priceMatch ? Math.max(0.1, Number(priceMatch[1])) : 15;
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_log_price_quote',
				command: 'LogPriceQuote',
				domain: 'financeAndSales',
				title: 'Log Market Price Quote',
				summary: `${firstCrop?.name ?? 'Produce'} · ${pricePerUnit} ${currency}/kg`,
				payload: {
					cropId: firstCrop?.id ?? 'crop_1',
					marketName: 'Local Market',
					grade: 'A',
					pricePerUnit,
					unit: 'kg',
					currency,
					observedAt: todayIso(),
					source: 'ai_copilot',
					notes: null
				} satisfies Omit<PriceQuote, 'id'>,
				status: 'pending'
			}
		};
	}

	if (
		/\b(expense|spend|spent|cost|bought|purchase|income|revenue|finance|record an expense|log expense)\b/.test(
			lower
		)
	) {
		const blocked = checkPolicyGate('financeAndSales');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const isIncome = /\b(income|sold|sale|revenue|earned)\b/.test(lower);
		const amountMatch = prompt.match(/(\d+(?:\.\d{1,2})?)/);
		const amount = amountMatch ? Math.max(0.01, Number(amountMatch[1])) : 25;
		const category = isIncome
			? 'harvestSale'
			: lower.includes('seed')
				? 'seeds'
				: lower.includes('fertil')
					? 'fertilizer'
					: lower.includes('water') || lower.includes('irrig')
						? 'utilities'
						: lower.includes('feed')
							? 'livestock'
							: 'supplies';
		const desc = prompt.trim().length > 6 ? prompt.trim() : 'Farm supply expense';

		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_record_finance',
				command: 'AddFinance',
				domain: 'financeAndSales',
				title: isIncome ? 'Record Farm Income' : 'Record Farm Expense',
				summary: `${isIncome ? 'Income' : 'Expense'}: ${amount} ${currency} (${category})`,
				payload: {
					type: isIncome ? 'income' : 'expense',
					category,
					amount,
					currency,
					date: todayIso(),
					description: desc,
					sourceType: 'ai_copilot'
				} satisfies Omit<FinanceRecord, 'id'>,
				status: 'pending'
			}
		};
	}

	// 7. Livestock Health / Withdrawal
	if (/\b(vaccinat|antibiotic|vet|deworm|livestock health)\b/.test(lower)) {
		const blocked = checkPolicyGate('livestockAndPlf');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const animal = garden.state.livestock[0];
		if (animal) {
			return {
				proposal: {
					id: makeId('prop'),
					tool: 'propose_log_livestock_health',
					command: 'LogLivestockHealth',
					domain: 'livestockAndPlf',
					title: `Log Health Check (${animal.name})`,
					summary: `${animal.name} · ${todayIso()}`,
					payload: {
						animalId: animal.id,
						type: /\bvaccin/.test(lower) ? 'vaccination' : 'treatment',
						description: prompt.trim(),
						severity: 'low',
						date: todayIso()
					} satisfies Omit<LivestockHealthLog, 'id'>,
					status: 'pending'
				}
			};
		}
	}

	// 8. IoT Sensor / Crew Labor / Compliance
	if (/\b(sensor|vpd|hydroponic|ec |ph reading|dissolved oxygen)\b/.test(lower)) {
		const blocked = checkPolicyGate('crewAndCompliance');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const valMatch = prompt.match(/(\d+(?:\.\d+)?)/);
		const value = valMatch ? Number(valMatch[1]) : 26.5;
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_log_sensor',
				command: 'LogSensorReading',
				domain: 'crewAndCompliance',
				title: 'Log IoT / CEA Sensor Reading',
				summary: `Reading: ${value} · ${todayIso()}`,
				payload: {
					deviceId: 'sensor_ai_1',
					plotId: firstPlot?.id ?? null,
					metric: /\bph\b/.test(lower) ? 'ph' : /\bec\b/.test(lower) ? 'ec_ms' : 'temp_c',
					value,
					recordedAt: new Date().toISOString(),
					notes: null
				} satisfies Omit<SensorReading, 'id'>,
				status: 'pending'
			}
		};
	}

	if (/\b(labor|clock in|worked|hours worked)\b/.test(lower)) {
		const blocked = checkPolicyGate('crewAndCompliance');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const worker = enterprise.state.workers[0];
		if (worker) {
			const hrsMatch = prompt.match(/(\d+(?:\.\d+)?)/);
			const hours = hrsMatch ? Number(hrsMatch[1]) : 4;
			const rate = worker.hourlyRate ?? 0;
			return {
				proposal: {
					id: makeId('prop'),
					tool: 'propose_log_labor',
					command: 'LogLabor',
					domain: 'crewAndCompliance',
					title: `Log Crew Labor (${worker.name})`,
					summary: `${hours} hrs · ${(hours * rate).toFixed(2)} ${worker.currency}`,
					payload: {
						workerId: worker.id,
						taskId: null,
						plotId: firstPlot?.id ?? null,
						cropId: null,
						date: todayIso(),
						hours,
						pieceQty: null,
						totalCost: hours * rate,
						currency: worker.currency,
						financeId: null,
						notes: prompt.trim()
					} satisfies Omit<LaborLog, 'id'>,
					status: 'pending'
				}
			};
		}
	}

	if (/\b(audit|compliance check|gap check)\b/.test(lower)) {
		const blocked = checkPolicyGate('crewAndCompliance');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const cert = enterprise.state.certifications[0];
		if (cert) {
			return {
				proposal: {
					id: makeId('prop'),
					tool: 'propose_log_compliance',
					command: 'LogCompliance',
					domain: 'crewAndCompliance',
					title: 'Log Compliance Audit Check',
					summary: `${cert.standard} · Pass`,
					payload: {
						certificationId: cert.id,
						clause: 'Field Hygiene & Traceability',
						status: 'pass',
						checkedAt: todayIso(),
						evidenceRef: null,
						notes: prompt.trim()
					} satisfies Omit<ComplianceLog, 'id'>,
					status: 'pending'
				}
			};
		}
	}

	// 9. Inventory / Harvest
	if (/\b(add inventory|add stock|restock)\b/.test(lower)) {
		const blocked = checkPolicyGate('harvestAndInventory');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const qtyMatch = prompt.match(/(\d+(?:\.\d+)?)/);
		const stock = qtyMatch ? Number(qtyMatch[1]) : 10;
		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_add_inventory',
				command: 'UpsertInventoryItem',
				domain: 'harvestAndInventory',
				title: 'Add Inventory Stock',
				summary: `${stock} kg · Supplies`,
				payload: {
					name: prompt.replace(/^(add inventory|add stock|restock)\s*/i, '').trim() || 'Farm Input',
					category: 'fertilizer',
					unit: 'kg',
					stock,
					reorderLevel: 5,
					costPerUnit: 5,
					currency
				} satisfies Omit<InventoryItem, 'id'>,
				status: 'pending'
			}
		};
	}

	if (/\b(harvest|picked|yield|log a harvest|record harvest)\b/.test(lower)) {
		const blocked = checkPolicyGate('harvestAndInventory');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const qtyMatch = prompt.match(/(\d+(?:\.\d{1,2})?)/);
		const quantity = qtyMatch ? Math.max(0.1, Number(qtyMatch[1])) : 5;
		const activePlanting =
			garden.state.plantings.find((p) => p.stage !== 'harvested') ?? garden.state.plantings[0];

		if (activePlanting) {
			const cropName =
				garden.state.crops.find((c) => c.id === activePlanting.cropId)?.name ?? 'Active crop';
			return {
				proposal: {
					id: makeId('prop'),
					tool: 'propose_log_harvest',
					command: 'AddHarvest',
					domain: 'harvestAndInventory',
					title: `Log Harvest (${cropName})`,
					summary: `${quantity} kg · Grade A · ${cropName}`,
					payload: {
						plantingId: activePlanting.id,
						cropId: activePlanting.cropId,
						plotId: activePlanting.plotId,
						quantity,
						unit: 'kg',
						quality: 'A',
						harvestedAt: todayIso(),
						notes: 'Drafted by GardenOS AI Copilot'
					} satisfies Omit<Harvest, 'id'>,
					status: 'pending'
				}
			};
		}
	}

	// 10. Task / Watering / Todo intent
	if (
		/\b(task|todo|remind|water|watering|irrigate|fertilize|weed|prune|draft a|schedule)\b/.test(
			lower
		)
	) {
		const blocked = checkPolicyGate('tasksAndPlanning');
		if (blocked) return { proposal: null, blockedReason: blocked };
		const isWater = /\b(water|watering|irrigate|irrigation)\b/.test(lower);
		const isPest = /\b(pest|bug|insect|disease)\b/.test(lower);
		const isPlant = /\b(plant|seed|sow|transplant)\b/.test(lower);

		const category: Task['category'] = isWater
			? 'irrigation'
			: isPest
				? 'pest'
				: isPlant
					? 'planting'
					: 'maintenance';

		const title = isWater
			? `Water ${firstPlot ? firstPlot.name : 'garden beds'} (morning cycle)`
			: isPest
				? `Inspect ${firstPlot ? firstPlot.name : 'crops'} for pests`
				: prompt.trim().slice(0, 72);

		return {
			proposal: {
				id: makeId('prop'),
				tool: 'propose_add_task',
				command: 'AddTask',
				domain: 'tasksAndPlanning',
				title: 'Create Farm Task',
				summary: `${title} · Due ${tomorrowIso()}`,
				payload: {
					title,
					description: `Drafted from prompt: "${prompt.trim()}"`,
					status: 'todo',
					priority: isWater || isPest ? 'high' : 'medium',
					dueAt: tomorrowIso(),
					plotId: firstPlot?.id,
					category
				} satisfies Omit<Task, 'id'>,
				status: 'pending'
			}
		};
	}

	return { proposal: null };
}

/** Offline local-assistant response builder so Copilot works out of the box with zero setup. */
function buildLocalOfflineReply(
	prompt: string,
	scoped: ReturnType<typeof buildScopedFarmContext>,
	proposal: AiProposal | null,
	blockedReason?: string,
	fallbackReason?: string
): string {
	const parts: string[] = [];
	const lower = prompt.toLowerCase();

	if (fallbackReason) {
		parts.push(`*(Offline Local Assistant — ${fallbackReason})*`);
	}

	if (blockedReason) {
		parts.push(
			`⛔ **Blocked by your AI Policy:** ${blockedReason}\n\nYou can adjust this anytime in **Settings → AI Assistant**.`
		);
		return parts.join('\n\n');
	}

	if (proposal) {
		if (proposal.tool === 'propose_init_garden') {
			const p = proposal.payload as {
				totalArea?: number;
				areaUnit?: string;
				plots?: Omit<Plot, 'id'>[];
				crops?: Omit<CropVariety, 'id'>[];
				tasks?: Omit<Task, 'id'>[];
			};
			const plots = p.plots ?? [];
			const crops = p.crops ?? [];
			const rows = plots
				.map((pl, idx) => {
					const c = crops[idx];
					return `| ${pl.name} | ${pl.area} ${pl.areaUnit} | ${c?.name ?? '-'} | ${c ? `${c.daysToMaturity}d` : '-'} |`;
				})
				.join('\n');

			parts.push(`## Starter Garden Plan (${p.totalArea ?? 48} ${p.areaUnit ?? 'm²'})`);
			parts.push(`| Bed / Plot | Area | Starter Crop | Harvest |\n| :--- | ---: | :--- | ---: |\n${rows}`);
			parts.push(
				'```chart\n' +
					JSON.stringify({
						type: 'bar',
						title: `Bed Allocation (${p.areaUnit ?? 'm²'})`,
						unit: p.areaUnit ?? 'm²',
						data: plots.map((pl) => ({ label: pl.name.split('·')[0].trim(), value: pl.area }))
					}) +
					'\n```'
			);
			parts.push(
				`Review the **${proposal.title}** card below and click **Approve & Apply** to create all 4 beds, 4 crops, 4 plantings, and 3 starter tasks in one step.`
			);
			return parts.join('\n\n');
		}
		const verb = proposal.tool === 'propose_navigate' ? 'Approve & Open' : 'Approve & Apply';
		parts.push(
			`I prepared a **${proposal.title}** proposal below. Nothing has been changed yet — review the payload and click **${verb}** or **Reject**.`
		);
		return parts.join('\n\n');
	}

	if (/\b(summar|overview|status|farm|report|chart|table|what'?s growing|hello|hi)\b/.test(lower)) {
		const { counts } = scoped;
		const p = settings.value.ai.privacy;
		const rows: string[] = [];
		const chartData: { label: string; value: number }[] = [];

		if (p.sharePlotsAndCrops) {
			rows.push(`| Plots | ${counts.plots} | Shared |`);
			rows.push(`| Crop Varieties | ${counts.crops} | Shared |`);
			rows.push(`| Active Plantings | ${counts.plantings} | Shared |`);
			rows.push(`| Open Tasks | ${counts.tasksOpen} | Shared |`);
			chartData.push(
				{ label: 'Plots', value: counts.plots },
				{ label: 'Crops', value: counts.crops },
				{ label: 'Plantings', value: counts.plantings },
				{ label: 'Open Tasks', value: counts.tasksOpen }
			);
		}
		if (p.shareHarvests) {
			rows.push(`| Harvest Logs | ${counts.harvests} | Shared |`);
			chartData.push({ label: 'Harvests', value: counts.harvests });
		}
		if (p.shareAgronomy) {
			rows.push(`| Pest Sightings | ${counts.pestSightings} | Shared |`);
			rows.push(`| Active PHI Locks | ${counts.activePhiLocks} | Shared |`);
		}
		if (p.shareLivestock) {
			rows.push(`| Livestock Head | ${counts.livestockCount} | Shared |`);
			chartData.push({ label: 'Livestock', value: counts.livestockCount });
		}
		if (p.shareFinance) {
			const net = counts.financeIncome - counts.financeExpense;
			rows.push(
				`| Net Finance (${settings.value.locale.currency}) | ${net.toFixed(2)} | Shared |`
			);
		}
		if (p.shareSalesCustomers) {
			rows.push(`| Sale Orders | ${counts.ordersCount} | Shared |`);
			chartData.push({ label: 'Orders', value: counts.ordersCount });
		}
		if (p.shareCrewCompliance) {
			rows.push(`| Crew Workers | ${counts.workersCount} | Shared |`);
		}

		parts.push(`## ${garden.state.farm.name || 'My Garden'} — Farm Overview`);

		if (rows.length > 0) {
			parts.push(`| Module / Metric | Value | Privacy |\n| :--- | ---: | :---: |\n${rows.join('\n')}`);
		}

		if (chartData.length > 0) {
			parts.push(
				'```chart\n' +
					JSON.stringify({
						type: 'bar',
						title: 'Active Farm Snapshot',
						data: chartData
					}) +
					'\n```'
			);
		}

		parts.push(
			`> Try *"Open POS"*, *"Draft a watering task"*, *"Log pest sighting"*, *"Log a harvest"*, or *"Record an expense of 30 for seeds"*.`
		);
		return parts.join('\n\n');
	}

	parts.push(
		`I respect your active Privacy Scopes & Domain Policies. Ask me to summarize your farm, open any page (*"Open Marketplace"*), or draft actions across tasks, plots, pests/PHI, harvests, livestock, finance, or sensors.`
	);
	parts.push(`Current scoped context:\n${scoped.contextText}`);
	return parts.join('\n\n');
}

class AiAssistantStore {
	open = $state(false);
	busy = $state(false);
	messages = $state<AiChatMessage[]>([]);
	auditLog = $state<AiAuditEntry[]>([]);
	sessions = $state<AiSessionSummary[]>([]);
	activeSessionId = $state<string | null>(null);
	promptHistory = $state<string[]>([]);
	private abortController: AbortController | null = null;
	private sessionMessages = new Map<string, AiChatMessage[]>();
	private sessionsLoaded = false;

	loadAuditLog() {
		if (!browser) return;
		try {
			const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) {
				this.auditLog = parsed.slice(0, MAX_AUDIT_ENTRIES);
			}
		} catch {
			/* ignore corrupt audit log */
		}
	}

	private saveAuditLog() {
		if (!browser) return;
		try {
			window.localStorage.setItem(
				AUDIT_STORAGE_KEY,
				JSON.stringify(this.auditLog.slice(0, MAX_AUDIT_ENTRIES))
			);
		} catch {
			/* ignore unavailable storage */
		}
	}

	clearAuditLog() {
		this.auditLog = [];
		if (browser) {
			try {
				window.localStorage.removeItem(AUDIT_STORAGE_KEY);
			} catch {
				/* ignore */
			}
		}
	}

	private cloneMessages(messages: AiChatMessage[]): AiChatMessage[] {
		return messages.map((m) => ({
			...m,
			attachments: m.attachments?.map((a) => ({ ...a })),
			toolTraces: m.toolTraces?.map((trace) => ({ ...trace })),
			proposals: m.proposals?.map((p) => ({ ...p, payload: { ...p.payload } }))
		}));
	}

	private messagesForStorage(messages: AiChatMessage[]): AiChatMessage[] {
		return this.cloneMessages(messages)
			.slice(-MAX_MESSAGES_PER_SESSION)
			.map((m) => ({
				...m,
				streaming: false,
				attachments: m.attachments?.map((a) => ({
					...a,
					dataUrl: undefined,
					textPreview: a.textPreview ? a.textPreview.slice(0, 400) : undefined
				}))
			}));
	}

	private titleFromPrompt(prompt: string): string {
		const text = prompt.replace(/\s+/g, ' ').trim();
		if (!text) return 'New conversation';
		return text.length > 48 ? `${text.slice(0, 48)}…` : text;
	}

	private ensureSession(prompt: string) {
		if (this.activeSessionId) return;
		const now = new Date().toISOString();
		const id = makeId('sess');
		this.activeSessionId = id;
		this.sessions = [
			{
				id,
				title: this.titleFromPrompt(prompt),
				createdAt: now,
				updatedAt: now,
				messageCount: this.messages.length,
				pinned: false
			},
			...this.sessions
		].slice(0, MAX_SESSIONS);
		this.sortSessions();
		const valid = new Set(this.sessions.map((s) => s.id));
		for (const key of this.sessionMessages.keys()) {
			if (!valid.has(key)) this.sessionMessages.delete(key);
		}
	}

	private sortSessions() {
		this.sessions = [...this.sessions].sort((a, b) => {
			const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
			if (pinDiff !== 0) return pinDiff;
			return b.updatedAt.localeCompare(a.updatedAt);
		});
	}

	private snapshotActiveSession() {
		if (!this.activeSessionId) return;
		const index = this.sessions.findIndex((s) => s.id === this.activeSessionId);
		if (index === -1) return;
		const firstUser = this.messages.find((m) => m.role === 'user' && m.content.trim());
		const title =
			this.sessions[index].customTitle || !firstUser
				? this.sessions[index].title
				: this.titleFromPrompt(firstUser.content);
		this.sessionMessages.set(this.activeSessionId, this.cloneMessages(this.messages));
		const updated: AiSessionSummary = {
			...this.sessions[index],
			title,
			updatedAt: new Date().toISOString(),
			messageCount: this.messages.length
		};
		this.sessions = this.sessions.map((s) => (s.id === updated.id ? updated : s));
		this.sortSessions();
	}

	private persistSessions() {
		if (!browser) return;
		this.snapshotActiveSession();
		const records: AiSessionRecord[] = this.sessions.map((s) => ({
			...s,
			messages: this.messagesForStorage(this.sessionMessages.get(s.id) ?? [])
		}));
		const payload: AiSessionsSnapshot = {
			version: 1,
			activeSessionId: this.activeSessionId,
			sessions: records
		};
		const write = () => window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(payload));
		try {
			write();
		} catch {
			try {
				payload.sessions = payload.sessions.slice(0, 10);
				write();
			} catch {
				/* ignore unavailable storage */
			}
		}
	}

	private persistPromptHistory() {
		if (!browser) return;
		try {
			window.localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify(this.promptHistory));
		} catch {
			/* ignore unavailable storage */
		}
	}

	/** Restore device-local conversation sessions and prompt history. */
	loadSessions() {
		if (!browser || this.sessionsLoaded) return;
		this.sessionsLoaded = true;

		try {
			const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as AiSessionsSnapshot;
				if (parsed && Array.isArray(parsed.sessions)) {
					const summaries: AiSessionSummary[] = [];
					for (const record of parsed.sessions) {
						if (!record || typeof record.id !== 'string') continue;
						const messages = Array.isArray(record.messages)
							? record.messages.slice(-MAX_MESSAGES_PER_SESSION)
							: [];
						this.sessionMessages.set(record.id, messages);
						summaries.push({
							id: record.id,
							title:
								typeof record.title === 'string' && record.title.trim()
									? record.title
									: 'New conversation',
							createdAt: record.createdAt ?? new Date().toISOString(),
							updatedAt: record.updatedAt ?? record.createdAt ?? new Date().toISOString(),
							messageCount:
								Number.isFinite(record.messageCount) && record.messageCount > 0
									? record.messageCount
									: messages.length,
							pinned: Boolean(record.pinned),
							customTitle: Boolean(record.customTitle)
						});
					}
					this.sessions = summaries.slice(0, MAX_SESSIONS);
					this.sortSessions();
					const active =
						parsed.activeSessionId &&
						summaries.some((s) => s.id === parsed.activeSessionId)
							? parsed.activeSessionId
							: null;
					this.activeSessionId = active;
					if (active) {
						this.messages = this.cloneMessages(this.sessionMessages.get(active) ?? []);
					}
				}
			}
		} catch {
			/* ignore corrupt sessions */
		}

		try {
			const raw = window.localStorage.getItem(PROMPTS_STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as unknown;
				if (Array.isArray(parsed)) {
					this.promptHistory = parsed
						.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
						.slice(0, MAX_PROMPT_HISTORY);
				}
			}
		} catch {
			/* ignore corrupt prompt history */
		}
	}

	private recordPrompt(prompt: string) {
		const text = prompt.trim();
		if (!text) return;
		this.promptHistory = [text, ...this.promptHistory.filter((p) => p !== text)].slice(
			0,
			MAX_PROMPT_HISTORY
		);
		this.persistPromptHistory();
	}

	clearPromptHistory() {
		this.promptHistory = [];
		if (browser) {
			try {
				window.localStorage.removeItem(PROMPTS_STORAGE_KEY);
			} catch {
				/* ignore */
			}
		}
	}

	newChat() {
		if (this.busy) this.stop();
		this.snapshotActiveSession();
		this.activeSessionId = null;
		this.messages = [];
		this.persistSessions();
	}

	selectSession(id: string) {
		if (id === this.activeSessionId) return;
		if (this.busy) this.stop();
		const stored = this.sessionMessages.get(id);
		if (!stored) return;
		this.snapshotActiveSession();
		this.activeSessionId = id;
		this.messages = this.cloneMessages(stored);
		this.persistSessions();
	}

	deleteSession(id: string) {
		if (this.busy && this.activeSessionId === id) this.stop();
		this.sessionMessages.delete(id);
		this.sessions = this.sessions.filter((s) => s.id !== id);
		if (this.activeSessionId === id) {
			this.activeSessionId = null;
			this.messages = [];
		}
		this.persistSessions();
	}

	renameSession(id: string, title: string) {
		const nextTitle = title.replace(/\s+/g, ' ').trim();
		if (!nextTitle) return;
		this.sessions = this.sessions.map((s) =>
			s.id === id ? { ...s, title: nextTitle, customTitle: true } : s
		);
		this.persistSessions();
	}

	togglePinSession(id: string) {
		this.sessions = this.sessions.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
		this.sortSessions();
		this.persistSessions();
	}

	toggleDrawer(next?: boolean) {
		this.open = next ?? !this.open;
	}

	clearChat() {
		if (this.activeSessionId) {
			this.deleteSession(this.activeSessionId);
		} else {
			this.messages = [];
		}
	}

	/** Cancel the in-flight AI response and keep any partial text. */
	stop() {
		if (!this.busy) return;
		this.abortController?.abort();
		this.abortController = null;
		this.messages = this.messages
			.map((m) => (m.streaming ? { ...m, streaming: false } : m))
			.filter((m) => m.role !== 'assistant' || m.content.trim().length > 0);
		this.busy = false;
		this.persistSessions();
		ui.toast({ title: t('ai.stopped') });
	}

	private finalizeStreamMessage(id: string) {
		this.messages = this.messages
			.map((m) => (m.id === id ? { ...m, streaming: false } : m))
			.filter((m) => m.id !== id || m.content.trim().length > 0);
	}

	private isAborted(signal: AbortSignal): boolean {
		return signal.aborted;
	}

	/** Allow the user to tweak proposal fields inline before clicking Approve & Apply. */
	updateProposalPayload(messageId: string, proposalId: string, patch: Record<string, unknown>) {
		const msg = this.messages.find((m) => m.id === messageId);
		const prop = msg?.proposals?.find((p) => p.id === proposalId);
		if (!msg || !prop || prop.status !== 'pending') return;
		prop.payload = { ...prop.payload, ...patch };
	}

	/** Explicit Human-in-the-Loop approval: ONLY path that executes AI actions or app mutations. */
	approveProposal(messageId: string, proposalId: string) {
		const msg = this.messages.find((m) => m.id === messageId);
		const prop = msg?.proposals?.find((p) => p.id === proposalId);
		if (!msg || !prop || prop.status !== 'pending') return;

		// Re-verify policy at approval time
		const blocked = checkPolicyGate(prop.domain);
		if (blocked) {
			ui.toast({ title: 'Blocked by AI Policy', description: blocked });
			return;
		}

		const p = prop.payload as Record<string, unknown>;
		switch (prop.tool) {
			case 'propose_navigate':
				if (typeof p.route === 'string') void goto(p.route);
				break;
			case 'propose_init_garden': {
				const plots = (p.plots as Omit<Plot, 'id'>[] | undefined) ?? [];
				const crops = (p.crops as Omit<CropVariety, 'id'>[] | undefined) ?? [];
				const tasks = (p.tasks as Omit<Task, 'id'>[] | undefined) ?? [];
				const createdPlots = plots.map((pl) => garden.addPlot(pl));
				const createdCrops = crops.map((cr) => garden.addCrop(cr));
				const count = Math.min(createdPlots.length, createdCrops.length);
				for (let i = 0; i < count; i++) {
					const crop = createdCrops[i];
					garden.addPlanting({
						plotId: createdPlots[i].id,
						cropId: crop.id,
						method: 'seed',
						stage: 'seeded',
						quantity: Math.max(10, Math.round(createdPlots[i].area * 4)),
						unit: 'piece',
						plantedAt: todayIso(),
						expectedHarvest: addDaysIso(crop.daysToMaturity),
						notes: 'Initialized via GardenOS AI Starter Plan'
					});
				}
				for (const tk of tasks) {
					garden.addTask({
						...tk,
						plotId: tk.plotId ?? createdPlots[0]?.id
					});
				}
				break;
			}
			case 'propose_add_task':
				garden.addTask(p as unknown as Omit<Task, 'id'>);
				break;
			case 'propose_add_plot':
				garden.addPlot(p as unknown as Omit<Plot, 'id'>);
				break;
			case 'propose_add_crop':
				garden.addCrop(p as unknown as Omit<CropVariety, 'id'>);
				break;
			case 'propose_log_activity':
				garden.addActivity(p as unknown as Omit<PlantingActivity, 'id'>);
				break;
			case 'propose_log_pest_sighting':
				agronomy.addPestSighting(p as unknown as Omit<PestSighting, 'id'>);
				break;
			case 'propose_log_treatment':
				agronomy.addTreatment(p as unknown as Parameters<typeof agronomy.addTreatment>[0]);
				break;
			case 'propose_log_soil_test':
				agronomy.addSoilTest(p as unknown as Omit<SoilTest, 'id'>);
				break;
			case 'propose_log_harvest':
				garden.addHarvest(p as unknown as Omit<Harvest, 'id'>);
				break;
			case 'propose_add_inventory':
				garden.addInventory(p as unknown as Omit<InventoryItem, 'id'>);
				break;
			case 'propose_log_livestock_health':
				garden.addHealthLog(p as unknown as Omit<LivestockHealthLog, 'id'>);
				break;
			case 'propose_record_finance':
				garden.addFinance(p as unknown as Omit<FinanceRecord, 'id'>);
				break;
			case 'propose_upsert_customer':
				sales.upsertCustomer(p as unknown as Parameters<typeof sales.upsertCustomer>[0]);
				break;
			case 'propose_log_price_quote':
				sales.addPriceQuote(p as unknown as Omit<PriceQuote, 'id'>);
				break;
			case 'propose_log_sensor':
				enterprise.logSensorReading(p as unknown as Omit<SensorReading, 'id'>);
				break;
			case 'propose_log_labor':
				enterprise.logLabor(p as unknown as Parameters<typeof enterprise.logLabor>[0], false);
				break;
			case 'propose_log_compliance':
				enterprise.logCompliance(p as unknown as Omit<ComplianceLog, 'id'>);
				break;
		}

		const now = new Date().toISOString();
		prop.status = 'approved';
		prop.decidedAt = now;

		this.auditLog = [
			{
				id: makeId('aud'),
				timestamp: now,
				tool: prop.tool,
				command: prop.command,
				summary: prop.summary,
				decision: 'approved' as const,
				mode: msg.source ?? 'local-offline'
			},
			...this.auditLog
		].slice(0, MAX_AUDIT_ENTRIES);
		this.saveAuditLog();

		this.persistSessions();
		ui.toast({ title: `Applied: ${prop.title}` });
	}

	/** Explicit Human-in-the-Loop rejection: cancels without mutating farm state. */
	rejectProposal(messageId: string, proposalId: string) {
		const msg = this.messages.find((m) => m.id === messageId);
		const prop = msg?.proposals?.find((p) => p.id === proposalId);
		if (!msg || !prop || prop.status !== 'pending') return;

		const now = new Date().toISOString();
		prop.status = 'rejected';
		prop.decidedAt = now;

		this.auditLog = [
			{
				id: makeId('aud'),
				timestamp: now,
				tool: prop.tool,
				command: prop.command,
				summary: prop.summary,
				decision: 'rejected' as const,
				mode: msg.source ?? 'local-offline'
			},
			...this.auditLog
		].slice(0, MAX_AUDIT_ENTRIES);
		this.saveAuditLog();

		this.persistSessions();
		ui.toast({ title: `Rejected: ${prop.title}` });
	}

	/** Send a chat message (with optional image/file attachments) using active provider mode. */
	async sendMessage(rawPrompt: string, attachments: AiAttachment[] = []) {
		const trimmed = rawPrompt.trim();
		const hasAttachments = attachments.length > 0;
		if ((!trimmed && !hasAttachments) || this.busy) return;

		const prompt =
			trimmed ||
			(attachments.some((a) => a.kind === 'image')
				? 'Analyze this farm photo and suggest next actions.'
				: `Review attached file(s): ${attachments.map((a) => a.name).join(', ')}`);

		const userMsg: AiChatMessage = {
			id: makeId('msg'),
			role: 'user',
			content: prompt,
			createdAt: new Date().toISOString(),
			attachments: hasAttachments ? attachments : undefined
		};
		this.messages = [...this.messages, userMsg];
		this.ensureSession(prompt);
		this.recordPrompt(prompt);
		const controller = new AbortController();
		this.abortController = controller;
		this.busy = true;

		try {
			const scoped = buildScopedFarmContext();
			const fileContext = attachments
				.filter((a) => a.kind === 'file' && a.textPreview)
				.map((a) => `[Attached file: ${a.name}]\n${a.textPreview!.slice(0, 2000)}`)
				.join('\n\n');
			const fullContext = fileContext ? `${scoped.contextText}\n\n${fileContext}` : scoped.contextText;

			const { proposal, blockedReason } = detectAppProposal(prompt);
			const proposals = proposal ? [proposal] : undefined;

			const aiCfg = settings.value.ai;
			let content = '';
			let source: AiChatMessage['source'] = 'local-offline';

			if (blockedReason) {
				content = buildLocalOfflineReply(prompt, scoped, null, blockedReason);
			} else if (aiCfg.mode === 'bdgo') {
				const base = aiCfg.bdgo.baseUrl.trim().replace(/\/+$/, '');
				if (base) {
					const streamId = makeId('msg');
					const streamMsg: AiChatMessage = {
						id: streamId,
						role: 'assistant',
						content: '',
						createdAt: new Date().toISOString(),
						source: 'bdgo',
						streaming: true,
						toolTraces: scoped.traces
					};
					this.messages = [...this.messages, streamMsg];

					try {
						content = await this.callBdgo(
							fullContext,
							(_delta, fullText) => {
								if (controller.signal.aborted) return;
								this.messages = this.messages.map((m) =>
									m.id === streamId ? { ...m, content: fullText } : m
								);
							},
							controller.signal
						);
						if (controller.signal.aborted) {
							this.finalizeStreamMessage(streamId);
							return;
						}
						this.messages = this.messages.map((m) =>
							m.id === streamId
								? { ...m, content, streaming: false, proposals }
								: m
						);
						return;
					} catch (err) {
						if (this.isAborted(controller.signal)) {
							this.finalizeStreamMessage(streamId);
							return;
						}
						const reason =
							err instanceof Error ? err.message : 'bdgo-ai-service unreachable';
						const fallback = buildLocalOfflineReply(prompt, scoped, proposal, undefined, reason);
						this.messages = this.messages.map((m) =>
							m.id === streamId
								? {
										...m,
										content: fallback,
										source: 'local-offline',
										streaming: false,
										proposals
									}
								: m
						);
						return;
					}
				} else {
					content = buildLocalOfflineReply(prompt, scoped, proposal);
				}
			} else {
				const provider = aiCfg.custom.provider;
				const preset = CUSTOM_PROVIDER_PRESETS[provider];
				const apiKey = aiSecrets.getKey(provider);
				const base = aiCfg.custom.baseUrl.trim().replace(/\/+$/, '');

				if (base && (!preset.requiresKey || apiKey)) {
					try {
						content = await this.callCustomProvider(
							base,
							apiKey,
							fullContext,
							controller.signal
						);
						source = 'custom';
					} catch {
						if (this.isAborted(controller.signal)) return;
						content = buildLocalOfflineReply(
							prompt,
							scoped,
							proposal,
							undefined,
							`${preset.label} unreachable or CORS-blocked`
						);
					}
				} else {
					content = buildLocalOfflineReply(
						prompt,
						scoped,
						proposal,
						undefined,
						preset.requiresKey && !apiKey ? `No ${preset.label} API key set` : undefined
					);
				}
			}

			const assistantMsg: AiChatMessage = {
				id: makeId('msg'),
				role: 'assistant',
				content,
				createdAt: new Date().toISOString(),
				source,
				toolTraces: scoped.traces,
				proposals
			};
			if (controller.signal.aborted) return;
			this.messages = [...this.messages, assistantMsg];
		} finally {
			if (this.abortController === controller) {
				this.abortController = null;
				this.busy = false;
				this.persistSessions();
			}
		}
	}

	private async callBdgo(
		contextText: string,
		onDelta?: (delta: string, fullText: string) => void,
		signal?: AbortSignal
	): Promise<string> {
		// Standard rule: NEVER include role: 'system' in bdgo messages array.
		const chatMessages: BdgoChatMessage[] = this.messages
			.filter((m) => !m.streaming && m.content.trim().length > 0)
			.slice(-8)
			.map((m) => {
				const images = (m.attachments ?? []).filter((a) => a.kind === 'image' && a.dataUrl);
				if (m.role === 'user' && images.length > 0) {
					const parts: BdgoContentPart[] = [
						{ type: 'text', text: m.content },
						...images.map((img) => ({
							type: 'image' as const,
							imageUrl: img.dataUrl!,
							mimeType: img.mimeType
						}))
					];
					return { role: 'user', content: parts };
				}
				return { role: m.role, content: m.content };
			});

		const formattedContext =
			'Format replies cleanly with Markdown headings, tables, checklists (- [ ]), and optional ```chart JSON blocks ({"type":"bar"|"line"|"donut","title":"...","unit":"...","data":[{"label":"...","value":10}]}).\n\n' +
			contextText;

		return await bdgoAi.chat({
			context: formattedContext,
			messages: chatMessages,
			onDelta,
			signal
		});
	}

	private async callCustomProvider(
		baseUrl: string,
		apiKey: string,
		contextText: string,
		signal?: AbortSignal
	): Promise<string> {
		const custom = settings.value.ai.custom;
		const systemPrompt =
			'You are GardenOS AI, a concise, practical farm & garden assistant. Never fabricate farm data outside the provided context. Obey any User Custom Policy Rules strictly. All farm mutations require explicit user confirmation. Format answers cleanly using Markdown headings, tables, and optional ```chart JSON blocks ({"type":"bar"|"line"|"donut","title":"...","unit":"...","data":[{"label":"...","value":10}]}).\n\n' +
			contextText;

		const recent = this.messages.slice(-8);

		if (custom.provider === 'anthropic') {
			const anthropicMessages = recent.map((m) => {
				const images = (m.attachments ?? []).filter((a) => a.kind === 'image' && a.dataUrl);
				if (m.role === 'user' && images.length > 0) {
					return {
						role: 'user',
						content: [
							...images.map((img) => ({
								type: 'image',
								source: {
									type: 'base64',
									media_type: img.mimeType || 'image/jpeg',
									data: img.dataUrl!.split(',')[1] ?? ''
								}
							})),
							{ type: 'text', text: m.content }
						]
					};
				}
				return { role: m.role, content: m.content };
			});

			const res = await fetch(`${baseUrl}/messages`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'x-api-key': apiKey,
					'anthropic-version': '2023-06-01',
					'anthropic-dangerous-direct-browser-access': 'true'
				},
				body: JSON.stringify({
					model: custom.model || 'claude-sonnet-4-20250514',
					max_tokens: custom.maxOutputTokens || 2048,
					temperature: custom.temperature ?? 0.3,
					system: systemPrompt,
					messages: anthropicMessages
				}),
				signal
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			return data?.content?.[0]?.text ?? 'Received response from Claude.';
		}

		const openAiMessages = recent.map((m) => {
			const images = (m.attachments ?? []).filter((a) => a.kind === 'image' && a.dataUrl);
			if (m.role === 'user' && images.length > 0) {
				return {
					role: 'user',
					content: [
						{ type: 'text', text: m.content },
						...images.map((img) => ({
							type: 'image_url',
							image_url: { url: img.dataUrl! }
						}))
					]
				};
			}
			return { role: m.role, content: m.content };
		});

		const headers: Record<string, string> = { 'Content-Type': 'application/json' };
		if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

		const res = await fetch(`${baseUrl}/chat/completions`, {
			method: 'POST',
			headers,
			body: JSON.stringify({
				model: custom.model,
				temperature: custom.temperature ?? 0.3,
				max_tokens: custom.maxOutputTokens || 2048,
				messages: [{ role: 'system', content: systemPrompt }, ...openAiMessages]
			}),
			signal
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const data = await res.json();
		return data?.choices?.[0]?.message?.content ?? 'Received response from custom provider.';
	}

	/** Minimal connection check for /settings/ai Test Connection button. */
	async testConnection(): Promise<ConnectionTestResult> {
		const aiCfg = settings.value.ai;
		const started = performance.now();

		if (aiCfg.mode === 'bdgo') {
			const ok = await bdgoAi.autoConnect(true);
			const latencyMs = Math.round(performance.now() - started);
			if (ok) {
				const modelSummary = bdgoAi.models.length
					? ` · ${bdgoAi.models.length} models`
					: '';
				const balSummary =
					bdgoAi.balanceUnits !== null ? ` · ${bdgoAi.balanceUnits} credits` : '';
				return {
					ok: true,
					status: 'connected',
					message: `Auto-connected to bdgo-ai-service (${latencyMs} ms${modelSummary}${balSummary})`,
					latencyMs
				};
			}
			return {
				ok: false,
				status: bdgoAi.status === 'auth-required' ? 'invalid_key' : 'unreachable',
				message:
					bdgoAi.lastError ??
					'Could not reach bdgo-ai-service (offline local assistant remains active).',
				latencyMs
			};
		}

		const provider = aiCfg.custom.provider;
		const preset = CUSTOM_PROVIDER_PRESETS[provider];
		const apiKey = aiSecrets.getKey(provider);
		const base = aiCfg.custom.baseUrl.trim().replace(/\/+$/, '');

		if (preset.requiresKey && !apiKey) {
			return {
				ok: false,
				status: 'missing_key',
				message: `Enter your ${preset.label} API key first (stored locally on this device only).`
			};
		}
		if (!base) {
			return {
				ok: false,
				status: 'unreachable',
				message: 'Enter a Base URL for your custom provider.'
			};
		}

		try {
			let res: Response;
			if (provider === 'anthropic') {
				res = await fetch(`${base}/messages`, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'x-api-key': apiKey,
						'anthropic-version': '2023-06-01',
						'anthropic-dangerous-direct-browser-access': 'true'
					},
					body: JSON.stringify({
						model: aiCfg.custom.model || preset.defaultModel,
						max_tokens: 1,
						messages: [{ role: 'user', content: 'ping' }]
					})
				});
			} else {
				const headers: Record<string, string> = {};
				if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
				res = await fetch(`${base}/models`, { method: 'GET', headers });
			}

			const latencyMs = Math.round(performance.now() - started);
			if (res.ok) {
				return {
					ok: true,
					status: 'connected',
					message: `Connected to ${preset.label} (${latencyMs} ms)`,
					latencyMs
				};
			}
			if (res.status === 401 || res.status === 403) {
				return {
					ok: false,
					status: 'invalid_key',
					message: `Invalid API key for ${preset.label} (HTTP ${res.status}).`,
					latencyMs
				};
			}
			return {
				ok: false,
				status: 'unreachable',
				message: `${preset.label} returned HTTP ${res.status}.`,
				latencyMs
			};
		} catch {
			return {
				ok: false,
				status: 'cors_blocked',
				message:
					provider === 'ollama'
						? 'CORS blocked or Ollama not running. Start Ollama with OLLAMA_ORIGINS=*.'
						: 'Request blocked by browser CORS or network unreachable. Try Option 1 (bdgo-ai-service) or a CORS-enabled endpoint.'
			};
		}
	}
}

export const aiAssistant = new AiAssistantStore();
