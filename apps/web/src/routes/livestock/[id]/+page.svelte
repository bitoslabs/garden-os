<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import LivestockTimeline from '$lib/components/livestock/LivestockTimeline.svelte';
	import LivestockMovementModal from '$lib/components/livestock/LivestockMovementModal.svelte';
	import LivestockBirthModal from '$lib/components/livestock/LivestockBirthModal.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { currency, number, date as fmtDate, relTime } from '$lib/utils/format';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import type { LivestockMovementType, HealthType, ProductType } from '$lib/types/garden';

	const id = $derived(page.params.id ?? '');
	const animal = $derived(garden.livestockById[id]);
	const lang = $derived(locale());

	const speciesIcon: Record<string, string> = {
		chicken: 'egg',
		duck: 'egg',
		cow: 'paw-print',
		pig: 'paw-print',
		goat: 'paw-print',
		sheep: 'paw-print',
		fish: 'fish',
		other: 'paw-print'
	};
	const statusColor: Record<string, string> = {
		active: 'text-positive',
		sold: 'text-muted-2',
		deceased: 'text-negative',
		transferred: 'text-warning'
	};
	const healthIcon: Record<string, string> = {
		vaccination: 'syringe',
		treatment: 'pill',
		checkup: 'stethoscope',
		illness: 'thermometer'
	};
	const sevTint: Record<string, string> = {
		low: 'text-muted',
		medium: 'text-warning',
		high: 'text-negative'
	};

	const isActive = $derived(animal?.status === 'active');
	const parentAnimal = $derived(
		animal?.parentAnimalId ? garden.livestockById[animal.parentAnimalId] : undefined
	);
	const offspring = $derived(garden.state.livestock.filter((e) => e.parentAnimalId === id));

	const movements = $derived(garden.state.livestockMovements.filter((m) => m.animalId === id));
	const health = $derived(
		garden.state.livestockHealth
			.filter((h) => h.animalId === id)
			.sort((a, b) => b.date.localeCompare(a.date))
	);
	const production = $derived(
		garden.state.livestockProduction
			.filter((p) => p.animalId === id)
			.sort((a, b) => b.date.localeCompare(a.date))
	);
	const finance = $derived(
		garden.state.finance
			.filter((f) => f.sourceType === 'livestock' && movements.some((m) => m.id === f.sourceId))
			.sort((a, b) => b.date.localeCompare(a.date))
	);

	const healthCost = $derived(health.reduce((s, h) => s + (h.cost ?? 0), 0));
	const lastEvent = $derived.by(() => {
		const dates = [
			...movements.map((m) => m.date),
			...health.map((h) => h.date),
			...production.map((p) => p.date)
		];
		return dates.length ? [...dates].sort().reverse()[0] : undefined;
	});

	// ---- movement + birth modals ----
	let moveOpen = $state(false);
	let moveType = $state<LivestockMovementType>('sale');
	function openMovement(type: LivestockMovementType) {
		moveType = type;
		moveOpen = true;
	}
	let birthOpen = $state(false);

	// ---- health modal ----
	let healthOpen = $state(false);
	let healthForm = $state({
		type: 'checkup' as HealthType,
		severity: 'low' as 'low' | 'medium' | 'high',
		description: '',
		cost: 0,
		vetName: '',
		date: new Date().toISOString().slice(0, 10)
	});
	function openHealth() {
		healthForm = {
			type: 'checkup',
			severity: 'low',
			description: '',
			cost: 0,
			vetName: '',
			date: new Date().toISOString().slice(0, 10)
		};
		healthOpen = true;
	}
	function saveHealth() {
		if (!healthForm.description.trim()) return;
		garden.addHealthLog({
			animalId: id,
			type: healthForm.type,
			severity: healthForm.severity,
			description: healthForm.description,
			cost: healthForm.cost || undefined,
			vetName: healthForm.vetName || undefined,
			date: new Date(healthForm.date).toISOString()
		});
		healthOpen = false;
		ui.success(t('crud.created'));
	}

	// ---- production modal ----
	let prodOpen = $state(false);
	let prodForm = $state({
		product: 'eggs' as ProductType,
		quantity: 1,
		unit: 'piece' as 'piece' | 'kg' | 'g' | 'liter' | 'bunch',
		date: new Date().toISOString().slice(0, 10),
		notes: ''
	});
	function openProduction() {
		prodForm = {
			product: 'eggs',
			quantity: 1,
			unit: 'piece',
			date: new Date().toISOString().slice(0, 10),
			notes: ''
		};
		prodOpen = true;
	}
	function saveProduction() {
		garden.addProductionLog({
			animalId: id,
			product: prodForm.product,
			quantity: prodForm.quantity,
			unit: prodForm.unit,
			date: new Date(prodForm.date).toISOString(),
			notes: prodForm.notes || undefined
		});
		prodOpen = false;
		ui.success(t('crud.created'));
	}

	let tab = $state<'history' | 'health' | 'production' | 'finance'>('history');
</script>

<svelte:head><title>{animal?.name ?? t('livestock.title')} · GardenOS</title></svelte:head>

{#if animal}
	<div>
		<button
			class="text-muted hover:text-fg mb-4 inline-flex items-center gap-1.5 text-sm"
			onclick={() => goto('/livestock')}
		>
			<Icon name="arrow-left" size={12} />{t('livestock.title')}
		</button>

		<!-- header -->
		<div class="mb-6 flex flex-wrap items-start justify-between gap-4">
			<div class="flex items-center gap-4">
				<div class="bg-surface-2 flex h-14 w-14 items-center justify-center rounded-2xl">
					<Icon name={speciesIcon[animal.species] ?? 'paw-print'} size={22} class="text-accent" />
				</div>
				<div>
					<div class="flex items-center gap-2">
						<h1 class="display-font text-2xl font-bold">{animal.name}</h1>
						<span class="text-[11px] capitalize {statusColor[animal.status]}"
							>{t('enums.livestockStatus.' + animal.status)}</span
						>
					</div>
					<div class="text-muted mt-0.5 text-sm">
						{t('enums.species.' + animal.species)}{#if animal.breed}
							· {animal.breed}{/if} · {number(animal.count, lang)}
						{t('livestock.head')}
					</div>
				</div>
			</div>
			{#if isActive}
				<div class="flex flex-wrap items-center gap-2">
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
						onclick={openHealth}
						><Icon name="stethoscope" size={10} />{t('livestock.healthLog')}</button
					>
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
						onclick={openProduction}
						><Icon name="egg" size={10} />{t('livestock.productionLog')}</button
					>
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
						onclick={() => (birthOpen = true)}
						><Icon name="baby" size={10} />{t('livestock.recordBirth')}</button
					>
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
						onclick={() => openMovement('sale')}
						><Icon name="hand-coins" size={10} />{t('livestock.recordSale')}</button
					>
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
						onclick={() => openMovement('death')}
						><Icon name="skull" size={10} />{t('livestock.recordDeath')}</button
					>
					<button
						class="btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
						onclick={() => openMovement('transfer_out')}
						><Icon name="arrow-up-from-line" size={10} />{t('livestock.recordTransfer')}</button
					>
				</div>
			{/if}
		</div>

		{#if parentAnimal || offspring.length}
			<GlassCard class="mb-6 p-4">
				{#if parentAnimal}
					<div class="flex items-center justify-between gap-4">
						<div>
							<div class="text-muted mb-1 text-xs tracking-wider uppercase">
								{t('livestock.parent')}
							</div>
							<div class="font-semibold">{parentAnimal.name}</div>
						</div>
						<button
							class="btn-ghost rounded-lg px-3 py-2 text-xs font-medium"
							onclick={() => goto(`/livestock/${parentAnimal.id}`)}
							>{t('livestock.viewDetail')}</button
						>
					</div>
				{/if}
				{#if parentAnimal && offspring.length}
					<div class="border-app my-4 border-t"></div>
				{/if}
				{#if offspring.length}
					<div>
						<div class="text-muted mb-2 text-xs tracking-wider uppercase">
							{t('livestock.offspring')} · {offspring.length}
						</div>
						<div class="flex flex-wrap gap-2">
							{#each offspring as child (child.id)}
								<button
									class="bg-surface-2 hover:bg-surface rounded-lg px-3 py-2 text-sm font-medium"
									onclick={() => goto(`/livestock/${child.id}`)}
								>
									{child.name} <span class="text-muted">· {number(child.count, lang)}</span>
								</button>
							{/each}
						</div>
					</div>
				{/if}
			</GlassCard>
		{/if}

		<!-- KPIs -->
		<div class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
			<GlassCard class="p-4" delay={0.05}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('livestock.currentCount')}
				</div>
				<div class="display-font text-2xl font-bold">{number(animal.count, lang)}</div>
			</GlassCard>
			<GlassCard class="p-4" delay={0.1}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('livestock.recentProduction')}
				</div>
				<div class="display-font text-accent text-2xl font-bold">{production.length}</div>
			</GlassCard>
			<GlassCard class="p-4" delay={0.15}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('livestock.healthCost')}
				</div>
				<div class="display-font text-negative text-2xl font-bold">
					{currency(healthCost, settings.state.locale.currency, lang)}
				</div>
			</GlassCard>
			<GlassCard class="p-4" delay={0.2}>
				<div class="text-muted mb-1 text-xs tracking-wider uppercase">
					{t('livestock.lastEvent')}
				</div>
				<div class="pt-1.5 text-sm font-semibold">
					{lastEvent ? relTime(lastEvent, lang) : '—'}
				</div>
			</GlassCard>
		</div>

		<!-- tabs -->
		<div class="border-app bg-surface mb-5 flex w-fit items-center gap-1 rounded-lg border p-1">
			{#each [{ k: 'history', l: t('livestock.history') }, { k: 'health', l: t('livestock.recentHealth') }, { k: 'production', l: t('livestock.recentProduction') }, { k: 'finance', l: t('livestock.linkedFinance') }] as tb (tb.k)}
				<button
					class="rounded-md px-3 py-1.5 text-xs font-medium transition {tab === tb.k
						? 'bg-surface-2 text-fg'
						: 'text-muted'}"
					onclick={() => (tab = tb.k as typeof tab)}>{tb.l}</button
				>
			{/each}
		</div>

		<GlassCard class="p-5" delay={0.25}>
			{#if tab === 'history'}
				<LivestockTimeline animalId={id} />
			{:else if tab === 'health'}
				{#if health.length}
					<div class="space-y-2">
						{#each health as h (h.id)}
							<div class="bg-surface-2 flex items-center gap-3 rounded-lg px-3 py-2.5">
								<Icon
									name={healthIcon[h.type] ?? 'stethoscope'}
									size={14}
									class={sevTint[h.severity]}
								/>
								<div class="min-w-0 flex-1">
									<div class="text-sm font-medium">{t('enums.healthType.' + h.type)}</div>
									<div class="text-muted truncate text-xs">
										{h.description} · {fmtDate(h.date, lang)}{#if h.vetName}
											· {h.vetName}{/if}
									</div>
								</div>
								<span class="text-[11px] {sevTint[h.severity]}"
									>{t('enums.priority.' + h.severity)}</span
								>
								{#if h.cost}
									<span class="text-negative text-sm font-semibold whitespace-nowrap">
										{currency(h.cost, settings.state.locale.currency, lang)}
									</span>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-muted-2 py-6 text-center text-sm">{t('livestock.noHealth')}</p>
				{/if}
			{:else if tab === 'production'}
				{#if production.length}
					<div class="space-y-2">
						{#each production as p (p.id)}
							<div class="bg-surface-2 flex items-center gap-3 rounded-lg px-3 py-2.5">
								<Icon name="egg" size={14} class="text-positive" />
								<div class="min-w-0 flex-1">
									<div class="text-sm font-medium">{t('enums.product.' + p.product)}</div>
									<div class="text-muted truncate text-xs">
										{fmtDate(p.date, lang)}{#if p.notes}
											· {p.notes}{/if}
									</div>
								</div>
								<span class="text-positive text-sm font-semibold whitespace-nowrap">
									+{number(p.quantity, lang, { maximumFractionDigits: 1 })}
									{t('enums.unit.' + p.unit)}
								</span>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-muted-2 py-6 text-center text-sm">{t('livestock.noProduction')}</p>
				{/if}
			{:else}
				{#if finance.length}
					<div class="space-y-2">
						{#each finance as f (f.id)}
							<div class="bg-surface-2 flex items-center gap-3 rounded-lg px-3 py-2.5">
								<Icon
									name={f.type === 'income' ? 'arrow-down-left' : 'arrow-up-right'}
									size={14}
									class={f.type === 'income' ? 'text-positive' : 'text-negative'}
								/>
								<div class="min-w-0 flex-1">
									<div class="text-sm font-medium">{f.description || f.category}</div>
									<div class="text-muted text-xs">{f.category} · {fmtDate(f.date, lang)}</div>
								</div>
								<span
									class="text-sm font-semibold whitespace-nowrap {f.type === 'income'
										? 'text-positive'
										: 'text-negative'}"
								>
									{f.type === 'income' ? '+' : '−'}{currency(f.amount, f.currency, lang)}
								</span>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-muted-2 py-6 text-center text-sm">{t('common.noData')}</p>
				{/if}
			{/if}
		</GlassCard>

		<!-- modals -->
		<LivestockMovementModal bind:open={moveOpen} animalId={id} type={moveType} />
		<LivestockBirthModal bind:open={birthOpen} parentId={id} />

		<Modal bind:open={healthOpen} title={t('livestock.healthTitle')}>
			<div class="space-y-4">
				<div class="grid grid-cols-2 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.type')}</span>
						<select
							bind:value={healthForm.type}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>
							{#each ['vaccination', 'treatment', 'checkup', 'illness'] as x (x)}
								<option value={x}>{t('enums.healthType.' + x)}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('livestock.severity')}</span
						>
						<select
							bind:value={healthForm.severity}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>
							{#each ['low', 'medium', 'high'] as s (s)}
								<option value={s}>{t('enums.priority.' + s)}</option>
							{/each}
						</select>
					</label>
				</div>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase"
						>{t('livestock.description')}</span
					>
					<textarea
						bind:value={healthForm.description}
						rows="2"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea>
				</label>
				<div class="grid grid-cols-2 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.cost')}</span>
						<input
							bind:value={healthForm.cost}
							type="number"
							step="0.5"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.vet')}</span>
						<input
							bind:value={healthForm.vetName}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
				</div>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
					<input
						bind:value={healthForm.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			{#snippet footer()}
				<div class="flex w-full justify-end gap-2">
					<button
						class="btn-ghost rounded-lg px-4 py-2 text-sm"
						onclick={() => (healthOpen = false)}>{t('common.cancel')}</button
					>
					<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={saveHealth}
						>{t('common.save')}</button
					>
				</div>
			{/snippet}
		</Modal>

		<Modal bind:open={prodOpen} title={t('livestock.productionTitle')}>
			<div class="space-y-4">
				<div class="grid grid-cols-2 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.product')}</span
						>
						<select
							bind:value={prodForm.product}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>
							{#each ['eggs', 'milk', 'wool', 'meat', 'offspring', 'other'] as p (p)}
								<option value={p}>{t('enums.product.' + p)}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('common.unit')}</span>
						<select
							bind:value={prodForm.unit}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>
							{#each ['piece', 'kg', 'g', 'liter', 'bunch'] as u (u)}
								<option value={u}>{t('enums.unit.' + u)}</option>
							{/each}
						</select>
					</label>
				</div>
				<div class="grid grid-cols-2 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase"
							>{t('livestock.quantity')}</span
						>
						<input
							bind:value={prodForm.quantity}
							type="number"
							step="0.5"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
						<input
							bind:value={prodForm.date}
							type="date"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						/>
					</label>
				</div>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.notes')}</span>
					<input
						bind:value={prodForm.notes}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
			</div>
			{#snippet footer()}
				<div class="flex w-full justify-end gap-2">
					<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (prodOpen = false)}
						>{t('common.cancel')}</button
					>
					<button
						class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold"
						onclick={saveProduction}>{t('common.save')}</button
					>
				</div>
			{/snippet}
		</Modal>
	</div>
{:else}
	<GlassCard class="py-16 text-center">
		<EmptyState icon="egg" title={t('livestock.title')} description={t('common.noData')} />
	</GlassCard>
{/if}
