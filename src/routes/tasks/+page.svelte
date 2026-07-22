<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { relTime } from '$lib/utils/format';
	import { t } from '$lib/utils/i18n.svelte';
	import type { Task, TaskStatus, TaskPriority } from '$lib/types/garden';

	const columns = [
		{ key: 'todo', label: t('tasks.todo'), status: 'todo' as TaskStatus },
		{ key: 'in_progress', label: t('tasks.inProgress'), status: 'in_progress' as TaskStatus },
		{ key: 'done', label: t('tasks.done'), status: 'done' as TaskStatus }
	];

	const priorityColor: Record<TaskPriority, string> = {
		low: 'text-muted',
		medium: 'text-warning',
		high: 'text-negative'
	};

	function tasksByStatus(status: TaskStatus): Task[] {
		return garden.state.tasks.filter((tk) => tk.status === status);
	}

	let open = $state(false);
	let editingId = $state<string | null>(null);
	let form = $state({
		title: '',
		description: '',
		status: 'todo' as TaskStatus,
		priority: 'medium' as TaskPriority,
		category: 'maintenance' as Task['category'],
		dueAt: '',
		assignee: ''
	});

	function openCreate() {
		editingId = null;
		form = {
			title: '',
			description: '',
			status: 'todo',
			priority: 'medium',
			category: 'maintenance',
			dueAt: '',
			assignee: ''
		};
		open = true;
	}
	function openEdit(tk: Task) {
		editingId = tk.id;
		form = {
			title: tk.title,
			description: tk.description ?? '',
			status: tk.status,
			priority: tk.priority,
			category: tk.category,
			dueAt: tk.dueAt ? tk.dueAt.slice(0, 10) : '',
			assignee: tk.assignee ?? ''
		};
		open = true;
	}
	function save() {
		if (!form.title.trim()) return;
		const payload = {
			title: form.title,
			description: form.description || undefined,
			status: form.status,
			priority: form.priority,
			category: form.category,
			assignee: form.assignee || undefined,
			dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : undefined
		};
		if (editingId) {
			garden.updateTask(editingId, payload);
			ui.success(t('crud.saved'));
		} else {
			garden.addTask(payload);
			ui.success(t('crud.created'));
		}
		open = false;
	}

	function move(tk: Task, status: TaskStatus) {
		garden.updateTask(tk.id, { status });
	}

	let delOpen = $state(false);
	let delTarget = $state<string | null>(null);
	function doDelete() {
		if (delTarget) {
			garden.removeTask(delTarget);
			ui.success(t('crud.deleted'));
		}
	}
</script>

<svelte:head><title>Tasks · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.operations')}
		title={t('tasks.title')}
		subtitle={t('tasks.subtitle')}
	>
		{#snippet actions()}
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
				onclick={openCreate}
			>
				<Icon name="plus" size={12} />{t('tasks.add')}
			</button>
		{/snippet}
	</PageHeader>

	{#if garden.state.tasks.length}
		<div class="grid grid-cols-1 gap-4 md:grid-cols-3">
			{#each columns as col (col.key)}
				<div class="space-y-3">
					<div class="flex items-center justify-between px-1">
						<h2 class="text-muted text-xs font-semibold tracking-wider uppercase">{col.label}</h2>
						<span class="bg-surface-2 text-muted rounded-md px-1.5 py-0.5 text-[10px] font-bold"
							>{tasksByStatus(col.status).length}</span
						>
					</div>
					{#each tasksByStatus(col.status) as tk (tk.id)}
						<GlassCard hover class="p-4">
							<div class="mb-2 flex items-start justify-between gap-2">
								<h3 class="text-sm leading-snug font-semibold">{tk.title}</h3>
								<button
									class="text-muted-2 hover:text-fg shrink-0"
									aria-label="Edit"
									onclick={() => openEdit(tk)}
								>
									<Icon name="pencil" size={12} />
								</button>
							</div>
							{#if tk.description}<p class="text-muted mb-3 line-clamp-2 text-xs">
									{tk.description}
								</p>{/if}
							<div class="mb-3 flex flex-wrap items-center gap-2 text-[11px]">
								<span
									class="bg-surface-2 rounded-md px-1.5 py-0.5 capitalize {priorityColor[
										tk.priority
									]}">{tk.priority}</span
								>
								<span class="bg-surface-2 text-muted rounded-md px-1.5 py-0.5 capitalize"
									>{tk.category}</span
								>
								{#if tk.assignee}<span class="text-muted">@{tk.assignee}</span>{/if}
							</div>
							<div class="border-app flex items-center justify-between border-t pt-3">
								{#if tk.dueAt}<span class="text-muted flex items-center gap-1 text-[11px]"
										><Icon name="calendar" size={10} />{relTime(tk.dueAt)}</span
									>{:else}<span></span>{/if}
								<div class="flex items-center gap-1">
									{#if tk.status !== 'done'}
										<button
											class="text-accent text-[11px] font-medium hover:underline"
											onclick={() => move(tk, tk.status === 'todo' ? 'in_progress' : 'done')}
											>Advance →</button
										>
									{/if}
									<button
										class="text-muted-2 hover:text-negative ml-1"
										aria-label="Delete"
										onclick={() => {
											delTarget = tk.id;
											delOpen = true;
										}}
									>
										<Icon name="trash-2" size={11} />
									</button>
								</div>
							</div>
						</GlassCard>
					{/each}
					{#if !tasksByStatus(col.status).length}
						<div class="glass text-muted-2 rounded-xl p-6 text-center text-xs">No tasks</div>
					{/if}
				</div>
			{/each}
		</div>
	{:else}
		<GlassCard
			><EmptyState
				icon="list-checks"
				title={t('tasks.emptyTitle')}
				description={t('tasks.emptyDesc')}
			>
				<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={openCreate}
					>{t('tasks.add')}</button
				>
			</EmptyState></GlassCard
		>
	{/if}

	<Modal bind:open title={editingId ? t('crud.edit') : t('tasks.add')}>
		<div class="space-y-4">
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('tasks.titleLabel')}</span
				><input
					bind:value={form.title}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
				/></label
			>
			<label class="block"
				><span class="text-muted text-xs tracking-wider uppercase">{t('common.notes')}</span
				><textarea
					bind:value={form.description}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"></textarea></label
			>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.type')}</span>
					<select
						bind:value={form.category}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['planting', 'irrigation', 'harvest', 'pest', 'maintenance', 'other'] as c (c)}<option
								value={c}>{c}</option
							>{/each}
					</select>
				</label>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('tasks.priority')}</span>
					<select
						bind:value={form.priority}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['low', 'medium', 'high'] as p (p)}<option value={p}>{p}</option>{/each}
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('tasks.dueDate')}</span
					><input
						bind:value={form.dueAt}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Assignee</span><input
						bind:value={form.assignee}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			{#if editingId}
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">Status</span>
					<select
						bind:value={form.status}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['todo', 'in_progress', 'done'] as s (s)}<option value={s}
								>{s.replace('_', ' ')}</option
							>{/each}
					</select>
				</label>
			{/if}
		</div>
		{#snippet footer()}
			<div class="flex w-full justify-end gap-2">
				<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
					>{t('common.cancel')}</button
				>
				<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={save}
					>{t('common.save')}</button
				>
			</div>
		{/snippet}
	</Modal>

	<ConfirmModal bind:open={delOpen} onConfirm={doDelete} />
</div>
