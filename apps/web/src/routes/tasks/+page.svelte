<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/overlays/Modal.svelte';
	import ConfirmModal from '$lib/components/overlays/ConfirmModal.svelte';
	import EmptyState from '$lib/components/feedback/EmptyState.svelte';
	import UpcomingTasksSchedule from '$lib/components/tasks/UpcomingTasksSchedule.svelte';
	import CrewLaborPanel from '$lib/components/enterprise/CrewLaborPanel.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { relTime } from '$lib/utils/format';
	import { t } from '$lib/utils/i18n.svelte';
	import type { ActivityType, Planting, Task, TaskStatus, TaskPriority } from '$lib/types/garden';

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

	const priorityStyles: Record<TaskPriority, { dot: string; active: string; idle: string }> = {
		low: {
			dot: 'bg-muted-2',
			active: 'border-app bg-surface-2 text-fg',
			idle: 'text-muted'
		},
		medium: {
			dot: 'bg-warning',
			active: 'border-[rgba(251,191,36,0.45)] bg-[rgba(251,191,36,0.12)] text-warning',
			idle: 'text-muted'
		},
		high: {
			dot: 'bg-negative',
			active: 'border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.12)] text-negative',
			idle: 'text-muted'
		}
	};
	const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];

	const openCount = $derived(garden.state.tasks.filter((tk) => tk.status !== 'done').length);

	function tasksByStatus(status: TaskStatus): Task[] {
		return garden.state.tasks.filter((tk) => tk.status === status);
	}

	let open = $state(false);
	let activeSection = $state<'tasks' | 'crew'>('tasks');
	let viewMode = $state<'schedule' | 'kanban'>('schedule');
	let editingId = $state<string | null>(null);
	let form = $state({
		title: '',
		description: '',
		status: 'todo' as TaskStatus,
		priority: 'medium' as TaskPriority,
		category: 'maintenance' as Task['category'],
		dueAt: '',
		assignee: '',
		plotId: ''
	});

	function openCreate(dueDate?: string) {
		editingId = null;
		form = {
			title: '',
			description: '',
			status: 'todo',
			priority: 'medium',
			category: 'maintenance',
			dueAt: typeof dueDate === 'string' ? dueDate : '',
			assignee: '',
			plotId: ''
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
			assignee: tk.assignee ?? '',
			plotId: tk.plotId ?? ''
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
			plotId: form.plotId || undefined,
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

	let pendingCareLog = $state<{
		task: Task;
		planting: Planting;
		cropName: string;
		activityType: ActivityType;
	} | null>(null);

	function taskCategoryToActivityType(cat: Task['category']): ActivityType | null {
		if (cat === 'irrigation') return 'watering';
		if (cat === 'pest') return 'pest_treatment';
		if (cat === 'planting') return 'weeding';
		return null;
	}

	function move(tk: Task, status: TaskStatus) {
		garden.updateTask(tk.id, { status });
		if (status === 'done' && tk.plotId) {
			const activityType = taskCategoryToActivityType(tk.category);
			const planting = garden.activePlantings.find((p) => p.plotId === tk.plotId);
			if (activityType && planting) {
				const cropName = garden.cropById[planting.cropId]?.name ?? 'Planting';
				pendingCareLog = { task: tk, planting, cropName, activityType };
			}
		}
	}

	function confirmCareLog() {
		if (!pendingCareLog) return;
		garden.addActivity({
			plantingId: pendingCareLog.planting.id,
			type: pendingCareLog.activityType,
			date: new Date().toISOString(),
			note: pendingCareLog.task.title
		});
		ui.success(t('tasks.careLoggedToast'));
		pendingCareLog = null;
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

<svelte:head><title>{t('tasks.title')} · GardenOS</title></svelte:head>

<div>
	<PageHeader
		eyebrow={t('navGroups.operations')}
		title={t('tasks.title')}
		subtitle={t('tasks.subtitle', { n: openCount })}
	>
		{#snippet actions()}
			<div class="flex flex-wrap items-center gap-2">
				<div class="bento-card flex items-center gap-0.5 rounded-full p-1 text-xs">
					<button
						type="button"
						onclick={() => (viewMode = 'schedule')}
						class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold transition {viewMode ===
						'schedule'
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'text-[var(--muted)] hover:text-[var(--fg)]'}"
					>
						<Icon name="calendar-days" size={13} />Schedule
					</button>
					<button
						type="button"
						onclick={() => (viewMode = 'kanban')}
						class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold transition {viewMode ===
						'kanban'
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'text-[var(--muted)] hover:text-[var(--fg)]'}"
					>
						<Icon name="kanban" size={13} />Kanban
					</button>
				</div>
				<button
					class="btn-accent flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold sm:text-sm"
					onclick={() => openCreate()}
				>
					<Icon name="plus" size={13} />{t('tasks.add')}
				</button>
			</div>
		{/snippet}
	</PageHeader>

	<div class="mb-5 flex flex-wrap items-center gap-2">
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeSection ===
			'tasks'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeSection = 'tasks')}
		>
			<Icon name="list-checks" size={15} />
			<span>Tasks</span>
		</button>
		<button
			type="button"
			class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition {activeSection ===
			'crew'
				? 'btn-accent'
				: 'bg-surface-2 text-muted hover:text-[var(--fg)]'}"
			onclick={() => (activeSection = 'crew')}
		>
			<Icon name="users" size={15} />
			<span>Crew &amp; Labor</span>
		</button>
	</div>

	{#if activeSection === 'crew'}
		<CrewLaborPanel />
	{:else if (garden.state.tasks.length || garden.state.activities.length) && viewMode === 'schedule'}
		<UpcomingTasksSchedule
			tasks={garden.state.tasks}
			showHeader={false}
			onSelectTask={openEdit}
			onAddTask={openCreate}
		/>
	{:else if garden.state.tasks.length}
		{#if pendingCareLog}
			<div
				class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-dim)] px-4 py-2.5 text-xs"
			>
				<div class="flex items-center gap-2 text-[var(--fg)]">
					<Icon name="droplets" size={14} class="shrink-0 text-[var(--accent)]" />
					<span>
						{t('tasks.logCarePrompt', {
							crop: pendingCareLog.cropName,
							type: t('enums.activityType.' + pendingCareLog.activityType)
						})}
					</span>
				</div>
				<div class="flex items-center gap-1.5">
					<button
						type="button"
						onclick={confirmCareLog}
						class="btn-accent rounded-full px-3 py-1 text-xs font-semibold"
					>
						{t('plantings.logActivity')}
					</button>
					<button
						type="button"
						onclick={() => (pendingCareLog = null)}
						aria-label={t('common.close')}
						class="flex h-6 w-6 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
					>
						<Icon name="x" size={12} />
					</button>
				</div>
			</div>
		{/if}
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
									aria-label={t('common.edit')}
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
									class="bg-surface-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 {priorityColor[
										tk.priority
									]}"
									><span class="h-1.5 w-1.5 rounded-full {priorityStyles[tk.priority].dot}"
									></span>{t('enums.priority.' + tk.priority)}</span
								>
								<span class="bg-surface-2 text-muted rounded-md px-1.5 py-0.5"
									>{t('enums.taskCat.' + tk.category)}</span
								>
								{#if tk.plotId && garden.plotById[tk.plotId]}
									<span class="bg-surface-2 text-fg rounded-md px-1.5 py-0.5"
										>🌱 {garden.plotById[tk.plotId].name}</span
									>
								{/if}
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
											>{t('tasks.advance')} →</button
										>
									{/if}
									<button
										class="text-muted-2 hover:text-negative ml-1"
										aria-label={t('common.delete')}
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
						<div class="glass text-muted-2 rounded-xl p-6 text-center text-xs">
							{t('tasks.nothing')}
						</div>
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
				<button class="btn-accent rounded-lg px-4 py-2 text-sm font-semibold" onclick={() => openCreate()}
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
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.type')}</span><select
						bind:value={form.category}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
						>{#each ['planting', 'irrigation', 'harvest', 'pest', 'maintenance', 'other'] as c (c)}<option
								value={c}>{t('enums.taskCat.' + c)}</option
							>{/each}</select
					></label
				>
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('plantings.plot')}</span><select
						bind:value={form.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					>
						<option value="">—</option>
						{#each garden.state.plots as pl (pl.id)}
							<option value={pl.id}>{pl.name}</option>
						{/each}
					</select></label
				>
			</div>
			<div>
				<span class="text-muted text-xs tracking-wider uppercase">{t('tasks.priority')}</span>
				<div class="mt-1.5 flex gap-2" role="radiogroup" aria-label={t('tasks.priority')}>
					{#each PRIORITIES as p (p)}<button
							type="button"
							role="radio"
							aria-checked={form.priority === p}
							onclick={() => (form.priority = p)}
							class="flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition {form.priority ===
							p
								? priorityStyles[p].active
								: 'border-app ' + priorityStyles[p].idle}"
							><span class="h-2 w-2 rounded-full {priorityStyles[p].dot}"></span>{t(
								'enums.priority.' + p
							)}</button
						>{/each}
				</div>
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
					><span class="text-muted text-xs tracking-wider uppercase">{t('tasks.assignee')}</span
					><input
						bind:value={form.assignee}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5"
					/></label
				>
			</div>
			{#if editingId}
				<label class="block"
					><span class="text-muted text-xs tracking-wider uppercase">{t('common.status')}</span>
					<select
						bind:value={form.status}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2.5 capitalize"
					>
						{#each ['todo', 'in_progress', 'done'] as s (s)}<option value={s}
								>{t(s === 'in_progress' ? 'tasks.inProgress' : 'tasks.' + s)}</option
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
