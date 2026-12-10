/**
 * GardenOS Web Simulator Engine — mirrors `rust-core/crates/garden-sim/src/lib.rs`
 * using the auto-generated Rust contract types from `$lib/core/generated/*`.
 *
 * Supports:
 * - Annual crops & perennial orchard trees
 * - Day-by-day interventions (watering, fertilizing / NPK boost)
 * - Deterministic GDD + soil moisture + stress timeline
 * - Reproducible Monte Carlo P10 / P50 / P90 yield & profit bands
 */

import type { AreaUnit } from './generated/AreaUnit';
import type { CropSimProfile } from './generated/CropSimProfile';
import type { DailySimTick } from './generated/DailySimTick';
import type { GrowthStage } from './generated/GrowthStage';
import type { MonteCarloResult } from './generated/MonteCarloResult';
import type { ScaleCapabilities } from './generated/ScaleCapabilities';
import type { ScaleTier } from './generated/ScaleTier';
import type { SimulationRequest } from './generated/SimulationRequest';
import type { SimulationResult } from './generated/SimulationResult';
import type { SunExposure } from './generated/SunExposure';
import type { WeatherDay } from './generated/WeatherDay';

export type PlantArchetype =
	| 'leafy'
	| 'trellis'
	| 'vine'
	| 'fruiting'
	| 'grain'
	| 'root'
	| 'tree';

export interface SimPreset extends CropSimProfile {
	kind: 'crop' | 'tree';
	archetype: PlantArchetype;
	emoji: string;
	cycleDays: number;
	tagline: string;
}

/**
 * Automatically detect the botanical growth silhouette from crop name, species, or family
 * (supports English, Lao, and Thai crop names such as ຜັກກາດ, ຖົວ, ໝາກແຕງ, ເຂົ້າ, ໝາກພ້າວ).
 */
export function detectPlantArchetype(
	name = '',
	species = '',
	family = ''
): PlantArchetype {
	const hay = `${name} ${species} ${family}`.toLowerCase();
	if (
		/bean|pea|yardlong|cowpea|fabaceae|leguminosae|ຖົວ|ถั่ว/.test(hay)
	) {
		return 'trellis';
	}
	if (
		/cucumber|melon|watermelon|pumpkin|squash|gourd|zucchini|cucurbitaceae|ໝາກແຕງ|ແຕງ|แตง|ฟัก/.test(
			hay
		)
	) {
		return 'vine';
	}
	if (
		/lettuce|cabbage|kale|spinach|bok choy|pak choi|mustard|greens|herb|basil|mint|cilantro|coriander|asteraceae|brassicaceae|lamiaceae|ຜັກກາດ|ຜັກສະຫຼັດ|ຜັກຫອມ|ผักกาด|สลัด|คะน้า|กะหล่ำ/.test(
			hay
		)
	) {
		return 'leafy';
	}
	if (
		/rice|corn|maize|wheat|barley|sorghum|poaceae|ເຂົ້າ|ສາລີ|ข้าว/.test(hay)
	) {
		return 'grain';
	}
	if (
		/carrot|radish|onion|garlic|shallot|potato|cassava|ginger|turmeric|apiaceae|alliaceae|ແຄຣອດ|ຫົວຜັກ|ກະທຽມ|ຫົວຫອມ|แครอท|หัวไชเท้า|กระเทียม|หอม/.test(
			hay
		)
	) {
		return 'root';
	}
	if (
		/coconut|durian|mango|coffee|banana|papaya|orange|lemon|lime|avocado|orchard|tree|arecaceae|malvaceae|anacardiaceae|rutaceae|ໝາກພ້າວ|ທຸລຽນ|ໝາກມ່ວງ|ກາເຟ|มะพร้าว|ทุเรียน|มะม่วง/.test(
			hay
		)
	) {
		return 'tree';
	}
	return 'fruiting';
}

export interface DayIntervention {
	dayIndex: number;
	type: 'water' | 'fertilizer' | 'compost';
	label: string;
	waterMm?: number;
	fertilityBoost?: number;
}

export interface ExtendedSimTick extends DailySimTick {
	fertilityPct: number;
	interventions: DayIntervention[];
}

export interface ExtendedSimResult extends Omit<SimulationResult, 'timeline'> {
	timeline: ExtendedSimTick[];
}

export function areaToM2(value: number, unit: AreaUnit): number {
	switch (unit) {
		case 'm²':
			return value;
		case 'ha':
			return value * 10_000;
		case 'rai':
			return value * 1_600;
		case 'acre':
			return value * 4_046.8564224;
	}
}

export const SCALE_CAPABILITIES: Record<ScaleTier, ScaleCapabilities> = {
	personal: {
		tier: 'personal',
		bedPlanner2d: true,
		orchardQrTracking: false,
		livestockModule: false,
		marketplaceModule: false,
		multiWorkerRbac: false,
		assetDepreciation: false,
		gisGeojsonMaps: false,
		iotTelemetry: false,
		monteCarloSimulator: false,
		complianceCertifications: false
	},
	smallholder: {
		tier: 'smallholder',
		bedPlanner2d: true,
		orchardQrTracking: true,
		livestockModule: true,
		marketplaceModule: true,
		multiWorkerRbac: false,
		assetDepreciation: false,
		gisGeojsonMaps: false,
		iotTelemetry: false,
		monteCarloSimulator: false,
		complianceCertifications: false
	},
	commercial: {
		tier: 'commercial',
		bedPlanner2d: true,
		orchardQrTracking: true,
		livestockModule: true,
		marketplaceModule: true,
		multiWorkerRbac: true,
		assetDepreciation: true,
		gisGeojsonMaps: true,
		iotTelemetry: true,
		monteCarloSimulator: true,
		complianceCertifications: false
	},
	enterprise: {
		tier: 'enterprise',
		bedPlanner2d: true,
		orchardQrTracking: true,
		livestockModule: true,
		marketplaceModule: true,
		multiWorkerRbac: true,
		assetDepreciation: true,
		gisGeojsonMaps: true,
		iotTelemetry: true,
		monteCarloSimulator: true,
		complianceCertifications: true
	}
};

export const SIM_PRESETS: SimPreset[] = [
	{
		cropId: 'preset_lettuce',
		name: 'Lettuce / ຜັກກາດ',
		family: 'Asteraceae',
		kind: 'crop',
		archetype: 'leafy',
		emoji: '🥬',
		cycleDays: 45,
		tagline: 'Fast leafy rosette — ideal for Day 1–45 home beds & market gardens',
		baseTempC: 5,
		optimalTempC: 19,
		maxTempC: 28,
		targetGdd: 620,
		waterKc: 0.9,
		maxYieldKgPerM2: 2.8,
		pricePerKg: 2.1,
		inputCostPerM2: 0.5,
		laborHoursPerM2: 0.14,
		companionFamilies: ['Apiaceae', 'Alliaceae'],
		antagonistFamilies: []
	},
	{
		cropId: 'preset_bean',
		name: 'Yardlong Bean / ຖົວຝັກຍາວ',
		family: 'Fabaceae',
		kind: 'crop',
		archetype: 'trellis',
		emoji: '🫛',
		cycleDays: 65,
		tagline: 'Climbing bamboo-trellis legume — fixes soil nitrogen naturally',
		baseTempC: 10,
		optimalTempC: 26,
		maxTempC: 35,
		targetGdd: 880,
		waterKc: 0.95,
		maxYieldKgPerM2: 2.4,
		pricePerKg: 1.9,
		inputCostPerM2: 0.45,
		laborHoursPerM2: 0.18,
		companionFamilies: ['Poaceae', 'Cucurbitaceae'],
		antagonistFamilies: ['Alliaceae']
	},
	{
		cropId: 'preset_cucumber',
		name: 'Cucumber / ໝາກແຕງ',
		family: 'Cucurbitaceae',
		kind: 'crop',
		archetype: 'vine',
		emoji: '🥒',
		cycleDays: 60,
		tagline: 'Sprawling vine with yellow flowers — needs steady moisture during fruiting',
		baseTempC: 12,
		optimalTempC: 26,
		maxTempC: 34,
		targetGdd: 820,
		waterKc: 1.05,
		maxYieldKgPerM2: 3.8,
		pricePerKg: 1.3,
		inputCostPerM2: 0.55,
		laborHoursPerM2: 0.15,
		companionFamilies: ['Fabaceae', 'Poaceae'],
		antagonistFamilies: ['Lamiaceae']
	},
	{
		cropId: 'preset_tomato',
		name: 'Roma Tomato / ໝາກເລັ່ນ',
		family: 'Solanaceae',
		kind: 'crop',
		archetype: 'fruiting',
		emoji: '🍅',
		cycleDays: 95,
		tagline: 'Fruiting bush crop — responds strongly to watering & potassium',
		baseTempC: 10,
		optimalTempC: 25,
		maxTempC: 34,
		targetGdd: 1100,
		waterKc: 1.05,
		maxYieldKgPerM2: 4.5,
		pricePerKg: 1.4,
		inputCostPerM2: 0.7,
		laborHoursPerM2: 0.16,
		companionFamilies: ['Lamiaceae', 'Alliaceae'],
		antagonistFamilies: ['Brassicaceae']
	},
	{
		cropId: 'preset_rice',
		name: 'Jasmine Rice / ເຂົ້າຫອມມະລິ',
		family: 'Poaceae',
		kind: 'crop',
		archetype: 'grain',
		emoji: '🌾',
		cycleDays: 125,
		tagline: 'Classic paddy field grain — high water demand',
		baseTempC: 10,
		optimalTempC: 29,
		maxTempC: 37,
		targetGdd: 1650,
		waterKc: 1.2,
		maxYieldKgPerM2: 0.55,
		pricePerKg: 0.85,
		inputCostPerM2: 0.12,
		laborHoursPerM2: 0.03,
		companionFamilies: ['Fabaceae'],
		antagonistFamilies: []
	},
	{
		cropId: 'preset_durian',
		name: 'Durian Tree / ຕົ້ນທຸລຽນ',
		family: 'Malvaceae',
		kind: 'tree',
		archetype: 'tree',
		emoji: '🌳',
		cycleDays: 160,
		tagline: 'Perennial orchard tree — sensitive to drought during flowering',
		baseTempC: 14,
		optimalTempC: 28,
		maxTempC: 35,
		targetGdd: 1750,
		waterKc: 1.15,
		maxYieldKgPerM2: 1.1,
		pricePerKg: 4.5,
		inputCostPerM2: 0.85,
		laborHoursPerM2: 0.12,
		companionFamilies: ['Fabaceae'],
		antagonistFamilies: []
	}
];

export function generateWeather(
	days: number,
	irrigationMm: number,
	rainEveryNDays: number,
	heatwave = false
): WeatherDay[] {
	const out: WeatherDay[] = [];
	for (let dayIndex = 1; dayIndex <= days; dayIndex++) {
		const wave = Math.sin(dayIndex * 0.07) * 2.5;
		const heatBump = heatwave && dayIndex % 15 >= 10 ? 5.5 : 0;
		out.push({
			dayIndex,
			tempMinC: 20.5 + wave,
			tempMaxC: 31.0 + wave + heatBump,
			rainfallMm: rainEveryNDays > 0 && dayIndex % rainEveryNDays === 0 ? 12 : 0,
			et0Mm: heatwave ? 5.6 : 4.6,
			irrigationMm
		});
	}
	return out;
}

function stageFromRatio(ratio: number): GrowthStage {
	if (ratio <= 0) return 'seeded';
	if (ratio < 0.12) return 'germinating';
	if (ratio < 0.28) return 'seedling';
	if (ratio < 0.55) return 'vegetative';
	if (ratio < 0.75) return 'flowering';
	if (ratio < 0.95) return 'fruiting';
	return 'ready';
}

function sunMultiplier(sun: SunExposure): number {
	if (sun === 'full') return 1.0;
	if (sun === 'partial') return 0.78;
	return 0.55;
}

export function simulateInteractive(
	req: SimulationRequest,
	interventions: DayIntervention[] = []
): ExtendedSimResult {
	const areaM2 = Math.max(0, areaToM2(req.area, req.areaUnit));
	const targetGdd = Math.max(1, req.crop.targetGdd);
	const fieldCapacity = Math.max(10, req.soil.fieldCapacityMm);
	let moisture = Math.max(0, Math.min(fieldCapacity, req.soil.initialMoistureMm));
	let fertility = Math.max(0.2, Math.min(1.0, req.soil.fertilityIndex));

	const alerts: string[] = [];
	let ecologyMultiplier = 1.0;
	let companionHits = 0;

	for (const present of req.companionFamiliesPresent) {
		if (req.crop.companionFamilies.some((f) => f.toLowerCase() === present.toLowerCase())) {
			companionHits += 1;
		}
		if (req.crop.antagonistFamilies.some((f) => f.toLowerCase() === present.toLowerCase())) {
			ecologyMultiplier -= 0.08;
			alerts.push(`Antagonist family '${present}' present — yield penalty (-8%).`);
		}
	}
	ecologyMultiplier += Math.min(0.15, companionHits * 0.05);

	if (
		req.soil.previousFamily &&
		req.crop.family &&
		req.soil.previousFamily.toLowerCase() === req.crop.family.toLowerCase()
	) {
		ecologyMultiplier *= 0.85;
		alerts.push(`Continuous '${req.crop.family}' rotation — soil disease risk (-15% yield).`);
	}

	const byDay = new Map<number, DayIntervention[]>();
	for (const item of interventions) {
		const list = byDay.get(item.dayIndex) ?? [];
		list.push(item);
		byDay.set(item.dayIndex, list);
	}

	let cumulativeGdd = 0;
	let totalWaterNeededMm = 0;
	let totalStress = 0;
	let droughtDays = 0;
	let heatDays = 0;
	let daysToReady: number | null = null;
	let healthFactor = 1.0;
	let fertilityAvgAccum = 0;
	const timeline: ExtendedSimTick[] = [];

	const baseEco = sunMultiplier(req.sunExposure) * Math.max(0.35, Math.min(1.25, ecologyMultiplier));

	for (const day of req.weather) {
		const dayActs = byDay.get(day.dayIndex) ?? [];
		let extraWater = 0;
		for (const act of dayActs) {
			if (act.waterMm) extraWater += act.waterMm;
			if (act.fertilityBoost) fertility = Math.min(1.0, fertility + act.fertilityBoost);
		}

		// Natural nutrient uptake as plant grows
		fertility = Math.max(0.25, fertility - 0.0025);
		fertilityAvgAccum += fertility;

		const cropEt = Math.max(0, day.et0Mm) * Math.max(0.1, req.crop.waterKc);
		totalWaterNeededMm += cropEt;

		moisture = Math.max(
			0,
			Math.min(
				fieldCapacity,
				moisture + Math.max(0, day.rainfallMm) + Math.max(0, day.irrigationMm) + extraWater - cropEt
			)
		);

		const droughtThreshold = fieldCapacity * 0.35;
		let waterStress = 0;
		if (moisture < droughtThreshold) {
			droughtDays += 1;
			waterStress = Math.max(0, Math.min(1, (droughtThreshold - moisture) / droughtThreshold));
		}

		const avgTemp = (day.tempMinC + day.tempMaxC) * 0.5;
		let heatStress = 0;
		if (day.tempMaxC > req.crop.maxTempC) {
			heatDays += 1;
			heatStress = Math.max(0, Math.min(1, (day.tempMaxC - req.crop.maxTempC) / 10));
		}

		const dailyStress = Math.max(0, Math.min(1, waterStress * 0.7 + heatStress * 0.5));
		totalStress += dailyStress;

		const dayWeight = 1 / Math.max(1, req.weather.length);
		healthFactor = Math.max(0.2, Math.min(1, healthFactor - dailyStress * dayWeight * 0.65));

		// Fertility boosts daily GDD assimilation speed slightly
		const fertilitySpeed = 0.85 + 0.25 * fertility;
		const rawGdd = Math.max(0, avgTemp - req.crop.baseTempC);
		cumulativeGdd += rawGdd * (1 - dailyStress * 0.4) * fertilitySpeed;

		const ratio = Math.max(0, Math.min(1, cumulativeGdd / targetGdd));
		const stage = stageFromRatio(ratio);
		if (stage === 'ready' && daysToReady === null) {
			daysToReady = day.dayIndex;
		}

		const fertMult = 0.5 + 0.5 * fertility;
		const projectedYieldKg =
			Math.round(areaM2 * req.crop.maxYieldKgPerM2 * baseEco * fertMult * healthFactor * ratio * 100) /
			100;

		timeline.push({
			dayIndex: day.dayIndex,
			stage,
			cumulativeGdd: Math.round(cumulativeGdd * 10) / 10,
			progressPct: Math.round(ratio * 100),
			soilMoistureMm: Math.round(moisture * 10) / 10,
			stressIndex: Math.round(dailyStress * 100) / 100,
			projectedYieldKg,
			fertilityPct: Math.round(fertility * 100),
			interventions: dayActs
		});
	}

	if (droughtDays > 5) {
		alerts.push(`Water deficit on ${droughtDays} days — increase irrigation or add mulching.`);
	}
	if (heatDays > 3) {
		alerts.push(`Heat stress (> ${req.crop.maxTempC}°C) on ${heatDays} days — consider shade cloth.`);
	}

	const avgFertility = req.weather.length ? fertilityAvgAccum / req.weather.length : fertility;
	const finalRatio = Math.max(0, Math.min(1, cumulativeGdd / targetGdd));
	const finalStage = stageFromRatio(finalRatio);
	const estimatedYieldKg =
		Math.round(
			areaM2 *
				req.crop.maxYieldKgPerM2 *
				baseEco *
				(0.5 + 0.5 * avgFertility) *
				healthFactor *
				finalRatio *
				100
		) / 100;
	const estimatedRevenue = Math.round(estimatedYieldKg * req.crop.pricePerKg * 100) / 100;
	const fertilizerCost = interventions.filter((i) => i.type === 'fertilizer').length * areaM2 * 0.04;
	const estimatedInputCost = Math.round((areaM2 * req.crop.inputCostPerM2 + fertilizerCost) * 100) / 100;
	const estimatedLaborCost =
		Math.round(areaM2 * req.crop.laborHoursPerM2 * req.laborCostPerHour * 100) / 100;
	const estimatedNetProfit =
		Math.round((estimatedRevenue - estimatedInputCost - estimatedLaborCost) * 100) / 100;

	return {
		scenarioName: req.scenarioName,
		areaM2,
		daysToReady,
		finalStage,
		estimatedYieldKg,
		estimatedRevenue,
		estimatedInputCost,
		estimatedLaborCost,
		estimatedNetProfit,
		totalWaterNeededMm: Math.round(totalWaterNeededMm * 10) / 10,
		averageStressIndex: req.weather.length
			? Math.round((totalStress / req.weather.length) * 100) / 100
			: 0,
		alerts,
		timeline
	};
}

export function runWebMonteCarlo(
	req: SimulationRequest,
	interventions: DayIntervention[],
	iterations = 120,
	seed = 42
): MonteCarloResult {
	let s = seed || 1337;
	const nextSigned = () => {
		s = (s * 1664525 + 1013904223) % 4294967296;
		return (s / 4294967296) * 2 - 1;
	};

	const yields: number[] = [];
	const profits: number[] = [];
	let profitable = 0;

	for (let i = 0; i < iterations; i++) {
		const tempShift = nextSigned() * 2.5;
		const rainFactor = 1 + nextSigned() * 0.4;
		const priceFactor = 1 + nextSigned() * 0.2;
		const trial: SimulationRequest = {
			...req,
			crop: { ...req.crop, pricePerKg: Math.max(0, req.crop.pricePerKg * priceFactor) },
			weather: req.weather.map((d) => ({
				...d,
				tempMinC: d.tempMinC + tempShift,
				tempMaxC: d.tempMaxC + tempShift,
				rainfallMm: Math.max(0, d.rainfallMm * rainFactor)
			}))
		};
		const res = simulateInteractive(trial, interventions);
		yields.push(res.estimatedYieldKg);
		profits.push(res.estimatedNetProfit);
		if (res.estimatedNetProfit >= 0) profitable += 1;
	}

	yields.sort((a, b) => a - b);
	profits.sort((a, b) => a - b);
	const pct = (arr: number[], p: number) => arr[Math.round((arr.length - 1) * p)] ?? 0;

	return {
		scenarioName: req.scenarioName,
		iterations,
		yieldP10Kg: pct(yields, 0.1),
		yieldP50Kg: pct(yields, 0.5),
		yieldP90Kg: pct(yields, 0.9),
		profitP10: pct(profits, 0.1),
		profitP50: pct(profits, 0.5),
		profitP90: pct(profits, 0.9),
		probabilityOfProfit: Math.round((profitable / iterations) * 1000) / 1000
	};
}
