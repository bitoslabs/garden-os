<script lang="ts">
	import Modal from '$lib/components/overlays/Modal.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let {
		open = $bindable(false),
		parentId
	}: {
		open?: boolean;
		parentId: string;
	} = $props();

	const parent = $derived(garden.livestockById[parentId]);

	let form = $state({
		name: '',
		count: 1,
		date: new Date().toISOString().slice(0, 10),
		breed: '',
		tagId: '',
		sex: 'mixed' as 'male' | 'female' | 'mixed',
		notes: ''
	});

	$effect(() => {
		if (open && parent) {
			form = {
				name: `${parent.name} ${t('livestock.offspring')}`,
				count: 1,
				date: new Date().toISOString().slice(0, 10),
				breed: parent.breed ?? '',
				tagId: '',
				sex: 'mixed',
				notes: ''
			};
		}
	});

	function submit() {
		const res = garden.recordLivestockBirth(parentId, {
			name: form.name,
			count: form.count,
			date: new Date(form.date).toISOString(),
			breed: form.breed || undefined,
			tagId: form.tagId || undefined,
			sex: form.sex,
			notes: form.notes || undefined
		});
		if (!res.ok || !res.profile) {
			ui.error(t('livestock.birthInvalid'));
			return;
		}
		ui.success(t('livestock.birthCreated', { count: res.profile.count }));
		open = false;
	}
</script>

<Modal bind:open title={t('livestock.recordBirth')}>
	{#if parent}
		<div class="space-y-4">
			<p class="text-muted text-sm">{t('livestock.birthFor', { name: parent.name })}</p>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.name')}</span>
					<input bind:value={form.name} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.count')}</span>
					<input
						bind:value={form.count}
						type="number"
						min="1"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.birthDate')}</span>
					<input
						bind:value={form.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.sex')}</span>
					<select bind:value={form.sex} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5">
						{#each ['male', 'female', 'mixed'] as s (s)}
							<option value={s}>{t('enums.sex.' + s)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.breed')}</span>
					<input bind:value={form.breed} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.tag')}</span>
					<input bind:value={form.tagId} class="input-glass mt-1 w-full rounded-lg px-3 py-2.5" />
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('livestock.notes')}</span>
				<textarea
					bind:value={form.notes}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				></textarea>
			</label>
		</div>
	{/if}
	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
				>{t('common.cancel')}</button
			>
			<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={submit}
				>{t('livestock.recordBirth')}</button
			>
		</div>
	{/snippet}
</Modal>
