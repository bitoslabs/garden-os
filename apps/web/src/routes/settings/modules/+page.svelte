<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { settings, type FeatureKey } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	interface ModuleItem {
		key: FeatureKey;
		labelKey: string;
		icon: string;
		desc: string;
		defaultOn: boolean;
	}

	const groups: { title: string; subtitle: string; items: ModuleItem[] }[] = [
		{
			title: 'Garden Core (Default ON)',
			subtitle: 'Essential modules for personal & home gardens',
			items: [
				{
					key: 'simulator',
					labelKey: 'nav.simulator',
					icon: 'flask-conical',
					desc: 'Education time-lapse lab & live digital twin forecasting',
					defaultOn: true
				},
				{
					key: 'land',
					labelKey: 'nav.land',
					icon: 'map-pinned',
					desc: 'Garden beds, containers, greenhouses, and plots',
					defaultOn: true
				},
				{
					key: 'crops',
					labelKey: 'nav.crops',
					icon: 'wheat',
					desc: 'Crop varieties, days to maturity, and plant families',
					defaultOn: true
				},
				{
					key: 'plantings',
					labelKey: 'nav.plantings',
					icon: 'sprout',
					desc: 'Active plantings with live growth preview & care logs',
					defaultOn: true
				},
				{
					key: 'harvest',
					labelKey: 'nav.harvest',
					icon: 'shopping-basket',
					desc: 'Harvest yield recording and quality grades',
					defaultOn: true
				},
				{
					key: 'irrigation',
					labelKey: 'nav.irrigation',
					icon: 'droplets',
					desc: 'Watering schedules and weather tracking',
					defaultOn: true
				},
				{
					key: 'pests',
					labelKey: 'nav.pests',
					icon: 'bug',
					desc: 'Pest sightings and organic/chemical treatments',
					defaultOn: true
				},
				{
					key: 'knowledge',
					labelKey: 'nav.knowledge',
					icon: 'book-open',
					desc: 'Community guides and agronomy notes',
					defaultOn: true
				}
			]
		},
		{
			title: 'Farm & Commercial Operations (Default OFF)',
			subtitle: 'Enable as your farm grows into smallholder or commercial scale',
			items: [
				{
					key: 'orchards',
					labelKey: 'nav.orchards',
					icon: 'trees',
					desc: 'Perennial orchards with QR-coded individual trees',
					defaultOn: false
				},
				{
					key: 'tasks',
					labelKey: 'nav.tasks',
					icon: 'list-checks',
					desc: 'Kanban task board & worker assignments',
					defaultOn: false
				},
				{
					key: 'inventory',
					labelKey: 'nav.inventory',
					icon: 'boxes',
					desc: 'Seed, fertilizer & pesticide stock with reorder alerts',
					defaultOn: false
				},
				{
					key: 'livestock',
					labelKey: 'nav.livestock',
					icon: 'egg',
					desc: 'Flocks, herds, health logs, production & movements',
					defaultOn: false
				},
				{
					key: 'assets',
					labelKey: 'nav.assets',
					icon: 'tractor',
					desc: 'Tractors, pumps, vehicles & maintenance logs',
					defaultOn: false
				},
				{
					key: 'finance',
					labelKey: 'nav.finance',
					icon: 'banknote',
					desc: 'Farm expenses, income, and per-crop P&L',
					defaultOn: false
				},
				{
					key: 'reports',
					labelKey: 'reports.title',
					icon: 'chart-bar',
					desc: 'Seasonal yield and financial analytics reports',
					defaultOn: false
				},
				{
					key: 'marketplace',
					labelKey: 'nav.marketplace',
					icon: 'store',
					desc: 'Publish produce listings & orders over Nostr',
					defaultOn: false
				}
			]
		}
	];

	function applyPreset(preset: 'garden' | 'smallholder' | 'commercial', label: string) {
		settings.applyFeaturePreset(preset);
		ui.toast({ title: `Applied ${label} preset` });
	}
</script>

<div class="space-y-5">
	<!-- Quick Scale Presets -->
	<GlassCard class="space-y-3 p-5">
		<div>
			<h2 class="text-base font-semibold text-[var(--fg)]">{t('settings.modules')}</h2>
			<p class="text-muted mt-0.5 text-xs">
				Choose which modules appear in your sidebar and top navigation. Garden core is ON by default.
			</p>
		</div>

		<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
			<button
				type="button"
				onclick={() => applyPreset('garden', 'Personal Garden')}
				class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-left transition hover:border-[var(--accent)]"
			>
				<div class="text-sm font-semibold text-[var(--fg)]">🌱 Personal Garden</div>
				<div class="text-muted mt-0.5 text-[11px]">Garden core ON · Commercial modules OFF</div>
			</button>

			<button
				type="button"
				onclick={() => applyPreset('smallholder', 'Smallholder Farm')}
				class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-left transition hover:border-[var(--accent)]"
			>
				<div class="text-sm font-semibold text-[var(--fg)]">🚜 Smallholder Farm</div>
				<div class="text-muted mt-0.5 text-[11px]">+ Orchards, Tasks, Inventory, Livestock, Finance</div>
			</button>

			<button
				type="button"
				onclick={() => applyPreset('commercial', 'Commercial / All On')}
				class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-left transition hover:border-[var(--accent)]"
			>
				<div class="text-sm font-semibold text-[var(--fg)]">🏭 Commercial / Enterprise</div>
				<div class="text-muted mt-0.5 text-[11px]">Enable all 16 modules across the workspace</div>
			</button>
		</div>
	</GlassCard>

	<!-- Individual On/Off Module Switches -->
	{#each groups as group (group.title)}
		<GlassCard class="p-5">
			<div class="mb-4">
				<h3 class="text-sm font-semibold text-[var(--fg)]">{group.title}</h3>
				<p class="text-muted text-xs">{group.subtitle}</p>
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
								<div class="truncate text-sm font-semibold text-[var(--fg)]">
									{t(item.labelKey)}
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
