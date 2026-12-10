<script lang="ts">
	import Modal from './Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	let { open = $bindable(false), onConfirm }: { open?: boolean; onConfirm?: () => void } = $props();

	function confirm() {
		open = false;
		onConfirm?.();
	}
</script>

<Modal bind:open title={t('crud.confirmDelete')}>
	<div class="flex items-start gap-3">
		<div
			class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(248,113,113,0.12)]"
		>
			<Icon name="trash-2" size={16} class="text-negative" />
		</div>
		<p class="text-muted pt-1.5 text-sm">{t('crud.confirmDeleteDesc')}</p>
	</div>

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
				>{t('common.cancel')}</button
			>
			<button
				class="flex items-center gap-2 rounded-lg bg-[var(--negative)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
				onclick={confirm}
			>
				<Icon name="trash-2" size={12} />{t('crud.delete')}
			</button>
		</div>
	{/snippet}
</Modal>
