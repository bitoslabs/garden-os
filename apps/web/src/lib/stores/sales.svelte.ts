import { browser } from '$app/environment';
import type { AreaUnit } from '$lib/core/generated/AreaUnit';
import type { ColdChainLog } from '$lib/core/generated/ColdChainLog';
import type { CsaFrequency } from '$lib/core/generated/CsaFrequency';
import type { CsaStatus } from '$lib/core/generated/CsaStatus';
import type { CsaSubscription } from '$lib/core/generated/CsaSubscription';
import type { Customer } from '$lib/core/generated/Customer';
import type { CustomerType } from '$lib/core/generated/CustomerType';
import type { FulfillmentStatus } from '$lib/core/generated/FulfillmentStatus';
import type { Harvest } from '$lib/core/generated/Harvest';
import type { HarvestLot } from '$lib/core/generated/HarvestLot';
import type { HarvestQuality } from '$lib/core/generated/HarvestQuality';
import type { LotTraceReport } from '$lib/core/generated/LotTraceReport';
import type { OutgrowerIntake } from '$lib/core/generated/OutgrowerIntake';
import type { OutgrowerMember } from '$lib/core/generated/OutgrowerMember';
import type { PaymentMethod } from '$lib/core/generated/PaymentMethod';
import type { PaymentStatus } from '$lib/core/generated/PaymentStatus';
import type { PriceQuote } from '$lib/core/generated/PriceQuote';
import type { PriceTier } from '$lib/core/generated/PriceTier';
import type { ProductSku } from '$lib/core/generated/ProductSku';
import type { ProductType } from '$lib/core/generated/ProductType';
import type { SaleOrder } from '$lib/core/generated/SaleOrder';
import type { SaleOrderItem } from '$lib/core/generated/SaleOrderItem';
import type { SalesChannel } from '$lib/core/generated/SalesChannel';
import type { Unit } from '$lib/core/generated/Unit';
import { agronomy } from './agronomy.svelte';
import { garden } from './garden.svelte';
import { settings } from './settings.svelte';

export type {
	AreaUnit,
	ColdChainLog,
	CsaFrequency,
	CsaStatus,
	CsaSubscription,
	Customer,
	CustomerType,
	FulfillmentStatus,
	HarvestLot,
	HarvestQuality,
	LotTraceReport,
	OutgrowerIntake,
	OutgrowerMember,
	PaymentMethod,
	PaymentStatus,
	PriceQuote,
	PriceTier,
	ProductSku,
	ProductType,
	SaleOrder,
	SaleOrderItem,
	SalesChannel,
	Unit
};

export interface SalesState {
	harvestLots: HarvestLot[];
	productSkus: ProductSku[];
	saleOrders: SaleOrder[];
	customers: Customer[];
	priceQuotes: PriceQuote[];
	csaSubscriptions: CsaSubscription[];
	coldChainLogs: ColdChainLog[];
	outgrowers: OutgrowerMember[];
	outgrowerIntakes: OutgrowerIntake[];
}

export interface PickAndPackRow {
	skuId: string;
	skuName: string;
	unit: Unit;
	sellByWeight: boolean;
	totalQty: number;
	totalWeight: number;
	orderCount: number;
	lotCodes: string[];
	orders: {
		orderId: string;
		orderNumber: string;
		customerName: string;
		channel: SalesChannel;
		qty: number;
		actualWeight: number | null;
		fulfillmentStatus: FulfillmentStatus;
	}[];
}

export interface MarketComparisonRow {
	cropId: string;
	cropName: string;
	unit: Unit;
	marketAvg: number;
	realizedAvg: number | null;
	diffPct: number | null;
	quoteCount: number;
	latestMarket: string;
	currency: string;
}

const STORAGE_KEY = 'gardenos_sales_v1';

let uid = 0;
function newId(prefix: string): string {
	return `${prefix}_${Date.now().toString(36)}${(uid++).toString(36)}`;
}

export function generateLotCode(cropName: string, plotCode = 'P01'): string {
	const d = new Date();
	const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
	const slug =
		cropName
			.replace(/[^a-zA-Z0-9]/g, '')
			.slice(0, 3)
			.toUpperCase() || 'CRP';
	const seq = String(Math.floor(Math.random() * 90) + 10);
	return `LOT-${ymd}-${plotCode.toUpperCase().slice(0, 4)}-${slug}-${seq}`;
}

function defaultSeed(currencyCode: string): SalesState {
	const now = new Date();
	const isoToday = now.toISOString();
	const isoYesterday = new Date(now.getTime() - 86_400_000).toISOString();
	const isoTwoDaysAgo = new Date(now.getTime() - 2 * 86_400_000).toISOString();
	const isoExpiry = new Date(now.getTime() + 7 * 86_400_000).toISOString();
	const isLak = currencyCode === 'LAK';
	const scale = isLak ? 20_000 : currencyCode === 'THB' ? 35 : 1;

	const price = (usd: number) => Math.round(usd * scale * 100) / 100;

	const firstCropId = garden.state.crops[0]?.id ?? 'crop_tomato';
	const secondCropId = garden.state.crops[1]?.id ?? 'crop_lettuce';
	const thirdCropId = garden.state.crops[2]?.id ?? 'crop_chili';
	const firstPlotId = garden.state.plots[0]?.id ?? 'plot_1';

	const lots: HarvestLot[] = [
		{
			id: 'lot_seed_1',
			lotCode: 'LOT-20261207-P01-TOM-01',
			harvestId: garden.state.harvests[0]?.id ?? 'hv_seed_1',
			cropId: firstCropId,
			plotId: firstPlotId,
			initialQty: 65,
			remainingQty: 18,
			packedQty: 44,
			shrinkageQty: 3,
			unit: 'kg',
			quality: 'A',
			harvestedAt: isoYesterday,
			expiresAt: isoExpiry,
			phiVerified: true,
			storageLocation: 'Cold Room A · Rack 2',
			notes: 'Morning harvest, field heat removed within 45 mins'
		},
		{
			id: 'lot_seed_2',
			lotCode: 'LOT-20261207-P01-LET-02',
			harvestId: garden.state.harvests[1]?.id ?? 'hv_seed_2',
			cropId: secondCropId,
			plotId: firstPlotId,
			initialQty: 40,
			remainingQty: 12,
			packedQty: 26,
			shrinkageQty: 2,
			unit: 'bunch',
			quality: 'A',
			harvestedAt: isoToday,
			expiresAt: isoExpiry,
			phiVerified: true,
			storageLocation: 'Wash Station · Cooler 1',
			notes: 'Hydro-cooled organic heads'
		}
	];

	const skus: ProductSku[] = [
		{
			id: 'sku_seed_1',
			name: 'Heirloom Tomatoes (Grade A)',
			cropId: firstCropId,
			livestockProduct: null,
			unit: 'kg',
			sellByWeight: true,
			retailPrice: price(3.5),
			wholesalePrice: price(2.6),
			currency: currencyCode,
			availableStock: 44,
			linkedLotIds: ['lot_seed_1'],
			published: true,
			notes: 'Catch-weight farmstand & restaurant pack'
		},
		{
			id: 'sku_seed_2',
			name: 'Crisp Butterhead Lettuce',
			cropId: secondCropId,
			livestockProduct: null,
			unit: 'bunch',
			sellByWeight: false,
			retailPrice: price(2.0),
			wholesalePrice: price(1.4),
			currency: currencyCode,
			availableStock: 26,
			linkedLotIds: ['lot_seed_2'],
			published: true,
			notes: 'Washed & trimmed ready-to-eat bunches'
		},
		{
			id: 'sku_seed_3',
			name: 'Bird-Eye Chili (Fresh)',
			cropId: thirdCropId,
			livestockProduct: null,
			unit: 'kg',
			sellByWeight: true,
			retailPrice: price(5.0),
			wholesalePrice: price(3.8),
			currency: currencyCode,
			availableStock: 14.5,
			linkedLotIds: [],
			published: true,
			notes: 'High-heat local cultivar'
		},
		{
			id: 'sku_seed_4',
			name: 'Pasture-Raised Eggs (Tray 10)',
			cropId: null,
			livestockProduct: 'eggs',
			unit: 'piece',
			sellByWeight: false,
			retailPrice: price(3.0),
			wholesalePrice: price(2.4),
			currency: currencyCode,
			availableStock: 18,
			linkedLotIds: [],
			published: false,
			notes: 'Collected daily from free-range flock'
		}
	];

	const customers: Customer[] = [
		{
			id: 'cust_seed_1',
			name: 'Kualao Bistro & Kitchen',
			customerType: 'restaurant',
			phone: '+856 20 5551 2201',
			email: 'chef@kualaobistro.example',
			address: 'Chanthabouly District, Vientiane',
			deliveryZone: 'Central Vientiane',
			priceTier: 'wholesale',
			paymentTermsDays: 15,
			creditLimit: price(1500),
			notes: 'Prefers Tuesday & Friday 07:00 delivery'
		},
		{
			id: 'cust_seed_2',
			name: 'Green Basket Organic Co-op',
			customerType: 'wholesale',
			phone: '+856 20 5558 8840',
			email: 'orders@greenbasket.example',
			address: 'Sisattanak, Vientiane',
			deliveryZone: 'South Ring',
			priceTier: 'wholesale',
			paymentTermsDays: 30,
			creditLimit: price(4000),
			notes: 'Requires lot code on every crate label'
		},
		{
			id: 'cust_seed_3',
			name: 'Noy Sengsavanh (CSA Member)',
			customerType: 'csa',
			phone: '+856 20 9912 3400',
			email: 'noy.s@example.com',
			address: 'Xaysettha, Vientiane',
			deliveryZone: 'East Zone',
			priceTier: 'retail',
			paymentTermsDays: 0,
			creditLimit: null,
			notes: 'Weekly Saturday market pickup'
		}
	];

	const orders: SaleOrder[] = [
		{
			id: 'ord_seed_1',
			orderNumber: 'ORD-2026-0001',
			channel: 'wholesale',
			customerId: 'cust_seed_1',
			items: [
				{
					skuId: 'sku_seed_1',
					lotId: 'lot_seed_1',
					qty: 12,
					actualWeight: 12.4,
					unitPrice: price(2.6),
					lineTotal: Math.round(12.4 * price(2.6) * 100) / 100
				},
				{
					skuId: 'sku_seed_2',
					lotId: 'lot_seed_2',
					qty: 10,
					actualWeight: null,
					unitPrice: price(1.4),
					lineTotal: Math.round(10 * price(1.4) * 100) / 100
				}
			],
			subtotal: Math.round((12.4 * price(2.6) + 10 * price(1.4)) * 100) / 100,
			discount: 0,
			tax: 0,
			total: Math.round((12.4 * price(2.6) + 10 * price(1.4)) * 100) / 100,
			currency: currencyCode,
			paymentMethod: 'credit',
			paymentStatus: 'pending',
			fulfillmentStatus: 'pending',
			orderedAt: isoToday,
			deliveryDate: isoToday.slice(0, 10),
			financeId: null,
			notes: 'Chef requested firm Grade A tomatoes for weekend menu'
		},
		{
			id: 'ord_seed_2',
			orderNumber: 'ORD-2026-0002',
			channel: 'pos',
			customerId: 'cust_seed_3',
			items: [
				{
					skuId: 'sku_seed_1',
					lotId: 'lot_seed_1',
					qty: 2,
					actualWeight: 2.15,
					unitPrice: price(3.5),
					lineTotal: Math.round(2.15 * price(3.5) * 100) / 100
				},
				{
					skuId: 'sku_seed_4',
					lotId: null,
					qty: 2,
					actualWeight: null,
					unitPrice: price(3.0),
					lineTotal: Math.round(2 * price(3.0) * 100) / 100
				}
			],
			subtotal: Math.round((2.15 * price(3.5) + 2 * price(3.0)) * 100) / 100,
			discount: 0,
			tax: 0,
			total: Math.round((2.15 * price(3.5) + 2 * price(3.0)) * 100) / 100,
			currency: currencyCode,
			paymentMethod: 'lao_qr',
			paymentStatus: 'paid',
			fulfillmentStatus: 'delivered',
			orderedAt: isoYesterday,
			deliveryDate: isoYesterday.slice(0, 10),
			financeId: null,
			notes: 'Paid via LaoQR at Saturday farmstand'
		}
	];

	const priceQuotes: PriceQuote[] = [
		{
			id: 'pq_seed_1',
			cropId: firstCropId,
			marketName: 'Vientiane Morning Market (Talat Khua Din)',
			grade: 'A',
			pricePerUnit: price(2.9),
			unit: 'kg',
			currency: currencyCode,
			observedAt: isoToday,
			source: 'Field scout',
			notes: 'Strong weekend demand'
		},
		{
			id: 'pq_seed_2',
			cropId: firstCropId,
			marketName: 'Dong Makkhai Wholesale Hub',
			grade: 'A',
			pricePerUnit: price(2.4),
			unit: 'kg',
			currency: currencyCode,
			observedAt: isoTwoDaysAgo,
			source: 'Wholesale board',
			notes: 'Bulk crate rate'
		},
		{
			id: 'pq_seed_3',
			cropId: secondCropId,
			marketName: 'That Luang Organic Fair',
			grade: 'A',
			pricePerUnit: price(1.8),
			unit: 'bunch',
			currency: currencyCode,
			observedAt: isoYesterday,
			source: 'Direct observation',
			notes: 'Organic premium'
		}
	];

	const isoNextSat = new Date(now.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);
	const isoFollowingSat = new Date(now.getTime() + 10 * 86_400_000).toISOString().slice(0, 10);

	const csaSubscriptions: CsaSubscription[] = [
		{
			id: 'csa_seed_1',
			customerId: 'cust_seed_3',
			planName: 'Family Seasonal Harvest Box (5 kg)',
			frequency: 'weekly',
			pricePerBox: price(18),
			currency: currencyCode,
			nextDeliveryAt: isoNextSat,
			status: 'active',
			skipDates: [isoFollowingSat],
			notes: 'No bitter melon; extra cherry tomatoes when available'
		},
		{
			id: 'csa_seed_2',
			customerId: 'cust_seed_1',
			planName: 'Chef Salad & Herb Micro-Share',
			frequency: 'biweekly',
			pricePerBox: price(32),
			currency: currencyCode,
			nextDeliveryAt: isoNextSat,
			status: 'active',
			skipDates: [],
			notes: 'Morning drop-off with wholesale crate'
		}
	];

	const coldChainLogs: ColdChainLog[] = [
		{
			id: 'cc_seed_1',
			storageLocation: 'Cold Room A · Rack 2',
			lotId: 'lot_seed_1',
			tempC: 4.2,
			humidityPct: 88,
			maxTempC: 8.0,
			recordedAt: isoToday,
			alertTriggered: false,
			notes: 'Morning packhouse check — optimal'
		},
		{
			id: 'cc_seed_2',
			storageLocation: 'Wash Station · Cooler 1',
			lotId: 'lot_seed_2',
			tempC: 3.1,
			humidityPct: 92,
			maxTempC: 5.0,
			recordedAt: isoYesterday,
			alertTriggered: false,
			notes: 'Hydro-cooler steady'
		}
	];

	const outgrowers: OutgrowerMember[] = [
		{
			id: 'og_seed_1',
			name: 'Somchai Phommavong',
			village: 'Ban Naxay, Vientiane',
			phone: '+856 20 5540 1182',
			area: 4.5,
			areaUnit: 'rai',
			primaryCrops: ['Heirloom Tomato', 'Bird-Eye Chili'],
			creditBalance: price(85),
			currency: currencyCode,
			active: true,
			notes: 'Seed & drip-tape advance for dry season'
		},
		{
			id: 'og_seed_2',
			name: 'Khamla Vongsa',
			village: 'Ban Phonhong',
			phone: '+856 20 5592 7731',
			area: 1.8,
			areaUnit: 'ha',
			primaryCrops: ['Butterhead Lettuce', 'Sweet Corn'],
			creditBalance: price(40),
			currency: currencyCode,
			active: true,
			notes: 'ASEAN GAP group member'
		}
	];

	const outgrowerIntakes: OutgrowerIntake[] = [
		{
			id: 'ogi_seed_1',
			memberId: 'og_seed_1',
			cropId: firstCropId,
			cropName: 'Heirloom Tomato',
			quantity: 120,
			unit: 'kg',
			quality: 'A',
			unitPrice: price(1.8),
			grossAmount: Math.round(120 * price(1.8) * 100) / 100,
			inputCreditDeduction: price(35),
			transportFee: price(8),
			netPayout: Math.max(
				0,
				Math.round((120 * price(1.8) - price(35) - price(8)) * 100) / 100
			),
			currency: currencyCode,
			receivedAt: isoYesterday,
			settled: true,
			financeId: null,
			notes: 'Collection center morning intake — Grade A crates'
		},
		{
			id: 'ogi_seed_2',
			memberId: 'og_seed_2',
			cropId: secondCropId,
			cropName: 'Butterhead Lettuce',
			quantity: 65,
			unit: 'kg',
			quality: 'A',
			unitPrice: price(1.5),
			grossAmount: Math.round(65 * price(1.5) * 100) / 100,
			inputCreditDeduction: price(15),
			transportFee: price(5),
			netPayout: Math.max(
				0,
				Math.round((65 * price(1.5) - price(15) - price(5)) * 100) / 100
			),
			currency: currencyCode,
			receivedAt: isoToday,
			settled: false,
			financeId: null,
			notes: 'Awaiting weekly cooperative settlement run'
		}
	];

	return {
		harvestLots: lots,
		productSkus: skus,
		saleOrders: orders,
		customers,
		priceQuotes,
		csaSubscriptions,
		coldChainLogs,
		outgrowers,
		outgrowerIntakes
	};
}

function loadInitialState(): SalesState {
	const currencyCode = settings.state.locale.currency || 'USD';
	if (!browser) return defaultSeed(currencyCode);
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (raw) {
			const parsed = JSON.parse(raw) as Partial<SalesState>;
			const seed = defaultSeed(currencyCode);
			return {
				harvestLots: Array.isArray(parsed.harvestLots) ? parsed.harvestLots : [],
				productSkus: Array.isArray(parsed.productSkus) ? parsed.productSkus : [],
				saleOrders: Array.isArray(parsed.saleOrders) ? parsed.saleOrders : [],
				customers: Array.isArray(parsed.customers) ? parsed.customers : [],
				priceQuotes: Array.isArray(parsed.priceQuotes) ? parsed.priceQuotes : [],
				csaSubscriptions: Array.isArray(parsed.csaSubscriptions)
					? parsed.csaSubscriptions
					: seed.csaSubscriptions,
				coldChainLogs: Array.isArray(parsed.coldChainLogs)
					? parsed.coldChainLogs
					: seed.coldChainLogs,
				outgrowers: Array.isArray(parsed.outgrowers)
					? parsed.outgrowers
					: seed.outgrowers,
				outgrowerIntakes: Array.isArray(parsed.outgrowerIntakes)
					? parsed.outgrowerIntakes
					: seed.outgrowerIntakes
			};
		}
	} catch {
		// Fall back to starter seed if localStorage is corrupted
	}
	return defaultSeed(currencyCode);
}

class SalesStore {
	state = $state<SalesState>(loadInitialState());

	private persist() {
		if (!browser) return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
		} catch {
			// Ignore storage quota errors in restricted environments
		}
	}

	// ---- Lookups ----
	get skuById(): Record<string, ProductSku> {
		return Object.fromEntries(this.state.productSkus.map((s) => [s.id, s]));
	}

	get lotById(): Record<string, HarvestLot> {
		return Object.fromEntries(this.state.harvestLots.map((l) => [l.id, l]));
	}

	get customerById(): Record<string, Customer> {
		return Object.fromEntries(this.state.customers.map((c) => [c.id, c]));
	}

	cropName(cropId: string | null): string {
		if (!cropId) return 'Farm Product';
		const found = garden.state.crops.find((c) => c.id === cropId);
		if (found) return found.name;
		if (cropId === 'crop_tomato') return 'Heirloom Tomato';
		if (cropId === 'crop_lettuce') return 'Butterhead Lettuce';
		if (cropId === 'crop_chili') return 'Bird-Eye Chili';
		return cropId;
	}

	plotName(plotId: string): string {
		const found = garden.state.plots.find((p) => p.id === plotId);
		return found ? found.name : plotId === 'plot_1' ? 'Plot 1' : plotId;
	}

	// ---- Derived KPIs ----
	get todayRevenue(): number {
		const todayPrefix = new Date().toISOString().slice(0, 10);
		return this.state.saleOrders
			.filter(
				(o) =>
					o.fulfillmentStatus !== 'cancelled' &&
					o.orderedAt.slice(0, 10) === todayPrefix
			)
			.reduce((sum, o) => sum + o.total, 0);
	}

	get totalRevenue(): number {
		return this.state.saleOrders
			.filter((o) => o.fulfillmentStatus !== 'cancelled')
			.reduce((sum, o) => sum + o.total, 0);
	}

	get openOrdersCount(): number {
		return this.state.saleOrders.filter(
			(o) => o.fulfillmentStatus === 'pending' || o.fulfillmentStatus === 'packed'
		).length;
	}

	get unpaidReceivables(): number {
		return this.state.saleOrders
			.filter(
				(o) =>
					o.fulfillmentStatus !== 'cancelled' &&
					(o.paymentStatus === 'pending' || o.paymentStatus === 'partial')
			)
			.reduce((sum, o) => sum + o.total, 0);
	}

	get publishedSkuCount(): number {
		return this.state.productSkus.filter((s) => s.published).length;
	}

	get avgShrinkagePct(): number {
		const totals = this.state.harvestLots.reduce(
			(acc, lot) => {
				acc.initial += lot.initialQty;
				acc.shrinkage += lot.shrinkageQty;
				return acc;
			},
			{ initial: 0, shrinkage: 0 }
		);
		if (totals.initial <= 0) return 0;
		return Math.round((totals.shrinkage / totals.initial) * 1000) / 10;
	}

	get pickAndPackList(): PickAndPackRow[] {
		const activeOrders = this.state.saleOrders.filter(
			(o) => o.fulfillmentStatus === 'pending' || o.fulfillmentStatus === 'packed'
		);
		const map = new Map<string, PickAndPackRow>();
		for (const order of activeOrders) {
			const customerName = order.customerId
				? (this.customerById[order.customerId]?.name ?? 'Customer')
				: 'Walk-in Customer';
			for (const item of order.items) {
				const sku = this.skuById[item.skuId];
				if (!sku) continue;
				let row = map.get(sku.id);
				if (!row) {
					row = {
						skuId: sku.id,
						skuName: sku.name,
						unit: sku.unit,
						sellByWeight: sku.sellByWeight,
						totalQty: 0,
						totalWeight: 0,
						orderCount: 0,
						lotCodes: [],
						orders: []
					};
					map.set(sku.id, row);
				}
				row.totalQty += item.qty;
				row.totalWeight += item.actualWeight ?? item.qty;
				row.orderCount += 1;
				if (item.lotId) {
					const code = this.lotById[item.lotId]?.lotCode;
					if (code && !row.lotCodes.includes(code)) row.lotCodes.push(code);
				}
				for (const lotId of sku.linkedLotIds ?? []) {
					const code = this.lotById[lotId]?.lotCode;
					if (code && !row.lotCodes.includes(code)) row.lotCodes.push(code);
				}
				row.orders.push({
					orderId: order.id,
					orderNumber: order.orderNumber,
					customerName,
					channel: order.channel,
					qty: item.qty,
					actualWeight: item.actualWeight,
					fulfillmentStatus: order.fulfillmentStatus
				});
			}
		}
		return Array.from(map.values()).sort((a, b) => b.totalWeight - a.totalWeight);
	}

	get marketComparisons(): MarketComparisonRow[] {
		const byCrop = new Map<string, PriceQuote[]>();
		for (const q of this.state.priceQuotes) {
			const list = byCrop.get(q.cropId) ?? [];
			list.push(q);
			byCrop.set(q.cropId, list);
		}

		// Realized average price per crop across non-cancelled sale orders
		const realizedTotals = new Map<string, { revenue: number; units: number }>();
		for (const order of this.state.saleOrders) {
			if (order.fulfillmentStatus === 'cancelled') continue;
			for (const item of order.items) {
				const sku = this.skuById[item.skuId];
				if (!sku?.cropId) continue;
				const qty = item.actualWeight ?? item.qty;
				if (qty <= 0) continue;
				const prev = realizedTotals.get(sku.cropId) ?? { revenue: 0, units: 0 };
				prev.revenue += item.lineTotal;
				prev.units += qty;
				realizedTotals.set(sku.cropId, prev);
			}
		}

		const rows: MarketComparisonRow[] = [];
		for (const [cropId, quotes] of byCrop.entries()) {
			const sorted = [...quotes].sort((a, b) => b.observedAt.localeCompare(a.observedAt));
			const marketAvg =
				quotes.reduce((sum, q) => sum + q.pricePerUnit, 0) / Math.max(1, quotes.length);
			const realized = realizedTotals.get(cropId);
			const realizedAvg = realized && realized.units > 0 ? realized.revenue / realized.units : null;
			const diffPct =
				realizedAvg !== null && marketAvg > 0
					? Math.round(((realizedAvg - marketAvg) / marketAvg) * 1000) / 10
					: null;
			rows.push({
				cropId,
				cropName: this.cropName(cropId),
				unit: sorted[0].unit,
				marketAvg: Math.round(marketAvg * 100) / 100,
				realizedAvg: realizedAvg !== null ? Math.round(realizedAvg * 100) / 100 : null,
				diffPct,
				quoteCount: quotes.length,
				latestMarket: sorted[0].marketName,
				currency: sorted[0].currency
			});
		}
		return rows.sort((a, b) => b.quoteCount - a.quoteCount);
	}

	// ---- Harvest Lots & Packhouse ----
	createHarvestLot(
		input: Omit<HarvestLot, 'id' | 'remainingQty' | 'packedQty' | 'shrinkageQty'>
	): HarvestLot {
		const lot: HarvestLot = {
			...input,
			id: newId('lot'),
			remainingQty: input.initialQty,
			packedQty: 0,
			shrinkageQty: 0
		};
		this.state.harvestLots = [lot, ...this.state.harvestLots];
		this.persist();
		return lot;
	}

	packHarvestLot(params: {
		lotId: string;
		skuId: string;
		packedQty: number;
		shrinkageQty: number;
	}): { ok: boolean; error?: string } {
		const { lotId, skuId, packedQty, shrinkageQty } = params;
		if (packedQty < 0 || shrinkageQty < 0 || packedQty + shrinkageQty <= 0) {
			return { ok: false, error: 'Enter a positive packed or shrinkage quantity.' };
		}
		const lotIdx = this.state.harvestLots.findIndex((l) => l.id === lotId);
		const skuIdx = this.state.productSkus.findIndex((s) => s.id === skuId);
		if (lotIdx === -1) return { ok: false, error: 'Harvest lot not found.' };
		if (skuIdx === -1) return { ok: false, error: 'Target product SKU not found.' };

		const lot = this.state.harvestLots[lotIdx];
		const totalConsumed = packedQty + shrinkageQty;
		if (totalConsumed > lot.remainingQty + 1e-6) {
			return {
				ok: false,
				error: `Exceeds remaining lot quantity (${lot.remainingQty} ${lot.unit}).`
			};
		}

		this.state.harvestLots[lotIdx] = {
			...lot,
			remainingQty: Math.max(0, Math.round((lot.remainingQty - totalConsumed) * 1000) / 1000),
			packedQty: Math.round((lot.packedQty + packedQty) * 1000) / 1000,
			shrinkageQty: Math.round((lot.shrinkageQty + shrinkageQty) * 1000) / 1000
		};

		const sku = this.state.productSkus[skuIdx];
		const linkedLotIds = sku.linkedLotIds ? [...sku.linkedLotIds] : [];
		if (!linkedLotIds.includes(lot.id)) linkedLotIds.push(lot.id);

		this.state.productSkus[skuIdx] = {
			...sku,
			availableStock: Math.round((sku.availableStock + packedQty) * 1000) / 1000,
			linkedLotIds
		};

		this.persist();
		return { ok: true };
	}

	deleteHarvestLot(id: string) {
		this.state.harvestLots = this.state.harvestLots.filter((l) => l.id !== id);
		this.persist();
	}

	// ---- Product SKUs ----
	upsertSku(input: Omit<ProductSku, 'id'> & { id?: string }): ProductSku {
		const id = input.id || newId('sku');
		const sku: ProductSku = {
			...input,
			id,
			linkedLotIds: input.linkedLotIds ?? []
		};
		const idx = this.state.productSkus.findIndex((s) => s.id === id);
		if (idx !== -1) {
			this.state.productSkus[idx] = sku;
		} else {
			this.state.productSkus = [sku, ...this.state.productSkus];
		}
		this.persist();
		return sku;
	}

	toggleSkuPublished(id: string) {
		const idx = this.state.productSkus.findIndex((s) => s.id === id);
		if (idx === -1) return;
		this.state.productSkus[idx] = {
			...this.state.productSkus[idx],
			published: !this.state.productSkus[idx].published
		};
		this.persist();
	}

	deleteSku(id: string) {
		this.state.productSkus = this.state.productSkus.filter((s) => s.id !== id);
		this.persist();
	}

	// ---- Orders & Atomic POS Checkout ----
	private nextOrderNumber(): string {
		const year = new Date().getFullYear();
		const seq = this.state.saleOrders.length + 1;
		return `ORD-${year}-${String(seq).padStart(4, '0')}`;
	}

	createSaleOrder(params: {
		channel: SalesChannel;
		customerId: string | null;
		items: SaleOrderItem[];
		discount?: number;
		tax?: number;
		currency: string;
		paymentMethod: PaymentMethod;
		paymentStatus: PaymentStatus;
		fulfillmentStatus: FulfillmentStatus;
		deliveryDate?: string | null;
		notes?: string | null;
		generateFinance?: boolean;
	}): { ok: true; order: SaleOrder } | { ok: false; error: string } {
		if (!params.items.length) {
			return { ok: false, error: 'Cart is empty.' };
		}

		// 1. Validate stock availability across all items
		for (const item of params.items) {
			const sku = this.skuById[item.skuId];
			if (!sku) return { ok: false, error: `Product SKU not found (${item.skuId}).` };
			const deductQty = sku.sellByWeight ? (item.actualWeight ?? item.qty) : item.qty;
			if (deductQty <= 0) {
				return { ok: false, error: `Invalid quantity for ${sku.name}.` };
			}
			if (deductQty > sku.availableStock + 1e-6) {
				return {
					ok: false,
					error: `Insufficient stock for ${sku.name} (available: ${sku.availableStock} ${sku.unit}).`
				};
			}
		}

		// 2. Deduct SKU stock (and linked harvest lot if applicable)
		for (const item of params.items) {
			const skuIdx = this.state.productSkus.findIndex((s) => s.id === item.skuId);
			if (skuIdx !== -1) {
				const sku = this.state.productSkus[skuIdx];
				const deductQty = sku.sellByWeight ? (item.actualWeight ?? item.qty) : item.qty;
				this.state.productSkus[skuIdx] = {
					...sku,
					availableStock: Math.max(0, Math.round((sku.availableStock - deductQty) * 1000) / 1000)
				};
			}
		}

		// 3. Totals
		const subtotal =
			Math.round(params.items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
		const discount = Math.max(0, params.discount ?? 0);
		const tax = Math.max(0, params.tax ?? 0);
		const total = Math.max(0, Math.round((subtotal - discount + tax) * 100) / 100);
		const orderedAt = new Date().toISOString();
		const orderNumber = this.nextOrderNumber();

		// 4. Generate linked FinanceRecord (Income) when paid
		let financeId: string | null = null;
		if ((params.generateFinance ?? true) && params.paymentStatus === 'paid' && total > 0) {
			const customerName = params.customerId
				? (this.customerById[params.customerId]?.name ?? 'Customer')
				: 'Walk-in';
			const firstCropId =
				this.skuById[params.items[0].skuId]?.cropId ?? undefined;
			const fin = garden.addFinance({
				type: 'income',
				category: 'sale',
				amount: total,
				currency: params.currency,
				date: orderedAt,
				description: `${orderNumber} · ${params.channel.toUpperCase()} (${customerName})`,
				cropId: firstCropId
			});
			financeId = fin.id;
		}

		const order: SaleOrder = {
			id: newId('ord'),
			orderNumber,
			channel: params.channel,
			customerId: params.customerId,
			items: params.items,
			subtotal,
			discount,
			tax,
			total,
			currency: params.currency,
			paymentMethod: params.paymentMethod,
			paymentStatus: params.paymentStatus,
			fulfillmentStatus: params.fulfillmentStatus,
			orderedAt,
			deliveryDate: params.deliveryDate ?? orderedAt.slice(0, 10),
			financeId,
			notes: params.notes ?? null
		};

		this.state.saleOrders = [order, ...this.state.saleOrders];
		this.persist();
		return { ok: true, order };
	}

	updateOrderStatus(
		orderId: string,
		patch: { fulfillmentStatus?: FulfillmentStatus; paymentStatus?: PaymentStatus }
	) {
		const idx = this.state.saleOrders.findIndex((o) => o.id === orderId);
		if (idx === -1) return;
		const current = this.state.saleOrders[idx];
		let financeId = current.financeId;

		if (patch.paymentStatus === 'paid' && !financeId && current.total > 0) {
			const customerName = current.customerId
				? (this.customerById[current.customerId]?.name ?? 'Customer')
				: 'Walk-in';
			const firstCropId = current.items[0]
				? (this.skuById[current.items[0].skuId]?.cropId ?? undefined)
				: undefined;
			const fin = garden.addFinance({
				type: 'income',
				category: 'sale',
				amount: current.total,
				currency: current.currency,
				date: new Date().toISOString(),
				description: `${current.orderNumber} · ${current.channel.toUpperCase()} (${customerName})`,
				cropId: firstCropId
			});
			financeId = fin.id;
		}

		this.state.saleOrders[idx] = {
			...current,
			...patch,
			financeId
		};
		this.persist();
	}

	// ---- Customers (Buyer CRM) ----
	upsertCustomer(input: Omit<Customer, 'id'> & { id?: string }): Customer {
		const id = input.id || newId('cust');
		const customer: Customer = { ...input, id };
		const idx = this.state.customers.findIndex((c) => c.id === id);
		if (idx !== -1) {
			this.state.customers[idx] = customer;
		} else {
			this.state.customers = [customer, ...this.state.customers];
		}
		this.persist();
		return customer;
	}

	deleteCustomer(id: string) {
		this.state.customers = this.state.customers.filter((c) => c.id !== id);
		this.persist();
	}

	customerSpend(customerId: string): number {
		return this.state.saleOrders
			.filter((o) => o.customerId === customerId && o.fulfillmentStatus !== 'cancelled')
			.reduce((sum, o) => sum + o.total, 0);
	}

	// ---- Market Price Quotes ----
	addPriceQuote(input: Omit<PriceQuote, 'id'>): PriceQuote {
		const quote: PriceQuote = { ...input, id: newId('pq') };
		this.state.priceQuotes = [quote, ...this.state.priceQuotes];
		this.persist();
		return quote;
	}

	deletePriceQuote(id: string) {
		this.state.priceQuotes = this.state.priceQuotes.filter((q) => q.id !== id);
		this.persist();
	}

	// ---- CSA Subscriptions ----
	get activeCsaCount(): number {
		return this.state.csaSubscriptions.filter((s) => s.status === 'active').length;
	}

	get upcomingCsaDueCount(): number {
		return this.state.csaSubscriptions.filter((s) => {
			if (s.status !== 'active') return false;
			const nextDay = s.nextDeliveryAt.slice(0, 10);
			return !(s.skipDates ?? []).includes(nextDay);
		}).length;
	}

	get csaMonthlyRecurringRevenue(): number {
		const mult: Record<CsaFrequency, number> = {
			weekly: 4,
			biweekly: 2,
			monthly: 1
		};
		return (
			Math.round(
				this.state.csaSubscriptions
					.filter((s) => s.status === 'active')
					.reduce((sum, s) => sum + s.pricePerBox * mult[s.frequency], 0) * 100
			) / 100
		);
	}

	upsertCsaSubscription(
		input: Omit<CsaSubscription, 'id'> & { id?: string }
	): CsaSubscription {
		const id = input.id || newId('csa');
		const sub: CsaSubscription = {
			...input,
			id,
			skipDates: input.skipDates ?? []
		};
		const idx = this.state.csaSubscriptions.findIndex((s) => s.id === id);
		if (idx !== -1) {
			this.state.csaSubscriptions[idx] = sub;
		} else {
			this.state.csaSubscriptions = [sub, ...this.state.csaSubscriptions];
		}
		this.persist();
		return sub;
	}

	setCsaStatus(id: string, status: CsaStatus) {
		const idx = this.state.csaSubscriptions.findIndex((s) => s.id === id);
		if (idx === -1) return;
		this.state.csaSubscriptions[idx] = {
			...this.state.csaSubscriptions[idx],
			status
		};
		this.persist();
	}

	toggleSkipDate(id: string, isoDate: string) {
		const clean = isoDate.trim().slice(0, 10);
		if (!clean) return;
		const idx = this.state.csaSubscriptions.findIndex((s) => s.id === id);
		if (idx === -1) return;
		const current = this.state.csaSubscriptions[idx];
		const existing = current.skipDates ?? [];
		const nextDates = existing.includes(clean)
			? existing.filter((d) => d !== clean)
			: [...existing, clean].sort();
		this.state.csaSubscriptions[idx] = {
			...current,
			skipDates: nextDates
		};
		this.persist();
	}

	deleteCsaSubscription(id: string) {
		this.state.csaSubscriptions = this.state.csaSubscriptions.filter((s) => s.id !== id);
		this.persist();
	}

	// ---- Cold Chain Monitoring ----
	get coldChainBreakLogs(): ColdChainLog[] {
		return this.state.coldChainLogs.filter((l) => l.alertTriggered);
	}

	logColdChain(
		input: Omit<ColdChainLog, 'id' | 'alertTriggered' | 'recordedAt'> & { recordedAt?: string }
	): ColdChainLog {
		const alertTriggered = input.tempC > input.maxTempC;
		const log: ColdChainLog = {
			...input,
			id: newId('cc'),
			recordedAt: input.recordedAt ?? new Date().toISOString(),
			alertTriggered
		};
		this.state.coldChainLogs = [log, ...this.state.coldChainLogs];
		this.persist();
		return log;
	}

	deleteColdChainLog(id: string) {
		this.state.coldChainLogs = this.state.coldChainLogs.filter((l) => l.id !== id);
		this.persist();
	}

	// ---- 24-Hour FSMA 204 / GLOBALG.A.P. / ASEAN GAP Traceability ----
	buildLotTraceReport(lotId: string): LotTraceReport | null {
		const lot = this.lotById[lotId];
		if (!lot) return null;

		const rawHarvest = garden.state.harvests.find((h) => h.id === lot.harvestId);
		const harvest: Harvest | null = rawHarvest
			? {
					id: rawHarvest.id,
					plantingId: rawHarvest.plantingId,
					cropId: rawHarvest.cropId,
					plotId: rawHarvest.plotId,
					quantity: rawHarvest.quantity,
					unit: rawHarvest.unit as Unit,
					quality: rawHarvest.quality as HarvestQuality,
					harvestedAt: rawHarvest.harvestedAt,
					notes: rawHarvest.notes ?? null
				}
			: null;

		const treatments = agronomy.state.treatments.filter(
			(tr) => tr.plotId === lot.plotId || (harvest && tr.plantingId === harvest.plantingId)
		);

		const coldChainLogs = this.state.coldChainLogs.filter(
			(cc) =>
				cc.lotId === lot.id ||
				(lot.storageLocation &&
					cc.storageLocation.toLowerCase() === lot.storageLocation.toLowerCase())
		);
		const coldChainBreaks = coldChainLogs.filter((cc) => cc.alertTriggered).length;

		const linkedSkuIds = this.state.productSkus
			.filter((sku) => (sku.linkedLotIds ?? []).includes(lot.id))
			.map((sku) => sku.id);

		const saleOrderIds: string[] = [];
		const customerNames: string[] = [];
		let totalSoldQty = 0;

		for (const order of this.state.saleOrders) {
			if (order.fulfillmentStatus === 'cancelled') continue;
			let matched = false;
			for (const item of order.items) {
				if (item.lotId === lot.id || linkedSkuIds.includes(item.skuId)) {
					matched = true;
					totalSoldQty += item.actualWeight ?? item.qty;
				}
			}
			if (matched) {
				saleOrderIds.push(order.id);
				const buyer = order.customerId
					? (this.customerById[order.customerId]?.name ?? 'Customer')
					: 'Walk-in Customer';
				if (!customerNames.includes(buyer)) customerNames.push(buyer);
			}
		}

		return {
			lot,
			plotName: this.plotName(lot.plotId),
			cropName: this.cropName(lot.cropId),
			harvest,
			treatments,
			phiVerified: lot.phiVerified,
			coldChainLogs,
			coldChainBreaks,
			linkedSkuIds,
			saleOrderIds,
			customerNames,
			totalSoldQty: Math.round(totalSoldQty * 1000) / 1000
		};
	}

	// ---- Cooperative & Outgrower Hub ----
	get outgrowerById(): Record<string, OutgrowerMember> {
		return Object.fromEntries(this.state.outgrowers.map((m) => [m.id, m]));
	}

	get activeOutgrowerCount(): number {
		return this.state.outgrowers.filter((m) => m.active).length;
	}

	get totalOutgrowerIntakeQty(): number {
		return (
			Math.round(this.state.outgrowerIntakes.reduce((sum, i) => sum + i.quantity, 0) * 100) / 100
		);
	}

	get pendingOutgrowerPayouts(): number {
		return (
			Math.round(
				this.state.outgrowerIntakes
					.filter((i) => !i.settled)
					.reduce((sum, i) => sum + i.netPayout, 0) * 100
			) / 100
		);
	}

	get settledOutgrowerPayouts(): number {
		return (
			Math.round(
				this.state.outgrowerIntakes
					.filter((i) => i.settled)
					.reduce((sum, i) => sum + i.netPayout, 0) * 100
			) / 100
		);
	}

	upsertOutgrower(input: Omit<OutgrowerMember, 'id'> & { id?: string }): OutgrowerMember {
		const id = input.id || newId('og');
		const member: OutgrowerMember = {
			...input,
			id,
			primaryCrops: input.primaryCrops ?? [],
			creditBalance: Math.max(0, Number(input.creditBalance) || 0)
		};
		const idx = this.state.outgrowers.findIndex((m) => m.id === id);
		if (idx !== -1) {
			this.state.outgrowers[idx] = member;
		} else {
			this.state.outgrowers = [member, ...this.state.outgrowers];
		}
		this.persist();
		return member;
	}

	toggleOutgrowerActive(id: string) {
		const idx = this.state.outgrowers.findIndex((m) => m.id === id);
		if (idx === -1) return;
		this.state.outgrowers[idx] = {
			...this.state.outgrowers[idx],
			active: !this.state.outgrowers[idx].active
		};
		this.persist();
	}

	deleteOutgrower(id: string) {
		this.state.outgrowers = this.state.outgrowers.filter((m) => m.id !== id);
		this.persist();
	}

	recordOutgrowerIntake(params: {
		memberId: string;
		cropId: string | null;
		cropName: string;
		quantity: number;
		unit: Unit;
		quality: HarvestQuality;
		unitPrice: number;
		inputCreditDeduction: number;
		transportFee: number;
		currency: string;
		settled: boolean;
		generateFinance?: boolean;
		notes?: string | null;
	}): { ok: true; intake: OutgrowerIntake } | { ok: false; error: string } {
		const memberIdx = this.state.outgrowers.findIndex((m) => m.id === params.memberId);
		if (memberIdx === -1) return { ok: false, error: 'Outgrower member not found.' };
		if (params.quantity <= 0 || params.unitPrice < 0) {
			return { ok: false, error: 'Quantity must be positive and unit price non-negative.' };
		}

		const grossAmount = Math.round(params.quantity * params.unitPrice * 100) / 100;
		const creditDeduct = Math.max(0, params.inputCreditDeduction || 0);
		const transportFee = Math.max(0, params.transportFee || 0);
		const netPayout = Math.max(
			0,
			Math.round((grossAmount - creditDeduct - transportFee) * 100) / 100
		);
		const receivedAt = new Date().toISOString();

		// Deduct input credit advance from member balance (floored at 0)
		const member = this.state.outgrowers[memberIdx];
		if (creditDeduct > 0) {
			this.state.outgrowers[memberIdx] = {
				...member,
				creditBalance: Math.max(0, Math.round((member.creditBalance - creditDeduct) * 100) / 100)
			};
		}

		let financeId: string | null = null;
		if ((params.generateFinance ?? true) && params.settled && netPayout > 0) {
			const fin = garden.addFinance({
				type: 'expense',
				category: 'outgrower_payout',
				amount: netPayout,
				currency: params.currency,
				date: receivedAt,
				description: `Outgrower payout · ${member.name} (${params.quantity} ${params.unit} ${params.cropName})`,
				cropId: params.cropId ?? undefined
			});
			financeId = fin.id;
		}

		const intake: OutgrowerIntake = {
			id: newId('ogi'),
			memberId: params.memberId,
			cropId: params.cropId,
			cropName: params.cropName.trim(),
			quantity: params.quantity,
			unit: params.unit,
			quality: params.quality,
			unitPrice: params.unitPrice,
			grossAmount,
			inputCreditDeduction: creditDeduct,
			transportFee,
			netPayout,
			currency: params.currency,
			receivedAt,
			settled: params.settled,
			financeId,
			notes: params.notes?.trim() || null
		};

		this.state.outgrowerIntakes = [intake, ...this.state.outgrowerIntakes];
		this.persist();
		return { ok: true, intake };
	}

	markOutgrowerIntakeSettled(id: string) {
		const idx = this.state.outgrowerIntakes.findIndex((i) => i.id === id);
		if (idx === -1) return;
		const current = this.state.outgrowerIntakes[idx];
		if (current.settled) return;

		let financeId = current.financeId;
		if (!financeId && current.netPayout > 0) {
			const memberName = this.outgrowerById[current.memberId]?.name ?? 'Outgrower';
			const fin = garden.addFinance({
				type: 'expense',
				category: 'outgrower_payout',
				amount: current.netPayout,
				currency: current.currency,
				date: new Date().toISOString(),
				description: `Outgrower payout · ${memberName} (${current.quantity} ${current.unit} ${current.cropName})`,
				cropId: current.cropId ?? undefined
			});
			financeId = fin.id;
		}

		this.state.outgrowerIntakes[idx] = {
			...current,
			settled: true,
			financeId
		};
		this.persist();
	}

	deleteOutgrowerIntake(id: string) {
		this.state.outgrowerIntakes = this.state.outgrowerIntakes.filter((i) => i.id !== id);
		this.persist();
	}
}

export const sales = new SalesStore();
