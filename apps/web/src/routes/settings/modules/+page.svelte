<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import {
		settings,
		type FeatureKey,
		type ScaleTierPreset
	} from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	interface ModuleItem {
		key: FeatureKey;
		labelKey?: string;
		label?: string;
		icon: string;
		desc: string;
		tier: 'Garden' | 'Smallholder' | 'Commercial' | 'Enterprise';
	}

	const groups: { title: string; subtitle: string; badge: string; items: ModuleItem[] }[] = [
		{
			title: 'Garden Core (Default ON)',
			subtitle: 'Essential modules for personal & home gardens',
			badge: '8 modules',
			items: [
				{
					key: 'simulator',
					labelKey: 'nav.simulator',
					icon: 'flask-conical',
					desc: 'Education time-lapse lab & live digital twin forecasting',
					tier: 'Garden'
				},
				{
					key: 'land',
					labelKey: 'nav.land',
					icon: 'map-pinned',
					desc: 'Garden beds, containers, greenhouses, and plots',
					tier: 'Garden'
				},
				{
					key: 'crops',
					labelKey: 'nav.crops',
					icon: 'wheat',
					desc: 'Crop varieties, days to maturity, and plant families',
					tier: 'Garden'
				},
				{
					key: 'plantings',
					labelKey: 'nav.plantings',
					icon: 'sprout',
					desc: 'Active plantings with live growth preview & care logs',
					tier: 'Garden'
				},
				{
					key: 'harvest',
					labelKey: 'nav.harvest',
					icon: 'shopping-basket',
					desc: 'Harvest yield recording and quality grades',
					tier: 'Garden'
				},
				{
					key: 'irrigation',
					labelKey: 'nav.irrigation',
					icon: 'droplets',
					desc: 'Watering schedules and weather tracking',
					tier: 'Garden'
				},
				{
					key: 'pests',
					labelKey: 'nav.pests',
					icon: 'bug',
					desc: 'Pest sightings and organic/chemical treatments',
					tier: 'Garden'
				},
				{
					key: 'knowledge',
					labelKey: 'nav.knowledge',
					icon: 'book-open',
					desc: 'Community guides and agronomy notes',
					tier: 'Garden'
				}
			]
		},
		{
			title: 'Farm & Smallholder Operations',
			subtitle: 'Enable as your farm grows into smallholder or market-garden scale',
			badge: '8 modules',
			items: [
				{
					key: 'orchards',
					labelKey: 'nav.orchards',
					icon: 'trees',
					desc: 'Perennial orchards with QR-coded individual trees',
					tier: 'Smallholder'
				},
				{
					key: 'tasks',
					labelKey: 'nav.tasks',
					icon: 'list-checks',
					desc: 'Kanban task board & worker assignments',
					tier: 'Smallholder'
				},
				{
					key: 'inventory',
					labelKey: 'nav.inventory',
					icon: 'boxes',
					desc: 'Seed, fertilizer & pesticide stock with reorder alerts',
					tier: 'Smallholder'
				},
				{
					key: 'livestock',
					labelKey: 'nav.livestock',
					icon: 'egg',
					desc: 'Flocks, herds, health/withdrawal logs, feed FCR & movements',
					tier: 'Smallholder'
				},
				{
					key: 'assets',
					labelKey: 'nav.assets',
					icon: 'tractor',
					desc: 'Tractors, pumps, vehicles & maintenance logs',
					tier: 'Commercial'
				},
				{
					key: 'finance',
					labelKey: 'nav.finance',
					icon: 'banknote',
					desc: 'Farm expenses, income, and per-crop P&L',
					tier: 'Smallholder'
				},
				{
					key: 'reports',
					labelKey: 'reports.title',
					icon: 'chart-bar',
					desc: 'Seasonal yield and financial analytics reports',
					tier: 'Commercial'
				},
				{
					key: 'marketplace',
					labelKey: 'nav.marketplace',
					icon: 'store',
					desc: 'Publish produce listings & orders over Nostr',
					tier: 'Smallholder'
				}
			]
		},
		{
			title: 'Commercial & Enterprise Modules',
			subtitle: 'POS sales, traceability, CSA boxes, crew labor, IoT CEA, GAP compliance & co-ops',
			badge: '7 modules',
			items: [
				{
					key: 'salesPos',
					label: 'Sales, Buyers & Farm-Gate POS',
					icon: 'receipt',
					desc: 'Buyer CRM, direct farm-gate POS checkout, invoices & delivery notes',
					tier: 'Smallholder'
				},
				{
					key: 'packhouseTraceability',
					label: 'Packhouse & Lot Traceability',
					icon: 'qr-code',
					desc: 'Lot codes, packhouse grading, cold-chain logs & QR trace links',
					tier: 'Commercial'
				},
				{
					key: 'csaSubscriptions',
					label: 'CSA Box Subscriptions',
					icon: 'package',
					desc: 'Recurring weekly/biweekly produce shares & member pickups',
					tier: 'Commercial'
				},
				{
					key: 'crewLabor',
					label: 'Crew, Timesheets & Piece-Rate',
					icon: 'users',
					desc: 'Worker rosters, harvest piece-rate payouts & labor cost attribution',
					tier: 'Commercial'
				},
				{
					key: 'iotCea',
					label: 'IoT Sensors & Greenhouse CEA',
					icon: 'cpu',
					desc: 'Soil moisture, EC/pH, VPD telemetry & automated threshold alerts',
					tier: 'Commercial'
				},
				{
					key: 'complianceGap',
					label: 'GAP, Organic & PHI Compliance',
					icon: 'shield-check',
					desc: 'Pre-Harvest Interval (PHI) locks, GlobalGAP checklists & audit exports',
					tier: 'Commercial'
				},
				{
					key: 'coopOutgrower',
					label: 'Co-op & Outgrower Hub',
					icon: 'handshake',
					desc: 'Member farmer registry, collection-center intake grading & net settlements',
					tier: 'Enterprise'
				}
			]
		}
	];

	const presets: {
		id: ScaleTierPreset;
		emoji: string;
		name: string;
		summary: string;
		countLabel: string;
	}[] = [
		{
			id: 'garden',
			emoji: '🌱',
			name: 'Garden',
			summary: 'Garden core ON · Commercial OFF',
			countLabel: '8 / 23'
		},
		{
			id: 'smallholder',
			emoji: '🚜',
			name: 'Smallholder',
			summary: '+ Orchards, Tasks, Livestock, Finance, POS',
			countLabel: '15 / 23'
		},
		{
			id: 'commercial',
			emoji: '🏭',
			name: 'Commercial',
			summary: '+ Traceability, CSA, Crew, IoT, GAP',
			countLabel: '22 / 23'
		},
		{
			id: 'enterprise',
			emoji: '🌐',
			name: 'Enterprise',
			summary: 'All 23 modules incl. Co-op & Outgrower Hub',
			countLabel: '23 / 23'
		}
	];

	const enabledCount = $derived(
		groups.reduce(
			(sum, g) => sum + g.items.filter((i) => settings.isFeatureEnabled(i.key)).length,
			0
		)
	);
	const totalCount = $derived(groups.reduce((sum, g) => sum + g.items.length, 0));

	function applyPreset(preset: ScaleTierPreset, label: string) {
		settings.applyFeaturePreset(preset);
		ui.toast({ title: `Applied ${label} scale preset` });
	}
</script>

<div class="space-y-5">
	<!-- Quick Scale Tier Presets -->
	<GlassCard class="space-y-3.5 p-5">
		<div class="flex flex-wrap items-start justify-between gap-2">
			<div>
				<h2 class="text-base font-semibold text-[var(--fg)]">{t('settings.modules')}</h2>
				<p class="text-muted mt-0.5 text-xs">
					Pick a 1-click Scale Tier preset or toggle individual modules below. Garden core is ON by
					default.
				</p>
			</div>
			<span
				class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--fg)]"
			>
				{enabledCount} / {totalCount} enabled
			</span>
		</div>

		<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
			{#each presets as p (p.id)}
				<button
					type="button"
					onclick={() => applyPreset(p.id, p.name)}
					class="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--accent-dim)]/30"
				>
					<div>
						<div class="flex items-center justify-between gap-2">
							<span class="text-sm font-semibold text-[var(--fg)]">{p.emoji} {p.name}</span>
							<span class="text-muted text-[10px] font-medium">{p.countLabel}</span>
						</div>
						<div class="text-muted mt-1 text-[11px] leading-snug">{p.summary}</div>
					</div>
				</button>
			{/each}
		</div>
	</GlassCard>

	<!-- Individual On/Off Module Switches -->
	{#each groups as group (group.title)}
		<GlassCard class="p-5">
			<div class="mb-4 flex items-start justify-between gap-2">
				<div>
					<h3 class="text-sm font-semibold text-[var(--fg)]">{group.title}</h3>
					<p class="text-muted text-xs">{group.subtitle}</p>
				</div>
				<span class="text-muted shrink-0 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px]">
					{group.badge}
				</span>
			</div>

			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
				{#each group.items as item (item.key)}
					{@const enabled = settings.isFeatureEnabled(item.key)}
					<button
						type="button"
						role="switch"
						aria-checked={enabled}
						onclick={() => settings.setFeature(item.key, !enabled)}
						class="flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition {enabled
							? 'border-[var(--accent)]/40 bg-[var(--accent-dim)]/50'
							: 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-bright)]'}"
					>
						<div class="flex min-w-0 items-center gap-3">
							<div
								class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl {enabled
									? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
									: 'bg-[var(--surface-2)] text-[var(--muted)]'}"
							>
								<Icon name={item.icon} size={16} />
							</div>
							<div class="min-w-0">
								<div class="flex items-center gap-1.5">
									<span class="truncate text-sm font-semibold text-[var(--fg)]">
										{item.labelKey ? t(item.labelKey) : item.label}
									</span>
								</div>
								<div class="text-muted truncate text-[11px]">{item.desc}</div>
							</div>
						</div>

						<!-- Pill toggle switch -->
						<span
							class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition {enabled
								? 'bg-[var(--accent)]'
								: 'bg-[var(--surface-3)]'}"
						>
							<span
								class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition {enabled
									? 'translate-x-6'
									: 'translate-x-1'}"
							></span>
						</span>
					</button>
				{/each}
			</div>
		</GlassCard>
	{/each}
</div>
