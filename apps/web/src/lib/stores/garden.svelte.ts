import type {
	GardenState,
	Plot,
	CropVariety,
	Planting,
	Harvest,
	Task,
	InventoryItem,
	FinanceRecord,
	ActivityItem,
	GrowthStage,
	StageHistoryEntry,
	LivestockProfile,
	LivestockHealthLog,
	LivestockProductionLog,
	FarmAsset,
	MaintenanceLog,
	PlantingActivity,
	LivestockMovement,
	Orchard,
	OrchardTree,
	TreeHarvest
} from '$lib/types/garden';
import { emptyState } from '$lib/utils/emptyState';
import { financeCategoryLabel } from '$lib/utils/i18n.svelte';
import {
	plotEvent,
	cropEvent,
	plantingEvent,
	harvestEvent,
	taskEvent,
	inventoryEvent,
	financeEvent,
	livestockEvent,
	livestockHealthEvent,
	livestockProductionEvent,
	livestockMovementEvent,
	farmAssetEvent,
	maintenanceLogEvent,
	growthLogEvent,
	orchardEvent,
	orchardTreeEvent,
	treeHarvestEvent
} from '$lib/utils/event-builders';
import { nostr } from './nostr.svelte';
import { GARDEN_KINDS } from '$lib/types/garden-kinds';

/**
 * GardenOS reactive store — the CRUD seam.
 * Today it mutates local state (seeded); the Nostr adapter republishes each
 * mutation as a signed event. Pages never touch persistence directly.
 */

const STAGE_ORDER: GrowthStage[] = [
	'planned',
	'seeded',
	'germinating',
	'seedling',
	'vegetative',
	'flowering',
	'fruiting',
	'ready',
	'harvested'
];

let uid = 0;
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(uid++).toString(36)}`;

function clamp(n: number, min = 0, max = 100) {
	return Math.max(min, Math.min(max, n));
}

function recordStage(
	history: StageHistoryEntry[] | undefined,
	stage: GrowthStage,
	at = new Date().toISOString()
): StageHistoryEntry[] {
	const base = history ?? [];
	const last = base[base.length - 1];
	if (last && last.stage === stage) return base;
	return [...base, { stage, at }];
}

function keyBy<T>(arr: T[], key: keyof T): Record<string, T> {
	return Object.fromEntries(arr.map((x) => [String(x[key]), x]));
}

function formatRel(iso: string): string {
	const diff = Date.now() - new Date(iso).getTime();
	const day = 86_400_000;
	if (diff < 0) {
		const d = Math.round(-diff / day);
		return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d}d`;
	}
	const d = Math.round(diff / day);
	if (d === 0) return 'Today';
	if (d === 1) return 'Yesterday';
	if (d < 7) return `${d}d ago`;
	return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function buildFinanceTrend(finance: FinanceRecord[], months: number) {
	const out: { label: string; income: number; expense: number }[] = [];
	const now = new Date();
	for (let i = months - 1; i >= 0; i--) {
		const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
		const label = d.toLocaleString('en-US', { month: 'short' });
		const monthFinance = finance.filter((f) => {
			const fd = new Date(f.date);
			return fd.getFullYear() === d.getFullYear() && fd.getMonth() === d.getMonth();
		});
		out.push({
			label,
			income: monthFinance.filter((f) => f.type === 'income').reduce((s, f) => s + f.amount, 0),
			expense: monthFinance.filter((f) => f.type === 'expense').reduce((s, f) => s + f.amount, 0)
		});
	}
	return out;
}

function buildActivity(state: GardenState): ActivityItem[] {
	const items: ActivityItem[] = [];

	for (const h of [...state.harvests]
		.sort((a, b) => b.harvestedAt.localeCompare(a.harvestedAt))
		.slice(0, 6)) {
		const crop = state.crops.find((c) => c.id === h.cropId);
		items.push({
			id: `act_h_${h.id}`,
			kind: 'harvest',
			title: `Harvested ${crop?.name ?? 'crop'}`,
			detail: `${formatRel(h.harvestedAt)} · Quality ${h.quality}`,
			amount: h.quantity,
			amountUnit: h.unit,
			positive: true,
			at: h.harvestedAt,
			icon: 'shopping-basket'
		});
	}

	for (const p of [...state.plantings]
		.sort((a, b) => b.plantedAt.localeCompare(a.plantedAt))
		.slice(0, 4)) {
		const crop = state.crops.find((c) => c.id === p.cropId);
		items.push({
			id: `act_p_${p.id}`,
			kind: 'planting',
			title: `${crop?.name ?? 'Crop'} planted`,
			detail: `${formatRel(p.plantedAt)} · ${p.stage}`,
			at: p.plantedAt,
			icon: 'sprout'
		});
	}

	for (const f of [...state.finance].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)) {
		items.push({
			id: `act_f_${f.id}`,
			kind: 'finance',
			title: f.description ?? financeCategoryLabel(f.category),
			detail: `${formatRel(f.date)} · ${financeCategoryLabel(f.category)}`,
			amount: f.amount,
			positive: f.type === 'income',
			at: f.date,
			icon: f.type === 'income' ? 'arrow-down-left' : 'arrow-up-right'
		});
	}

	for (const t of state.tasks.filter((x) => x.status === 'done').slice(0, 3)) {
		items.push({
			id: `act_t_${t.id}`,
			kind: 'task',
			title: `Task completed: ${t.title}`,
			detail: t.assignee ? `Done by ${t.assignee}` : 'Completed',
			at: t.dueAt ?? new Date().toISOString(),
			icon: 'check-circle-2',
			positive: true
		});
	}

	for (const m of [...state.maintenanceLogs]
		.sort((a, b) => b.date.localeCompare(a.date))
		.slice(0, 4)) {
		const asset = state.assets.find((a) => a.id === m.assetId);
		items.push({
			id: `act_m_${m.id}`,
			kind: 'input',
			title: `Maintenance: ${asset?.name ?? 'asset'}`,
			detail: `${formatRel(m.date)} · ${m.type}`,
			amount: m.cost,
			amountUnit: undefined,
			positive: false,
			at: m.date,
			icon: 'wrench'
		});
	}

	for (const a of [...state.activities].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 4)) {
		const planting = state.plantings.find((p) => p.id === a.plantingId);
		const crop = planting ? state.crops.find((c) => c.id === planting.cropId) : undefined;
		const activityIcon: Record<string, string> = {
			watering: 'droplets',
			fertilizing: 'flask-conical',
			pest_treatment: 'spray-can',
			weeding: 'shovel',
			pruning: 'scissors',
			observation: 'eye',
			other: 'circle-dot'
		};
		items.push({
			id: `act_a_${a.id}`,
			kind: a.type === 'watering' ? 'irrigation' : a.type === 'pest_treatment' ? 'pest' : 'input',
			title: `${crop?.name ?? 'Planting'} · ${a.type.replace('_', ' ')}`,
			detail: a.note ? `${formatRel(a.date)} · ${a.note}` : formatRel(a.date),
			at: a.date,
			icon: activityIcon[a.type] ?? 'circle-dot'
		});
	}

	return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
}

class GardenStore {
	state = $state<GardenState>(emptyState());

	// ---- Lookups ----
	get plotById(): Record<string, Plot> {
		return keyBy(this.state.plots, 'id');
	}
	get cropById(): Record<string, CropVariety> {
		return keyBy(this.state.crops, 'id');
	}
	get assetById(): Record<string, FarmAsset> {
		return keyBy(this.state.assets, 'id');
	}
	get livestockById(): Record<string, LivestockProfile> {
		return keyBy(this.state.livestock, 'id');
	}
	get orchardById(): Record<string, Orchard> {
		return keyBy(this.state.orchards, 'id');
	}
	get orchardTreeById(): Record<string, OrchardTree> {
		return keyBy(this.state.orchardTrees, 'id');
	}

	// ---- Aggregates ----
	get farm() {
		return this.state.farm;
	}
	get activePlantings(): Planting[] {
		return this.state.plantings.filter((p) => p.stage !== 'harvested');
	}
	get pendingTasks(): Task[] {
		return this.state.tasks.filter((t) => t.status !== 'done');
	}
	get seasonHarvestKg(): number {
		return this.state.harvests.reduce((sum, h) => sum + (h.unit === 'kg' ? h.quantity : 0), 0);
	}
	get orchardHarvestThisMonth(): number {
		const now = new Date();
		return this.state.treeHarvests
			.filter((h) => {
				const d = new Date(h.harvestedAt);
				return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
			})
			.reduce((sum, h) => sum + h.quantity, 0);
	}
	get financeTrend() {
		return buildFinanceTrend(this.state.finance, 8);
	}
	get seasonProgress(): number {
		const list = this.state.plantings;
		if (!list.length) return 0;
		const sum = list.reduce((acc, p) => acc + p.progress, 0);
		return Math.round(sum / list.length);
	}
	get totalIncome(): number {
		return this.state.finance.filter((f) => f.type === 'income').reduce((s, f) => s + f.amount, 0);
	}
	get totalExpense(): number {
		return this.state.finance.filter((f) => f.type === 'expense').reduce((s, f) => s + f.amount, 0);
	}
	get netProfit(): number {
		return this.totalIncome - this.totalExpense;
	}
	get lowStockItems(): InventoryItem[] {
		return this.state.inventory.filter((i) => i.stock <= i.reorderLevel);
	}
	get activeLivestock(): LivestockProfile[] {
		return this.state.livestock.filter((l) => l.status === 'active');
	}
	get assetValue(): number {
		return this.state.assets
			.filter((a) => a.status === 'active' || a.status === 'maintenance')
			.reduce((sum, a) => sum + (a.currentValue ?? a.purchaseCost ?? 0), 0);
	}
	get inventoryValue(): number {
		return this.state.inventory.reduce((sum, i) => sum + i.stock * i.costPerUnit, 0);
	}
	get maintenanceDue(): Task[] {
		return this.state.tasks.filter((t) => t.category === 'maintenance' && t.status !== 'done');
	}
	get assetsInMaintenance(): FarmAsset[] {
		return this.state.assets.filter((a) => a.status === 'maintenance');
	}
	get maintenanceHistory(): MaintenanceLog[] {
		return [...this.state.maintenanceLogs].sort((a, b) => b.date.localeCompare(a.date));
	}
	get activity(): ActivityItem[] {
		return buildActivity(this.state);
	}

	// ---- CRUD: Plots ----
	addPlot(p: Omit<Plot, 'id'>): Plot {
		const plot: Plot = { ...p, id: newId('plt') };
		this.state.plots.push(plot);
		nostr.publishQuiet(plotEvent(plot, this.state.farm.id));
		return plot;
	}
	updatePlot(id: string, patch: Partial<Plot>) {
		const i = this.state.plots.findIndex((p) => p.id === id);
		if (i !== -1) {
			this.state.plots[i] = { ...this.state.plots[i], ...patch };
			nostr.publishQuiet(plotEvent(this.state.plots[i], this.state.farm.id));
		}
	}
	removePlot(id: string) {
		this.state.plots = this.state.plots.filter((p) => p.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.FIELD_PLOT, id);
	}

	// ---- CRUD: Crops ----
	addCrop(c: Omit<CropVariety, 'id'>): CropVariety {
		const crop: CropVariety = { ...c, id: newId('crop') };
		this.state.crops.push(crop);
		nostr.publishQuiet(cropEvent(crop));
		return crop;
	}
	updateCrop(id: string, patch: Partial<CropVariety>) {
		const i = this.state.crops.findIndex((c) => c.id === id);
		if (i !== -1) {
			this.state.crops[i] = { ...this.state.crops[i], ...patch };
			nostr.publishQuiet(cropEvent(this.state.crops[i]));
		}
	}
	removeCrop(id: string) {
		this.state.crops = this.state.crops.filter((c) => c.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.CROP_VARIETY, id);
	}

	// ---- CRUD: Plantings ----
	addPlanting(p: Omit<Planting, 'id' | 'progress'>): Planting {
		const progress = clamp(
			Math.round((STAGE_ORDER.indexOf(p.stage) / (STAGE_ORDER.length - 1)) * 100)
		);
		const planting: Planting = {
			...p,
			id: newId('p'),
			progress,
			stageHistory: p.stageHistory ?? recordStage(undefined, p.stage, p.plantedAt)
		};
		this.state.plantings.push(planting);
		nostr.publishQuiet(plantingEvent(planting));
		return planting;
	}
	setPlantingStage(id: string, stage: GrowthStage) {
		const p = this.state.plantings.find((x) => x.id === id);
		if (!p || p.stage === stage) return;
		p.stage = stage;
		p.progress = clamp(Math.round((STAGE_ORDER.indexOf(stage) / (STAGE_ORDER.length - 1)) * 100));
		p.stageHistory = recordStage(p.stageHistory, stage);
		nostr.publishQuiet(plantingEvent(p));
	}
	updatePlanting(id: string, patch: Partial<Planting>) {
		const i = this.state.plantings.findIndex((x) => x.id === id);
		if (i === -1) return;
		const current = this.state.plantings[i];
		const stageChanged = !!patch.stage && patch.stage !== current.stage;
		const merged: Planting = { ...current, ...patch };
		merged.progress = clamp(
			Math.round((STAGE_ORDER.indexOf(merged.stage) / (STAGE_ORDER.length - 1)) * 100)
		);
		if (stageChanged) merged.stageHistory = recordStage(current.stageHistory, merged.stage);
		this.state.plantings[i] = merged;
		nostr.publishQuiet(plantingEvent(merged));
	}
	removePlanting(id: string) {
		this.state.plantings = this.state.plantings.filter((p) => p.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.PLANTING_RECORD, id);
	}

	// ---- CRUD: Harvests ----
	addHarvest(h: Omit<Harvest, 'id'>): Harvest {
		const harvest: Harvest = { ...h, id: newId('h') };
		this.state.harvests.push(harvest);
		nostr.publishQuiet(harvestEvent(harvest));
		return harvest;
	}
	removeHarvest(id: string) {
		this.state.harvests = this.state.harvests.filter((h) => h.id !== id);
	}

	// ---- CRUD: Perennial orchards ----
	addOrchard(input: Omit<Orchard, 'id'>): Orchard {
		const orchard = { ...input, id: newId('orch') };
		this.state.orchards.push(orchard);
		nostr.publishQuiet(orchardEvent(orchard));
		return orchard;
	}
	updateOrchard(id: string, patch: Partial<Orchard>) {
		const i = this.state.orchards.findIndex((x) => x.id === id);
		if (i === -1) return;
		this.state.orchards[i] = { ...this.state.orchards[i], ...patch };
		nostr.publishQuiet(orchardEvent(this.state.orchards[i]));
	}
	removeOrchard(id: string): { ok: boolean } {
		// Cascade: remove every tree (and its harvest history) in this orchard.
		const treeIds = this.state.orchardTrees
			.filter((tree) => tree.orchardId === id)
			.map((tree) => tree.id);
		for (const treeId of treeIds) this.removeOrchardTree(treeId);
		// Sweep any harvests still referencing the orchard (defensive).
		this.state.treeHarvests = this.state.treeHarvests.filter((h) => h.orchardId !== id);
		this.state.orchards = this.state.orchards.filter((x) => x.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.ORCHARD, id);
		return { ok: true };
	}
	addOrchardTree(input: Omit<OrchardTree, 'id'>): OrchardTree {
		const tree = { ...input, id: newId('tree') };
		this.state.orchardTrees.push(tree);
		nostr.publishQuiet(orchardTreeEvent(tree));
		return tree;
	}
	addOrchardTrees(orchardId: string, count: number, prefix = 'T'): OrchardTree[] {
		const existing = new Set(
			this.state.orchardTrees.filter((x) => x.orchardId === orchardId).map((x) => x.code)
		);
		const created: OrchardTree[] = [];
		for (let n = 1; created.length < count; n++) {
			const code = `${prefix}${n}`;
			if (existing.has(code)) continue;
			created.push(this.addOrchardTree({ orchardId, code, status: 'active' }));
		}
		return created;
	}
	updateOrchardTree(id: string, patch: Partial<OrchardTree>) {
		const i = this.state.orchardTrees.findIndex((x) => x.id === id);
		if (i === -1) return;
		this.state.orchardTrees[i] = { ...this.state.orchardTrees[i], ...patch };
		nostr.publishQuiet(orchardTreeEvent(this.state.orchardTrees[i]));
	}
	removeOrchardTree(id: string) {
		// Remove this tree's entire harvest history first (each emits a deletion).
		for (const h of this.state.treeHarvests.filter((x) => x.treeId === id)) {
			this.removeTreeHarvest(h.id);
		}
		this.state.orchardTrees = this.state.orchardTrees.filter((x) => x.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.ORCHARD_TREE, id);
	}
	addTreeHarvest(input: Omit<TreeHarvest, 'id'>): TreeHarvest {
		const harvest = { ...input, id: newId('th') };
		this.state.treeHarvests.push(harvest);
		nostr.publishQuiet(treeHarvestEvent(harvest));
		return harvest;
	}
	addTreeHarvests(input: Omit<TreeHarvest, 'id'>[]): TreeHarvest[] {
		return input.map((entry) => this.addTreeHarvest(entry));
	}
	removeTreeHarvest(id: string) {
		this.state.treeHarvests = this.state.treeHarvests.filter((x) => x.id !== id);
		nostr.deleteEvent(id);
	}
	updateTreeHarvest(id: string, patch: Partial<TreeHarvest>) {
		const i = this.state.treeHarvests.findIndex((x) => x.id === id);
		if (i === -1) return;
		this.state.treeHarvests[i] = { ...this.state.treeHarvests[i], ...patch };
		nostr.publishQuiet(treeHarvestEvent(this.state.treeHarvests[i]));
	}

	// ---- CRUD: Tasks ----
	addTask(t: Omit<Task, 'id'>): Task {
		const task: Task = { ...t, id: newId('t') };
		this.state.tasks.push(task);
		nostr.publishQuiet(taskEvent(task));
		return task;
	}
	updateTask(id: string, patch: Partial<Task>) {
		const i = this.state.tasks.findIndex((t) => t.id === id);
		if (i !== -1) {
			this.state.tasks[i] = { ...this.state.tasks[i], ...patch };
			nostr.publishQuiet(taskEvent(this.state.tasks[i]));
		}
	}
	removeTask(id: string) {
		this.state.tasks = this.state.tasks.filter((t) => t.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.TASK, id);
	}

	// ---- CRUD: Inventory ----
	updateInventory(id: string, patch: Partial<InventoryItem>) {
		const i = this.state.inventory.findIndex((x) => x.id === id);
		if (i !== -1) {
			this.state.inventory[i] = { ...this.state.inventory[i], ...patch };
			nostr.publishQuiet(inventoryEvent(this.state.inventory[i]));
		}
	}
	addInventory(item: Omit<InventoryItem, 'id'>): InventoryItem {
		const entry: InventoryItem = { ...item, id: newId('i') };
		this.state.inventory.push(entry);
		nostr.publishQuiet(inventoryEvent(entry));
		return entry;
	}
	removeInventory(id: string) {
		this.state.inventory = this.state.inventory.filter((x) => x.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.INPUT_INVENTORY, id);
	}

	// ---- CRUD: Finance ----
	addFinance(r: Omit<FinanceRecord, 'id'>): FinanceRecord {
		const rec: FinanceRecord = { ...r, id: newId('f') };
		this.state.finance.push(rec);
		nostr.publishQuiet(financeEvent(rec));
		return rec;
	}
	removeFinance(id: string) {
		this.state.finance = this.state.finance.filter((x) => x.id !== id);
	}
	updateFinance(id: string, patch: Partial<FinanceRecord>) {
		const i = this.state.finance.findIndex((x) => x.id === id);
		if (i !== -1) this.state.finance[i] = { ...this.state.finance[i], ...patch };
	}

	// ---- CRUD: Livestock ----
	addLivestock(l: Omit<LivestockProfile, 'id'>): LivestockProfile {
		const animal: LivestockProfile = { ...l, id: newId('lv') };
		this.state.livestock.push(animal);
		nostr.publishQuiet(livestockEvent(animal));
		return animal;
	}
	updateLivestock(id: string, patch: Partial<LivestockProfile>) {
		const i = this.state.livestock.findIndex((x) => x.id === id);
		if (i !== -1) {
			this.state.livestock[i] = { ...this.state.livestock[i], ...patch };
			nostr.publishQuiet(livestockEvent(this.state.livestock[i]));
		}
	}
	removeLivestock(id: string): { ok: boolean; error?: string } {
		const hasHistory =
			this.state.livestockMovements.some((m) => m.animalId === id || m.parentAnimalId === id) ||
			this.state.livestockHealth.some((h) => h.animalId === id) ||
			this.state.livestockProduction.some((p) => p.animalId === id);
		if (hasHistory) return { ok: false, error: 'has-history' };
		this.state.livestock = this.state.livestock.filter((x) => x.id !== id);
		nostr.deleteAddressable(GARDEN_KINDS.LIVESTOCK_PROFILE, id);
		return { ok: true };
	}
	addHealthLog(h: Omit<LivestockHealthLog, 'id'>): LivestockHealthLog {
		const log: LivestockHealthLog = { ...h, id: newId('lh') };
		this.state.livestockHealth.push(log);
		nostr.publishQuiet(livestockHealthEvent(log));
		return log;
	}
	removeHealthLog(id: string) {
		this.state.livestockHealth = this.state.livestockHealth.filter((x) => x.id !== id);
		nostr.deleteEvent(id);
	}
	addProductionLog(p: Omit<LivestockProductionLog, 'id'>): LivestockProductionLog {
		const log: LivestockProductionLog = { ...p, id: newId('lp') };
		this.state.livestockProduction.push(log);
		nostr.publishQuiet(livestockProductionEvent(log));
		return log;
	}
	removeProductionLog(id: string) {
		this.state.livestockProduction = this.state.livestockProduction.filter((x) => x.id !== id);
		nostr.deleteEvent(id);
	}

	// ---- Lifecycle movements ----
	recordLivestockMovement(input: Omit<LivestockMovement, 'id' | 'financeId'>): {
		ok: boolean;
		movement?: LivestockMovement;
		error?: string;
	} {
		const animal = this.state.livestock.find((l) => l.id === input.animalId);
		if (!animal) return { ok: false, error: 'not-found' };
		const count = Math.floor(input.count);
		if (!Number.isFinite(count) || count <= 0) return { ok: false, error: 'invalid-count' };
		const isOut = input.type === 'sale' || input.type === 'death' || input.type === 'transfer_out';
		const isIn =
			input.type === 'purchase' || input.type === 'birth' || input.type === 'transfer_in';
		if (isOut && count > animal.count) return { ok: false, error: 'over-limit' };
		if (input.type === 'death' && !input.reason?.trim())
			return { ok: false, error: 'reason-required' };

		const movement: LivestockMovement = { ...input, count, id: newId('mv') };

		const amount = input.totalAmount ?? (input.unitPrice ? input.unitPrice * count : undefined);
		if (
			amount &&
			amount > 0 &&
			(input.type === 'purchase' || input.type === 'sale' || input.type === 'death')
		) {
			const finance: FinanceRecord = {
				id: newId('f'),
				type: input.type === 'sale' ? 'income' : 'expense',
				category: input.type === 'sale' ? 'livestockSale' : 'livestock',
				amount,
				currency: input.currency || 'USD',
				date: input.date,
				description: `${input.type} · ${animal.name}`,
				sourceType: 'livestock',
				sourceId: movement.id
			};
			this.state.finance.push(finance);
			movement.financeId = finance.id;
			nostr.publishQuiet(financeEvent(finance));
		}

		if (isIn) animal.count += count;
		else if (isOut) {
			animal.count -= count;
			if (animal.count <= 0) {
				animal.count = 0;
				animal.status =
					input.type === 'sale' ? 'sold' : input.type === 'death' ? 'deceased' : 'transferred';
			}
		}

		this.state.livestockMovements.push(movement);
		nostr.publishQuiet(livestockMovementEvent(movement));
		nostr.publishQuiet(livestockEvent(animal));
		return { ok: true, movement };
	}
	acquireLivestock(
		profile: Omit<LivestockProfile, 'id' | 'count' | 'status'>,
		purchase: {
			count: number;
			date: string;
			counterparty?: string;
			unitPrice?: number;
			totalAmount?: number;
			currency?: string;
			reference?: string;
			notes?: string;
		}
	) {
		const animal: LivestockProfile = { ...profile, id: newId('lv'), count: 0, status: 'active' };
		this.state.livestock.push(animal);
		nostr.publishQuiet(livestockEvent(animal));
		const res = this.recordLivestockMovement({
			animalId: animal.id,
			type: 'purchase',
			count: purchase.count,
			date: purchase.date,
			counterparty: purchase.counterparty,
			unitPrice: purchase.unitPrice,
			totalAmount: purchase.totalAmount,
			currency: purchase.currency,
			reference: purchase.reference,
			notes: purchase.notes
		});
		return { profile: animal, movement: res.movement };
	}
	recordLivestockBirth(
		parentAnimalId: string,
		input: {
			name: string;
			count: number;
			date: string;
			breed?: string;
			tagId?: string;
			sex?: LivestockProfile['sex'];
			notes?: string;
		}
	): { ok: boolean; profile?: LivestockProfile; movement?: LivestockMovement; error?: string } {
		const parent = this.state.livestock.find((l) => l.id === parentAnimalId);
		const count = Math.floor(input.count);
		if (!parent) return { ok: false, error: 'parent-not-found' };
		if (!input.name.trim() || !Number.isFinite(count) || count <= 0)
			return { ok: false, error: 'invalid-birth' };

		const animal: LivestockProfile = {
			id: newId('lv'),
			name: input.name.trim(),
			species: parent.species,
			breed: input.breed || parent.breed,
			tagId: input.tagId || undefined,
			sex: input.sex || 'mixed',
			count: 0,
			birthDate: input.date,
			parentAnimalId,
			status: 'active',
			notes: input.notes || undefined
		};
		this.state.livestock.push(animal);
		const res = this.recordLivestockMovement({
			animalId: animal.id,
			parentAnimalId,
			type: 'birth',
			count,
			date: input.date,
			notes: input.notes || undefined
		});
		if (!res.ok) {
			this.state.livestock = this.state.livestock.filter((l) => l.id !== animal.id);
			return { ok: false, error: res.error };
		}
		return { ok: true, profile: animal, movement: res.movement };
	}
	removeMovement(id: string) {
		this.state.livestockMovements = this.state.livestockMovements.filter((x) => x.id !== id);
		nostr.deleteEvent(id);
	}

	// ---- CRUD: Assets & Maintenance ----
	addAsset(a: Omit<FarmAsset, 'id'>): FarmAsset {
		const asset: FarmAsset = { ...a, id: newId('ast') };
		this.state.assets.push(asset);
		nostr.publishQuiet(farmAssetEvent(asset));
		return asset;
	}
	updateAsset(id: string, patch: Partial<FarmAsset>) {
		const i = this.state.assets.findIndex((x) => x.id === id);
		if (i !== -1) {
			this.state.assets[i] = { ...this.state.assets[i], ...patch };
			nostr.publishQuiet(farmAssetEvent(this.state.assets[i]));
		}
	}
	removeAsset(id: string) {
		this.state.assets = this.state.assets.filter((x) => x.id !== id);
		this.state.maintenanceLogs = this.state.maintenanceLogs.filter((x) => x.assetId !== id);
		nostr.deleteAddressable(GARDEN_KINDS.FARM_ASSET, id);
	}
	addMaintenanceLog(m: Omit<MaintenanceLog, 'id'>): MaintenanceLog {
		const log: MaintenanceLog = { ...m, id: newId('mt') };
		this.state.maintenanceLogs.push(log);
		nostr.publishQuiet(maintenanceLogEvent(log));
		return log;
	}
	removeMaintenanceLog(id: string) {
		this.state.maintenanceLogs = this.state.maintenanceLogs.filter((x) => x.id !== id);
	}

	// ---- Activities (planting care log) ----
	addActivity(a: Omit<PlantingActivity, 'id'>): PlantingActivity {
		const log: PlantingActivity = { ...a, id: newId('actv') };
		this.state.activities.push(log);
		if (log.inputId && log.inputQty && log.inputQty > 0) {
			const item = this.state.inventory.find((x) => x.id === log.inputId);
			if (item) item.stock = Math.max(0, item.stock - log.inputQty);
		}
		nostr.publishQuiet(growthLogEvent(log));
		return log;
	}
	removeActivity(id: string) {
		this.state.activities = this.state.activities.filter((x) => x.id !== id);
	}

	/** Promote a consumable inventory item into a durable asset. */
	convertInventoryToAsset(itemId: string, patch: Partial<FarmAsset> = {}): FarmAsset | undefined {
		const item = this.state.inventory.find((x) => x.id === itemId);
		if (!item) return undefined;
		const category = item.category === 'tool' ? 'tool' : 'other';
		return this.addAsset({
			name: item.name,
			category,
			condition: 'good',
			status: 'active',
			currency: item.currency,
			purchaseCost: item.costPerUnit || undefined,
			notes: item.notes,
			...patch
		});
	}

	/**
	 * Replace state from storage/sync. Merge against the current schema so older
	 * offline snapshots remain valid when a new module adds a collection.
	 */
	setState(next: GardenState) {
		const defaults = emptyState();
		this.state = {
			...defaults,
			...next,
			farm: { ...defaults.farm, ...next.farm },
			orchards: next.orchards ?? defaults.orchards,
			orchardTrees: next.orchardTrees ?? defaults.orchardTrees,
			treeHarvests: next.treeHarvests ?? defaults.treeHarvests
		};
	}
	reset() {
		this.state = emptyState();
	}
}

export const garden = new GardenStore();
