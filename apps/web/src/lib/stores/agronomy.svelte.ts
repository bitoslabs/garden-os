import { browser } from '$app/environment';
import { settings } from './settings.svelte';
import type { PestCategory } from '$lib/core/generated/PestCategory';
import type { PestSighting } from '$lib/core/generated/PestSighting';
import type { TreatmentRecord } from '$lib/core/generated/TreatmentRecord';
import type { IrrigationMethod } from '$lib/core/generated/IrrigationMethod';
import type { IrrigationSchedule } from '$lib/core/generated/IrrigationSchedule';
import type { SoilTest } from '$lib/core/generated/SoilTest';
import type { Severity } from '$lib/core/generated/Severity';
import type { Unit } from '$lib/core/generated/Unit';

export type {
	PestCategory,
	PestSighting,
	TreatmentRecord,
	IrrigationMethod,
	IrrigationSchedule,
	SoilTest,
	Severity,
	Unit
};

export interface AgronomyPersistedState {
	pestSightings: PestSighting[];
	treatments: TreatmentRecord[];
	irrigationSchedules: IrrigationSchedule[];
	soilTests: SoilTest[];
}

export interface WeatherCurrent {
	temperatureC: number;
	humidityPct: number;
	precipitationMm: number;
	weatherCode: number;
	windSpeedKmh: number;
}

export interface WeatherDayForecast {
	date: string;
	weatherCode: number;
	tempMaxC: number;
	tempMinC: number;
	precipitationSumMm: number;
	precipitationProbMax: number;
}

export interface WeatherAlert {
	id: string;
	type: 'heatwave' | 'heavy_rain' | 'frost';
	severity: 'warning' | 'danger';
	title: string;
	detail: string;
}

export interface WeatherForecast {
	latitude: number;
	longitude: number;
	fetchedAt: string;
	current: WeatherCurrent;
	daily: WeatherDayForecast[];
	alerts: WeatherAlert[];
}

export type WeatherSource = 'open-meteo' | 'custom' | 'iot' | 'cache';

/** Live reading from an optional IoT sensor gateway (HTTP JSON). */
export interface IotReading {
	temperatureC: number | null;
	humidityPct: number | null;
	windKmh: number | null;
	soilMoisturePct: number | null;
	fetchedAt: string;
}

export interface ActiveSafetyLock {
	treatment: TreatmentRecord;
	phiActive: boolean;
	reiActive: boolean;
	phiRemainingMs: number;
	reiRemainingMs: number;
}

export type SoilTone = 'positive' | 'warning' | 'negative' | 'info';

export interface SoilBadgeInfo {
	label: string;
	tone: SoilTone;
}

export const DEFAULT_COORDS = {
	lat: 17.9757,
	lng: 102.6331,
	label: 'Vientiane, LA'
};

const STORAGE_KEY = 'gardenos:agronomy:v1';
const WEATHER_CACHE_KEY = 'gardenos:weather:v1';

let uid = 0;
function newId(prefix: string): string {
	return `${prefix}_${Date.now().toString(36)}${(uid++).toString(36)}`;
}

/**
 * Computes PHI safe harvest & REI safe worker re-entry timestamps
 * aligned with `rust-core` `TreatmentRecord` semantics.
 */
export function computeSafetyTimestamps(
	appliedAt: string,
	phiDays: number,
	reiHours: number
): { safeHarvestAt: string | null; safeReentryAt: string | null } {
	const baseMs = Date.parse(appliedAt);
	if (Number.isNaN(baseMs)) {
		return { safeHarvestAt: null, safeReentryAt: null };
	}
	const safeHarvestAt = phiDays > 0 ? new Date(baseMs + phiDays * 86_400_000).toISOString() : null;
	const safeReentryAt = reiHours > 0 ? new Date(baseMs + reiHours * 3_600_000).toISOString() : null;
	return { safeHarvestAt, safeReentryAt };
}

export function formatRemainingMs(ms: number): string {
	if (ms <= 0) return 'Clear';
	const totalMinutes = Math.ceil(ms / 60_000);
	const days = Math.floor(totalMinutes / 1440);
	const hours = Math.floor((totalMinutes % 1440) / 60);
	const minutes = totalMinutes % 60;
	if (days > 0) return `${days}d ${hours}h`;
	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
}

export function wmoWeatherInfo(code: number): { label: string; icon: string } {
	if (code === 0) return { label: 'Clear Sky', icon: 'sun' };
	if (code === 1 || code === 2) return { label: 'Partly Cloudy', icon: 'cloud-sun' };
	if (code === 3) return { label: 'Overcast', icon: 'cloud' };
	if (code === 45 || code === 48) return { label: 'Fog', icon: 'cloud-fog' };
	if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: 'cloud-drizzle' };
	if (code >= 61 && code <= 67) return { label: 'Rain', icon: 'cloud-rain' };
	if (code >= 71 && code <= 77) return { label: 'Snow', icon: 'snowflake' };
	if (code >= 80 && code <= 82) return { label: 'Rain Showers', icon: 'cloud-rain' };
	if (code >= 95 && code <= 99) return { label: 'Thunderstorm', icon: 'cloud-lightning' };
	return { label: 'Variable', icon: 'cloud-sun' };
}

function asRecord(value: unknown): Record<string, any> {
	return value && typeof value === 'object' ? (value as Record<string, any>) : {};
}

function coerceNumber(value: unknown): number | null {
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (typeof value === 'string' && value.trim() !== '') {
		const n = Number(value);
		if (Number.isFinite(n)) return n;
	}
	return null;
}

/** Read the first present numeric field from a dotted key list. */
function readNumber(source: Record<string, any>, keys: string[]): number | null {
	for (const key of keys) {
		let cur: any = source;
		for (const part of key.split('.')) {
			cur = cur?.[part];
			if (cur == null) break;
		}
		const n = coerceNumber(cur);
		if (n != null) return n;
	}
	return null;
}

/** Try several scopes in order (e.g. `current`, then the response root). */
function readAny(sources: Record<string, any>[], keys: string[]): number | null {
	for (const source of sources) {
		const n = readNumber(source, keys);
		if (n != null) return n;
	}
	return null;
}

const TEMP_KEYS = ['temperature_2m', 'temperature', 'tempC', 'temp_c', 'temp', 'main.temp'];
const HUMIDITY_KEYS = [
	'relative_humidity_2m',
	'humidity',
	'humidityPct',
	'rh',
	'relativeHumidity',
	'main.humidity'
];
const WIND_KEYS = [
	'wind_speed_10m',
	'windSpeedKmh',
	'wind_speed',
	'windSpeed',
	'wind',
	'wind.speed'
];
const PRECIP_KEYS = ['precipitation', 'precipMm', 'precip', 'rain', 'rain.1h'];
const CODE_KEYS = ['weather_code', 'weatherCode', 'weathercode', 'code', 'condition_code'];
const SOIL_KEYS = ['soil_moisture', 'soilMoisture', 'soilMoisturePct', 'soil'];

/**
 * Normalize either an Open-Meteo response or a generic JSON weather payload
 * into the internal `WeatherForecast` shape.
 */
export function parseWeatherPayload(data: unknown, lat: number, lng: number): WeatherForecast {
	const root = asRecord(data);
	const currentRaw = asRecord(root.current ?? root.observations ?? root.main ?? root);
	const dailyRaw = asRecord(root.daily);
	const dates: string[] = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];
	const scopes = [currentRaw, root];

	const daily: WeatherDayForecast[] = dates.slice(0, 5).map((date, idx) => ({
		date,
		weatherCode: Number(dailyRaw.weather_code?.[idx] ?? dailyRaw.weatherCode?.[idx] ?? 0),
		tempMaxC: Number(
			dailyRaw.temperature_2m_max?.[idx] ?? dailyRaw.tempMax?.[idx] ?? dailyRaw.temp_max?.[idx] ?? 0
		),
		tempMinC: Number(
			dailyRaw.temperature_2m_min?.[idx] ?? dailyRaw.tempMin?.[idx] ?? dailyRaw.temp_min?.[idx] ?? 0
		),
		precipitationSumMm: Number(
			dailyRaw.precipitation_sum?.[idx] ?? dailyRaw.precipitation?.[idx] ?? 0
		),
		precipitationProbMax: Number(
			dailyRaw.precipitation_probability_max?.[idx] ??
				dailyRaw.precipitation_probability?.[idx] ??
				0
		)
	}));

	return {
		latitude: lat,
		longitude: lng,
		fetchedAt: new Date().toISOString(),
		current: {
			temperatureC: readAny(scopes, TEMP_KEYS) ?? daily[0]?.tempMaxC ?? 0,
			humidityPct: readAny(scopes, HUMIDITY_KEYS) ?? 0,
			precipitationMm: readAny(scopes, PRECIP_KEYS) ?? 0,
			weatherCode: readAny(scopes, CODE_KEYS) ?? daily[0]?.weatherCode ?? 0,
			windSpeedKmh: readAny(scopes, WIND_KEYS) ?? 0
		},
		daily,
		alerts: buildWeatherAlerts(daily)
	};
}

export function parseIotPayload(data: unknown): IotReading {
	const root = asRecord(data);
	const scopes = [asRecord(root.current ?? root.data ?? root.sensor ?? root), root];
	return {
		temperatureC: readAny(scopes, TEMP_KEYS),
		humidityPct: readAny(scopes, HUMIDITY_KEYS),
		windKmh: readAny(scopes, WIND_KEYS),
		soilMoisturePct: readAny(scopes, SOIL_KEYS),
		fetchedAt: new Date().toISOString()
	};
}

function buildWeatherUrl(
	lat: number,
	lng: number
): { url: string; headers: Record<string, string> } {
	const cfg = settings.state.weather;
	const headers: Record<string, string> = { Accept: 'application/json' };

	if (cfg.provider === 'custom') {
		const raw = cfg.customUrl.trim();
		if (!raw) throw new Error('Custom weather endpoint URL is not configured');
		if (cfg.apiKey.trim()) headers['X-Api-Key'] = cfg.apiKey.trim();

		const hasCoord = /\{(lat|lng|lon)\}/i.test(raw);
		let url = raw
			.replace(/\{lat\}/gi, lat.toFixed(4))
			.replace(/\{lng\}/gi, lng.toFixed(4))
			.replace(/\{lon\}/gi, lng.toFixed(4))
			.replace(/\{key\}/gi, encodeURIComponent(cfg.apiKey.trim()));
		if (!hasCoord) {
			const parsed = new URL(url);
			parsed.searchParams.set('latitude', lat.toFixed(4));
			parsed.searchParams.set('longitude', lng.toFixed(4));
			url = parsed.toString();
		}
		return { url, headers };
	}

	const params = new URLSearchParams({
		latitude: lat.toFixed(4),
		longitude: lng.toFixed(4),
		current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
		daily:
			'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
		timezone: 'auto',
		forecast_days: '5'
	});
	return {
		url: `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
		headers
	};
}

function mergeIotCurrent(current: WeatherCurrent, iot: IotReading): WeatherCurrent {
	return {
		...current,
		temperatureC: iot.temperatureC ?? current.temperatureC,
		humidityPct: iot.humidityPct ?? current.humidityPct,
		windSpeedKmh: iot.windKmh ?? current.windSpeedKmh
	};
}

export function evaluateSoilPh(ph: number): SoilBadgeInfo {
	if (ph >= 6.0 && ph <= 7.0) return { label: 'Optimal', tone: 'positive' };
	if ((ph >= 5.5 && ph < 6.0) || (ph > 7.0 && ph <= 7.5)) {
		return { label: ph < 6.0 ? 'Slightly Acidic' : 'Slightly Alkaline', tone: 'warning' };
	}
	return { label: ph < 5.5 ? 'Too Acidic' : 'Too Alkaline', tone: 'negative' };
}

export function evaluateSoilEc(ecMs: number): SoilBadgeInfo {
	if (ecMs >= 0.2 && ecMs <= 1.5) return { label: 'Optimal', tone: 'positive' };
	if (ecMs < 0.2) return { label: 'Low Fertility', tone: 'warning' };
	if (ecMs <= 2.5) return { label: 'Elevated', tone: 'warning' };
	return { label: 'High Salinity', tone: 'negative' };
}

export function evaluateSoilN(nPpm: number): SoilBadgeInfo {
	if (nPpm >= 25 && nPpm <= 50) return { label: 'Optimal', tone: 'positive' };
	if (nPpm < 25) return { label: 'Low N', tone: 'warning' };
	return { label: 'High N', tone: 'info' };
}

export function evaluateSoilP(pPpm: number): SoilBadgeInfo {
	if (pPpm >= 20 && pPpm <= 50) return { label: 'Optimal', tone: 'positive' };
	if (pPpm < 20) return { label: 'Low P', tone: 'warning' };
	return { label: 'High P', tone: 'info' };
}

export function evaluateSoilK(kPpm: number): SoilBadgeInfo {
	if (kPpm >= 120 && kPpm <= 250) return { label: 'Optimal', tone: 'positive' };
	if (kPpm < 120) return { label: 'Low K', tone: 'warning' };
	return { label: 'High K', tone: 'info' };
}

export function evaluateSoilOm(omPct: number): SoilBadgeInfo {
	if (omPct >= 3.0) return { label: 'Rich OM', tone: 'positive' };
	if (omPct >= 1.5) return { label: 'Moderate', tone: 'warning' };
	return { label: 'Low OM', tone: 'negative' };
}

function buildWeatherAlerts(daily: WeatherDayForecast[]): WeatherAlert[] {
	const alerts: WeatherAlert[] = [];
	const hotDays = daily.filter((d) => d.tempMaxC >= 36);
	if (hotDays.length > 0) {
		const peak = Math.max(...hotDays.map((d) => d.tempMaxC));
		alerts.push({
			id: 'alert_heatwave',
			type: 'heatwave',
			severity: peak >= 39 ? 'danger' : 'warning',
			title: `Heatwave Risk (${Math.round(peak)}°C peak)`,
			detail: `${hotDays.length} day${hotDays.length > 1 ? 's' : ''} forecast ≥ 36°C. Increase drip frequency, mulch beds, and avoid midday spraying.`
		});
	}

	const heavyRainDays = daily.filter(
		(d) =>
			d.precipitationSumMm >= 25 || (d.precipitationProbMax >= 80 && d.precipitationSumMm >= 15)
	);
	if (heavyRainDays.length > 0) {
		const maxRain = Math.max(...heavyRainDays.map((d) => d.precipitationSumMm));
		alerts.push({
			id: 'alert_heavy_rain',
			type: 'heavy_rain',
			severity: maxRain >= 50 ? 'danger' : 'warning',
			title: `Heavy Rain Alert (${maxRain.toFixed(1)} mm)`,
			detail: `${heavyRainDays.length} day${heavyRainDays.length > 1 ? 's' : ''} with heavy rainfall expected. Pause scheduled irrigation and check field drainage.`
		});
	}

	const frostDays = daily.filter((d) => d.tempMinC <= 2);
	if (frostDays.length > 0) {
		const low = Math.min(...frostDays.map((d) => d.tempMinC));
		alerts.push({
			id: 'alert_frost',
			type: 'frost',
			severity: low <= 0 ? 'danger' : 'warning',
			title: `Frost Advisory (${Math.round(low)}°C low)`,
			detail: 'Protect tender seedlings and greenhouse vents overnight.'
		});
	}

	return alerts;
}

function emptyAgronomyState(): AgronomyPersistedState {
	return {
		pestSightings: [],
		treatments: [],
		irrigationSchedules: [],
		soilTests: []
	};
}

function loadPersisted(): AgronomyPersistedState {
	if (!browser) return emptyAgronomyState();
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return emptyAgronomyState();
		const parsed = JSON.parse(raw) as Partial<AgronomyPersistedState>;
		return {
			pestSightings: Array.isArray(parsed.pestSightings) ? parsed.pestSightings : [],
			treatments: Array.isArray(parsed.treatments) ? parsed.treatments : [],
			irrigationSchedules: Array.isArray(parsed.irrigationSchedules)
				? parsed.irrigationSchedules
				: [],
			soilTests: Array.isArray(parsed.soilTests) ? parsed.soilTests : []
		};
	} catch {
		return emptyAgronomyState();
	}
}

function loadCachedWeather(): WeatherForecast | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(WEATHER_CACHE_KEY);
		if (!raw) return null;
		return JSON.parse(raw) as WeatherForecast;
	} catch {
		return null;
	}
}

function isHttpUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}

class AgronomyStore {
	state = $state<AgronomyPersistedState>(loadPersisted());
	nowMs = $state<number>(Date.now());

	weather = $state<WeatherForecast | null>(loadCachedWeather());
	weatherLoading = $state<boolean>(false);
	weatherError = $state<string | null>(null);
	weatherOffline = $state<boolean>(false);
	weatherSource = $state<WeatherSource | null>(loadCachedWeather() ? 'cache' : null);

	iotReading = $state<IotReading | null>(null);
	iotLoading = $state<boolean>(false);
	iotError = $state<string | null>(null);

	private clockTimer: ReturnType<typeof setInterval> | null = null;

	constructor() {
		if (browser) {
			this.clockTimer = setInterval(() => {
				this.nowMs = Date.now();
			}, 30_000);
		}
	}

	private persist() {
		if (!browser) return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
		} catch {
			// Ignore quota errors in offline/private mode
		}
	}

	private persistWeather(forecast: WeatherForecast) {
		if (!browser) return;
		try {
			localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(forecast));
		} catch {
			// Ignore quota errors
		}
	}

	// ---- Derived PHI / REI Safety Locks ----

	get activeSafetyLocks(): ActiveSafetyLock[] {
		const now = this.nowMs;
		const locks: ActiveSafetyLock[] = [];
		for (const treatment of this.state.treatments) {
			const phiMs = treatment.safeHarvestAt ? Date.parse(treatment.safeHarvestAt) - now : 0;
			const reiMs = treatment.safeReentryAt ? Date.parse(treatment.safeReentryAt) - now : 0;
			const phiActive = phiMs > 0;
			const reiActive = reiMs > 0;
			if (phiActive || reiActive) {
				locks.push({
					treatment,
					phiActive,
					reiActive,
					phiRemainingMs: Math.max(0, phiMs),
					reiRemainingMs: Math.max(0, reiMs)
				});
			}
		}
		return locks.sort((a, b) => {
			// Prioritize active REI (immediate worker hazard) then longest PHI
			if (a.reiActive !== b.reiActive) return a.reiActive ? -1 : 1;
			return b.phiRemainingMs - a.phiRemainingMs;
		});
	}

	get activePhiCount(): number {
		return this.activeSafetyLocks.filter((l) => l.phiActive).length;
	}

	get activeReiCount(): number {
		return this.activeSafetyLocks.filter((l) => l.reiActive).length;
	}

	get activeIrrigationCount(): number {
		return this.state.irrigationSchedules.filter((s) => s.active).length;
	}

	// ---- Pest Sightings CRUD ----

	addPestSighting(input: Omit<PestSighting, 'id'>): PestSighting {
		const record: PestSighting = {
			id: newId('pest'),
			...input
		};
		this.state.pestSightings = [record, ...this.state.pestSightings];
		this.persist();
		return record;
	}

	removePestSighting(id: string) {
		this.state.pestSightings = this.state.pestSightings.filter((s) => s.id !== id);
		this.persist();
	}

	// ---- Treatment Records CRUD ----

	addTreatment(
		input: Omit<TreatmentRecord, 'id' | 'safeHarvestAt' | 'safeReentryAt'>
	): TreatmentRecord {
		const { safeHarvestAt, safeReentryAt } = computeSafetyTimestamps(
			input.appliedAt,
			input.phiDays,
			input.reiHours
		);
		const record: TreatmentRecord = {
			id: newId('trt'),
			...input,
			safeHarvestAt,
			safeReentryAt
		};
		this.state.treatments = [record, ...this.state.treatments];
		this.nowMs = Date.now();
		this.persist();
		return record;
	}

	removeTreatment(id: string) {
		this.state.treatments = this.state.treatments.filter((t) => t.id !== id);
		this.persist();
	}

	// ---- Irrigation Schedules CRUD ----

	addIrrigationSchedule(input: Omit<IrrigationSchedule, 'id'>): IrrigationSchedule {
		const record: IrrigationSchedule = {
			id: newId('irr'),
			...input
		};
		this.state.irrigationSchedules = [record, ...this.state.irrigationSchedules];
		this.persist();
		return record;
	}

	updateIrrigationSchedule(id: string, patch: Partial<Omit<IrrigationSchedule, 'id'>>) {
		this.state.irrigationSchedules = this.state.irrigationSchedules.map((s) =>
			s.id === id ? { ...s, ...patch } : s
		);
		this.persist();
	}

	toggleIrrigationSchedule(id: string, active?: boolean) {
		this.state.irrigationSchedules = this.state.irrigationSchedules.map((s) =>
			s.id === id ? { ...s, active: active ?? !s.active } : s
		);
		this.persist();
	}

	removeIrrigationSchedule(id: string) {
		this.state.irrigationSchedules = this.state.irrigationSchedules.filter((s) => s.id !== id);
		this.persist();
	}

	// ---- Soil Lab Tests CRUD ----

	addSoilTest(input: Omit<SoilTest, 'id'>): SoilTest {
		const record: SoilTest = {
			id: newId('soil'),
			...input
		};
		this.state.soilTests = [record, ...this.state.soilTests];
		this.persist();
		return record;
	}

	removeSoilTest(id: string) {
		this.state.soilTests = this.state.soilTests.filter((t) => t.id !== id);
		this.persist();
	}

	// ---- Live Weather (Open-Meteo / custom endpoint) + IoT overlay ----

	/** Poll the optional IoT sensor gateway. Returns true when a fresh reading was loaded. */
	async fetchIot(force = false): Promise<boolean> {
		if (!browser) return false;
		const cfg = settings.state.weather;
		if (!cfg.iotEnabled || !cfg.iotUrl.trim()) {
			this.iotError = null;
			return false;
		}

		const endpoint = cfg.iotUrl.trim();
		if (!isHttpUrl(endpoint)) {
			// A bare value like `name@example.com` would be resolved relative to the
			// dev server and produce a confusing 404 — reject it before fetching.
			this.iotError = 'IoT gateway URL must start with http:// or https://';
			return false;
		}

		if (!force && this.iotReading) {
			const ageMs = Date.now() - Date.parse(this.iotReading.fetchedAt);
			if (ageMs < 60_000) return true;
		}

		this.iotLoading = true;
		this.iotError = null;
		try {
			const headers: Record<string, string> = { Accept: 'application/json' };
			if (cfg.iotToken.trim()) headers['X-Api-Token'] = cfg.iotToken.trim();

			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 8000);
			let res: Response;
			try {
				res = await fetch(endpoint, { headers, signal: controller.signal });
			} finally {
				clearTimeout(timeoutId);
			}

			if (!res.ok) throw new Error(`IoT gateway responded with HTTP ${res.status}`);
			this.iotReading = parseIotPayload(await res.json());
			return true;
		} catch (err) {
			this.iotError = err instanceof Error ? err.message : 'Unable to reach the IoT gateway';
			return false;
		} finally {
			this.iotLoading = false;
		}
	}

	async fetchWeather(lat: number, lng: number, force = false): Promise<void> {
		if (!browser) return;
		const cfg = settings.state.weather;

		// Reuse a fresh forecast for the same coordinates unless the caller forces a refresh.
		if (!force && this.weather && cfg.provider === 'open-meteo' && !cfg.iotEnabled) {
			const ageMs = Date.now() - Date.parse(this.weather.fetchedAt);
			const sameCoords =
				Math.abs(this.weather.latitude - lat) < 0.01 &&
				Math.abs(this.weather.longitude - lng) < 0.01;
			if (sameCoords && ageMs < Math.max(1, cfg.refreshMinutes) * 60_000) {
				this.weatherOffline = false;
				this.weatherError = null;
				if (this.weatherSource === 'cache') this.weatherSource = 'open-meteo';
				return;
			}
		}

		this.weatherLoading = true;
		this.weatherError = null;

		let forecast: WeatherForecast | null = null;
		let source: WeatherSource = cfg.provider === 'custom' ? 'custom' : 'open-meteo';

		try {
			const { url, headers } = buildWeatherUrl(lat, lng);
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 8000);
			let res: Response;
			try {
				res = await fetch(url, { headers, signal: controller.signal });
			} finally {
				clearTimeout(timeoutId);
			}

			if (!res.ok) throw new Error(`Weather API responded with HTTP ${res.status}`);
			forecast = parseWeatherPayload(await res.json(), lat, lng);
		} catch (err) {
			this.weatherError =
				err instanceof Error ? err.message : 'Unable to reach the weather service';
		}

		const iotLive = cfg.iotEnabled ? await this.fetchIot(force) : false;

		if (forecast) {
			if (cfg.iotEnabled && this.iotReading && (iotLive || this.iotError)) {
				forecast.current = mergeIotCurrent(forecast.current, this.iotReading);
				source = 'iot';
			}
			this.weather = forecast;
			this.weatherSource = source;
			this.weatherOffline = !!this.weatherError;
			this.persistWeather(forecast);
		} else if (this.weather) {
			// Keep the cached forecast; overlay a live IoT reading when available.
			if (this.iotReading) {
				this.weather = {
					...this.weather,
					current: mergeIotCurrent(this.weather.current, this.iotReading)
				};
				this.weatherSource = 'iot';
			} else {
				this.weatherSource = 'cache';
			}
			this.weatherOffline = true;
		} else if (iotLive && this.iotReading) {
			// Weather API unavailable but the local gateway is reachable.
			this.weather = {
				latitude: lat,
				longitude: lng,
				fetchedAt: new Date().toISOString(),
				current: {
					temperatureC: this.iotReading.temperatureC ?? 0,
					humidityPct: this.iotReading.humidityPct ?? 0,
					precipitationMm: 0,
					weatherCode: 0,
					windSpeedKmh: this.iotReading.windKmh ?? 0
				},
				daily: [],
				alerts: []
			};
			this.weatherSource = 'iot';
			this.weatherOffline = false;
			this.persistWeather(this.weather);
		} else {
			this.weatherOffline = true;
		}

		this.weatherLoading = false;
	}
}

export const agronomy = new AgronomyStore();
