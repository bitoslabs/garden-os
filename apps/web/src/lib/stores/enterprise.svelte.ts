import { browser } from '$app/environment';
import type { WorkerRole } from '$lib/core/generated/WorkerRole';
import type { WorkerProfile } from '$lib/core/generated/WorkerProfile';
import type { LaborLog } from '$lib/core/generated/LaborLog';
import type { SensorMetric } from '$lib/core/generated/SensorMetric';
import type { SensorReading } from '$lib/core/generated/SensorReading';
import type { CertificationStandard } from '$lib/core/generated/CertificationStandard';
import type { CertificationStatus } from '$lib/core/generated/CertificationStatus';
import type { Certification } from '$lib/core/generated/Certification';
import type { ComplianceStatus } from '$lib/core/generated/ComplianceStatus';
import type { ComplianceLog } from '$lib/core/generated/ComplianceLog';
import { garden } from './garden.svelte';

export type {
	WorkerRole,
	WorkerProfile,
	LaborLog,
	SensorMetric,
	SensorReading,
	CertificationStandard,
	CertificationStatus,
	Certification,
	ComplianceStatus,
	ComplianceLog
};

export interface EnterpriseState {
	workers: WorkerProfile[];
	laborLogs: LaborLog[];
	sensorReadings: SensorReading[];
	certifications: Certification[];
	complianceLogs: ComplianceLog[];
}

export type TelemetryTone = 'positive' | 'warning' | 'negative';

export interface SensorMetricMeta {
	label: string;
	unit: string;
	icon: string;
	minOptimal: number;
	maxOptimal: number;
	minWarn: number;
	maxWarn: number;
	hint: string;
}

export const SENSOR_METRIC_META: Record<SensorMetric, SensorMetricMeta> = {
	temp_c: {
		label: 'Air Temp',
		unit: '°C',
		icon: 'thermometer',
		minOptimal: 18,
		maxOptimal: 30,
		minWarn: 12,
		maxWarn: 35,
		hint: 'Optimal 18–30 °C'
	},
	rh_pct: {
		label: 'Relative Humidity',
		unit: '%',
		icon: 'droplets',
		minOptimal: 50,
		maxOptimal: 75,
		minWarn: 35,
		maxWarn: 85,
		hint: 'Optimal 50–75 %'
	},
	vpd_kpa: {
		label: 'VPD',
		unit: 'kPa',
		icon: 'wind',
		minOptimal: 0.8,
		maxOptimal: 1.2,
		minWarn: 0.4,
		maxWarn: 1.6,
		hint: 'Optimal 0.8–1.2 kPa'
	},
	soil_moisture: {
		label: 'Soil Moisture',
		unit: '%',
		icon: 'waves',
		minOptimal: 35,
		maxOptimal: 65,
		minWarn: 20,
		maxWarn: 80,
		hint: 'Optimal 35–65 %'
	},
	ec_ms: {
		label: 'Hydroponic EC',
		unit: 'mS/cm',
		icon: 'zap',
		minOptimal: 1.0,
		maxOptimal: 2.2,
		minWarn: 0.5,
		maxWarn: 3.0,
		hint: 'Optimal 1.0–2.2 mS/cm'
	},
	ph: {
		label: 'Solution pH',
		unit: 'pH',
		icon: 'flask-conical',
		minOptimal: 5.5,
		maxOptimal: 6.5,
		minWarn: 5.0,
		maxWarn: 7.2,
		hint: 'Optimal 5.5–6.5'
	},
	do_mg_l: {
		label: 'Aquaculture DO',
		unit: 'mg/L',
		icon: 'fish',
		minOptimal: 5.5,
		maxOptimal: 9.0,
		minWarn: 4.0,
		maxWarn: 12.0,
		hint: 'Optimal ≥ 5.5 mg/L'
	},
	co2_ppm: {
		label: 'CO₂',
		unit: 'ppm',
		icon: 'cloud',
		minOptimal: 400,
		maxOptimal: 1200,
		minWarn: 300,
		maxWarn: 1800,
		hint: 'Optimal 400–1200 ppm'
	}
};

export function evaluateSensorMetric(
	metric: SensorMetric,
	value: number
): { label: string; tone: TelemetryTone } {
	const m = SENSOR_METRIC_META[metric];
	if (value >= m.minOptimal && value <= m.maxOptimal) {
		return { label: 'Optimal', tone: 'positive' };
	}
	if (value >= m.minWarn && value <= m.maxWarn) {
		return { label: value < m.minOptimal ? 'Low' : 'Elevated', tone: 'warning' };
	}
	return { label: value < m.minWarn ? 'Critical Low' : 'Critical High', tone: 'negative' };
}

const STORAGE_KEY = 'gardenos:enterprise:v1';

let uid = 0;
function newId(prefix: string): string {
	return `${prefix}_${Date.now().toString(36)}${(uid++).toString(36)}`;
}

function emptyEnterpriseState(): EnterpriseState {
	return {
		workers: [],
		laborLogs: [],
		sensorReadings: [],
		certifications: [],
		complianceLogs: []
	};
}

function loadPersisted(): EnterpriseState {
	if (!browser) return emptyEnterpriseState();
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return emptyEnterpriseState();
		const parsed = JSON.parse(raw) as Partial<EnterpriseState>;
		return {
			workers: Array.isArray(parsed.workers) ? parsed.workers : [],
			laborLogs: Array.isArray(parsed.laborLogs) ? parsed.laborLogs : [],
			sensorReadings: Array.isArray(parsed.sensorReadings) ? parsed.sensorReadings : [],
			certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
			complianceLogs: Array.isArray(parsed.complianceLogs) ? parsed.complianceLogs : []
		};
	} catch {
		return emptyEnterpriseState();
	}
}

class EnterpriseStore {
	state = $state<EnterpriseState>(loadPersisted());

	private persist() {
		if (!browser) return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
		} catch {
			// Ignore quota errors in private/offline mode
		}
	}

	// ---- Lookups & Aggregates ----

	get workerById(): Record<string, WorkerProfile> {
		return Object.fromEntries(this.state.workers.map((w) => [w.id, w]));
	}

	get certificationById(): Record<string, Certification> {
		return Object.fromEntries(this.state.certifications.map((c) => [c.id, c]));
	}

	get activeWorkersCount(): number {
		return this.state.workers.filter((w) => w.active).length;
	}

	get totalLaborHours(): number {
		return this.state.laborLogs.reduce((s, l) => s + l.hours, 0);
	}

	get totalLaborCost(): number {
		return this.state.laborLogs.reduce((s, l) => s + l.totalCost, 0);
	}

	get latestByMetric(): Partial<Record<SensorMetric, SensorReading>> {
		const map: Partial<Record<SensorMetric, SensorReading>> = {};
		const sorted = [...this.state.sensorReadings].sort((a, b) =>
			b.recordedAt.localeCompare(a.recordedAt)
		);
		for (const r of sorted) {
			if (!map[r.metric]) map[r.metric] = r;
		}
		return map;
	}

	// ---- Workers CRUD ----

	addWorker(input: Omit<WorkerProfile, 'id'>): WorkerProfile {
		const record: WorkerProfile = { id: newId('wrk'), ...input };
		this.state.workers = [record, ...this.state.workers];
		this.persist();
		return record;
	}

	updateWorker(id: string, patch: Partial<Omit<WorkerProfile, 'id'>>) {
		this.state.workers = this.state.workers.map((w) => (w.id === id ? { ...w, ...patch } : w));
		this.persist();
	}

	removeWorker(id: string) {
		this.state.workers = this.state.workers.filter((w) => w.id !== id);
		this.persist();
	}

	// ---- Labor Logs CRUD ----

	logLabor(
		input: Omit<LaborLog, 'id' | 'financeId'>,
		generateFinance = false
	): LaborLog {
		let financeId: string | null = null;
		if (generateFinance && input.totalCost > 0) {
			const workerName = this.workerById[input.workerId]?.name ?? 'Crew';
			const fin = garden.addFinance({
				type: 'expense',
				category: 'labor',
				amount: input.totalCost,
				currency: input.currency,
				date: input.date,
				description: `Labor: ${workerName} (${input.hours}h${input.pieceQty ? `, ${input.pieceQty} pcs` : ''})`
			});
			financeId = fin.id;
		}
		const record: LaborLog = {
			id: newId('lab'),
			...input,
			financeId
		};
		this.state.laborLogs = [record, ...this.state.laborLogs];
		this.persist();
		return record;
	}

	removeLaborLog(id: string) {
		this.state.laborLogs = this.state.laborLogs.filter((l) => l.id !== id);
		this.persist();
	}

	// ---- Sensor Readings CRUD ----

	logSensorReading(input: Omit<SensorReading, 'id'>): SensorReading {
		const record: SensorReading = { id: newId('sns'), ...input };
		this.state.sensorReadings = [record, ...this.state.sensorReadings];
		this.persist();
		return record;
	}

	removeSensorReading(id: string) {
		this.state.sensorReadings = this.state.sensorReadings.filter((r) => r.id !== id);
		this.persist();
	}

	// ---- Certifications & Compliance CRUD ----

	addCertification(input: Omit<Certification, 'id'>): Certification {
		const record: Certification = { id: newId('crt'), ...input };
		this.state.certifications = [record, ...this.state.certifications];
		this.persist();
		return record;
	}

	updateCertification(id: string, patch: Partial<Omit<Certification, 'id'>>) {
		this.state.certifications = this.state.certifications.map((c) =>
			c.id === id ? { ...c, ...patch } : c
		);
		this.persist();
	}

	removeCertification(id: string) {
		this.state.certifications = this.state.certifications.filter((c) => c.id !== id);
		this.persist();
	}

	logCompliance(input: Omit<ComplianceLog, 'id'>): ComplianceLog {
		const record: ComplianceLog = { id: newId('cmp'), ...input };
		this.state.complianceLogs = [record, ...this.state.complianceLogs];
		this.persist();
		return record;
	}

	removeComplianceLog(id: string) {
		this.state.complianceLogs = this.state.complianceLogs.filter((l) => l.id !== id);
		this.persist();
	}
}

export const enterprise = new EnterpriseStore();
