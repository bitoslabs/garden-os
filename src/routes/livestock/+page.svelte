<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import AnimatedMetric from '$lib/components/ui/AnimatedMetric.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import RowActions from '$lib/components/list/RowActions.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import type { LivestockSpecies } from '$lib/types/garden';

	const speciesIcon: Record<LivestockSpecies, string> = {
		chicken: 'egg',
		duck: 'egg',
		cow: 'milk',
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
		transferred: 'text-info'
	};

	let open = $state(false);
	let form = $state({
		name: '',
		species: 'chicken' as LivestockSpecies,
		breed: '',
		tagId: '',
		sex: 'mixed' as 'male' | 'female' | 'mixed',
		count: 1,
		birthDate: '',
		notes: ''
	});
	function openCreate() {
		form = {
			name: '',
			species: 'chicken',
			breed: '',
			tagId: '',
			sex: 'mixed',
			count: 1,
			birthDate: '',
			notes: ''
		};
		open = true;
	}
	function save() {
		if (!form.name.trim()) return;
		garden.addLivestock({
			...form,
			birthDate: form.birthDate ? new Date(form.birthDate).toISOString() : undefined,
			breed: form.breed || undefined,
			tagId: form.tagId || undefined,
			notes: form.notes || undefined,
			status: 'active'
		});
		ui.success(t('crud.created'));
		open = false;
	}
	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			const r = garden.removeLivestock(delTarget);
			if (!r.ok) ui.error('Cannot delete — record has history');
			else ui.success(t('crud.deleted'));
		}
	}

	const totalHead = $derived(garden.activeLivestock.reduce((s, l) => s + l.count, 0));
</script>

<svelte:head><title>Livestock · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.operations')}
		title={t('livestock.title')}
		subtitle={t('livestock.subtitle')}
	>
		{#snippet actions()}<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}><Icon name="plus" size={12} />{t('livestock.add')}</button
			>{/snippet}
	</PageHeader>

	<div class="mb-6 grid grid-cols-3 gap-4">
		<GlassCard class="p-4" delay={0.05}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">{t('livestock.records')}</div>
			<AnimatedMetric value={garden.state.livestock.length} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.1}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">
				{t('livestock.headCount')}
			</div>
			<AnimatedMetric value={totalHead} /></GlassCard
		>
		<GlassCard class="p-4" delay={0.15}
			><div class="text-muted mb-1 text-xs tracking-wider uppercase">Species</div>
			<AnimatedMetric
				value={new Set(garden.state.livestock.map((l) => l.species)).size}
			/></GlassCard
		>
	</div>

	{#if garden.state.livestock.length}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each garden.state.livestock as l (l.id)}
				<GlassCard hover class="p-5"
					><div class="mb-4 flex items-start justify-between">
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name={speciesIcon[l.species] ?? 'paw-print'} size={16} class="text-accent" />
						</div>
						<RowActions
							actions={[
								[
									{
										label: t('crud.delete'),
										icon: 'trash-2',
										danger: true,
										onSelect: () => {
											delTarget = l.id;
											delOpen = true;
										}
									}
								]
							]}
						/>
					</div>
					<h3 class="mb-0.5 text-lg font-semibold">{l.name}</h3>
					<div class="mb-4 flex flex-wrap items-center gap-2">
						<span class="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-[11px] capitalize"
							>{l.species}</span
						>{#if l.breed}<span class="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-[11px]"
								>{l.breed}</span
							>{/if}<span
							class="bg-surface-2 rounded-md px-2 py-0.5 text-[11px] capitalize {statusColor[
								l.status
							]}">{l.status}</span
						>
					</div>
					<div
						class="text-muted border-app flex items-center justify-between border-t pt-3 text-xs"
					>
						<span class="capitalize">{l.sex}</span><span
							class="display-font text-accent text-xl font-bold">{l.count}</span
						>
					</div>
				</GlassCard>
			{/each}
		</div>
	{:else}
		<GlassCard
			><EmptyState
				icon="egg"
				title={t('livestock.emptyTitle')}
				description={t('livestock.emptyDesc')}
				><button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={openCreate}
					>{t('livestock.add')}</button
				></EmptyState
			></GlassCard
		>
	{/if}

	<Modal bind:open title={t('livestock.add')}>
		<div class="space-y-4">
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.name')}</span><input
					bind:value={form.name}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/></label
			>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Species</span><select
						bind:value={form.species}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>{#each ['chicken', 'duck', 'cow', 'pig', 'goat', 'sheep', 'fish', 'other'] as s (s)}<option
								value={s}>{s}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase"
						>{t('livestock.headCount')}</span
					><input
						bind:value={form.count}
						type="number"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Breed</span><input
						bind:value={form.breed}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Sex</span><select
						bind:value={form.sex}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
						>{#each ['male', 'female', 'mixed'] as s (s)}<option value={s}>{s}</option
							>{/each}</select
					></label
				>
			</div>
		</div>
		{#snippet footer()}<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
					>{t('common.cancel')}</button
				><button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={save}
					>{t('common.save')}</button
				>
			</div>{/snippet}
	</Modal>

	<ConfirmModal bind:open={delOpen} onConfirm={doDelete} />
</div>
