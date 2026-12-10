<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import StatCard from '$lib/components/ui/StatCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PosTab from '$lib/components/sales/PosTab.svelte';
	import PackhouseTab from '$lib/components/sales/PackhouseTab.svelte';
	import OrdersTab from '$lib/components/sales/OrdersTab.svelte';
	import CrmQuotesTab from '$lib/components/sales/CrmQuotesTab.svelte';
	import CsaTab from '$lib/components/sales/CsaTab.svelte';
	import CoopTab from '$lib/components/sales/CoopTab.svelte';
	import { sales } from '$lib/stores/sales.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	type TabId = 'pos' | 'packhouse' | 'orders' | 'crm' | 'csa' | 'coop';

	const VALID_TABS: TabId[] = ['pos', 'packhouse', 'orders', 'crm', 'csa', 'coop'];

	let activeTab = $state<TabId>('pos');

	// Sync active tab from URL ?tab=...
	$effect(() => {
		const q = page.url.searchParams.get('tab') as TabId | null;
		if (q && VALID_TABS.includes(q)) {
			activeTab = q;
		}
	});

	function selectTab(id: TabId) {
		activeTab = id;
		const url = new URL(page.url);
		url.searchParams.set('tab', id);
		goto(url.pathname + url.search, { replaceState: true, noScroll: true, keepFocus: true });
	}

	const ALL_TABS: {
		id: TabId;
		label: string;
		icon: string;
		enabled?: () => boolean;
		badge?: () => number;
	}[] = [
		{ id: 'pos', label: 'POS', icon: 'store' },
		{
			id: 'orders',
			label: 'Orders',
			icon: 'clipboard-list',
			badge: () => sales.openOrdersCount
		},
		{
			id: 'packhouse',
			label: 'Packhouse & QR',
			icon: 'package-check',
			enabled: () => settings.value.features.packhouseTraceability || sales.state.productSkus.length > 0,
			badge: () => sales.state.productSkus.length
		},
		{
			id: 'crm',
			label: 'Buyers & Quotes',
			icon: 'users',
			badge: () => sales.state.customers.length
		},
		{
			id: 'csa',
			label: 'CSA Boxes',
			icon: 'repeat',
			enabled: () => settings.value.features.csaSubscriptions || sales.activeCsaCount > 0,
			badge: () => sales.activeCsaCount
		},
		{
			id: 'coop',
			label: 'Co-op Hub',
			icon: 'landmark',
			enabled: () => settings.value.features.coopOutgrower || sales.activeOutgrowerCount > 0,
			badge: () => sales.activeOutgrowerCount
		}
	];

	const visibleTabs = $derived(
		ALL_TABS.filter((tab) => !tab.enabled || tab.enabled() || activeTab === tab.id)
	);
	const hasHiddenTabs = $derived(visibleTabs.length < ALL_TABS.length);
</script>

<svelte:head><title>{t('marketplace.title')} · GardenOS</title></svelte:head>

<div class="space-y-5">
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('marketplace.title')}
		subtitle="Offline farmstand POS, orders, packhouse QR passports & buyer CRM"
	>
		{#snippet actions()}
			{#if hasHiddenTabs}
				<a
					href="/settings/modules"
					class="btn-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
				>
					<Icon name="sliders-horizontal" size={13} />
					More Modules
				</a>
			{/if}
			<button
				type="button"
				onclick={() => selectTab('pos')}
				class="btn-accent inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
			>
				<Icon name="store" size={13} />
				New Sale
			</button>
		{/snippet}
	</PageHeader>

	<!-- Interactive KPI Strip -->
	<div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
		<StatCard
			label="Today's Sales"
			value={sales.todayRevenue}
			currency
			decimals={2}
			icon="banknote"
			delay={0.05}
		/>
		<StatCard
			label="Total Revenue"
			value={sales.totalRevenue}
			currency
			decimals={2}
			icon="trending-up"
			delay={0.1}
		/>
		<button type="button" onclick={() => selectTab('orders')} class="text-left">
			<StatCard
				label="Open Orders"
				value={sales.openOrdersCount}
				icon="clipboard-list"
				delay={0.15}
			/>
		</button>
		<button type="button" onclick={() => selectTab('packhouse')} class="text-left">
			<StatCard
				label="Published SKUs"
				value={sales.publishedSkuCount}
				icon="tags"
				delay={0.2}
			/>
		</button>
	</div>

	<!-- Clean Single-Row Floating Pill Tab Rail -->
	<div class="flex items-center justify-between gap-2">
		<nav
			aria-label="Marketplace sections"
			class="bento-card no-scrollbar flex w-full items-center gap-1 overflow-x-auto rounded-full p-1 sm:w-fit"
		>
			{#each visibleTabs as tab (tab.id)}
				{@const count = tab.badge?.()}
				{@const isActive = activeTab === tab.id}
				<button
					type="button"
					class="flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition {isActive
						? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
						: 'text-muted hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
					onclick={() => selectTab(tab.id)}
				>
					<Icon name={tab.icon} size={14} />
					<span>{tab.label}</span>
					{#if count !== undefined && count > 0}
						<span
							class="rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums {isActive
								? 'bg-black/15 text-[var(--accent-contrast)]'
								: 'bg-[var(--surface-3)] text-muted'}"
						>
							{count}
						</span>
					{/if}
				</button>
			{/each}
		</nav>
	</div>

	<!-- Active Tab Content -->
	{#if activeTab === 'pos'}
		<PosTab />
	{:else if activeTab === 'packhouse'}
		<PackhouseTab />
	{:else if activeTab === 'orders'}
		<OrdersTab />
	{:else if activeTab === 'crm'}
		<CrmQuotesTab />
	{:else if activeTab === 'csa'}
		<CsaTab />
	{:else}
		<CoopTab />
	{/if}
</div>
