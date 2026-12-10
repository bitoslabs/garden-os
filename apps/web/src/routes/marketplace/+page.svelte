<script lang="ts">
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
	import { t } from '$lib/utils/i18n.svelte';

	type TabId = 'pos' | 'packhouse' | 'orders' | 'crm' | 'csa' | 'coop';

	let activeTab = $state<TabId>('pos');

	const TABS: { id: TabId; label: string; icon: string; badge?: () => number }[] = [
		{ id: 'pos', label: 'Offline POS', icon: 'store' },
		{
			id: 'packhouse',
			label: 'Lots & Packhouse SKUs',
			icon: 'package-check',
			badge: () => sales.state.productSkus.length
		},
		{
			id: 'orders',
			label: 'Orders & Pick-Pack',
			icon: 'clipboard-list',
			badge: () => sales.openOrdersCount
		},
		{
			id: 'crm',
			label: 'Buyers & Price Quotes',
			icon: 'users',
			badge: () => sales.state.customers.length
		},
		{
			id: 'csa',
			label: 'CSA Subscriptions',
			icon: 'repeat',
			badge: () => sales.activeCsaCount
		},
		{
			id: 'coop',
			label: 'Co-op & Outgrowers',
			icon: 'landmark',
			badge: () => sales.activeOutgrowerCount
		}
	];
</script>

<svelte:head><title>{t('marketplace.title')} · GardenOS</title></svelte:head>

<div class="space-y-6">
	<PageHeader
		eyebrow={t('navGroups.business')}
		title={t('marketplace.title')}
		subtitle="Offline farmstand POS, harvest lot packhouse, wholesale pick-and-pack, buyer CRM & regional price intelligence"
	/>

	<!-- KPI Strip -->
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
		<StatCard
			label="Open Orders"
			value={sales.openOrdersCount}
			icon="clipboard-list"
			delay={0.15}
		/>
		<StatCard
			label="Published SKUs"
			value={sales.publishedSkuCount}
			icon="tags"
			delay={0.2}
		/>
	</div>

	<!-- Tab Bar -->
	<div class="glass flex flex-wrap gap-1.5 rounded-2xl p-1.5">
		{#each TABS as tab (tab.id)}
			{@const count = tab.badge?.()}
			<button
				type="button"
				class="flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition sm:text-sm {activeTab ===
				tab.id
					? 'bg-[var(--accent)] text-white shadow-sm'
					: 'text-muted hover:bg-[var(--surface-2)] hover:text-[var(--fg)]'}"
				onclick={() => (activeTab = tab.id)}
			>
				<Icon name={tab.icon} size={15} />
				<span>{tab.label}</span>
				{#if count !== undefined && count > 0}
					<span
						class="rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums {activeTab === tab.id
							? 'bg-white/20 text-white'
							: 'bg-[var(--surface-3)] text-muted'}"
					>
						{count}
					</span>
				{/if}
			</button>
		{/each}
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
