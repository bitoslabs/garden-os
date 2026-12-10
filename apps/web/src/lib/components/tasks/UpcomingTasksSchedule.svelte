<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { locale, t } from '$lib/utils/i18n.svelte';
	import type { ActivityType, Planting, PlantingActivity, Task } from '$lib/types/garden';

	let {
		tasks,
		showHeader = true,
		compact = false,
		onSelectTask,
		onAddTask,
		onEdit,
		onCreate
	}: {
		tasks?: Task[];
		showHeader?: boolean;
		compact?: boolean;
		onSelectTask?: (task: Task) => void;
		onAddTask?: (dueDate?: string) => void;
		onEdit?: (task: Task) => void;
		onCreate?: (dueDate?: string) => void;
	} = $props();

	const taskList = $derived(tasks ?? garden.state.tasks);
	const handleEdit = (tk: Task) => (onSelectTask ?? onEdit)?.(tk);
	const handleCreate = (dueDate?: string) => (onAddTask ?? onCreate)?.(dueDate);

	let range = $state<'today' | 'week' | 'month'>('week');
	let showCareLogs = $state(true);
	const lang = $derived(locale());

	function isoDay(d: Date): string {
		return d.toISOString().slice(0, 10);
	}

	const todayDate = new Date();
	const todayIso = isoDay(todayDate);
	let selectedMobileDay = $state(todayIso);

	const days = $derived.by(() => {
		const count = range === 'today' ? 1 : range === 'week' ? 7 : 14;
		const startOffset = range === 'week' ? -1 : 0;
		return Array.from({ length: count }, (_, i) => {
			const d = new Date(todayDate);
			d.setDate(todayDate.getDate() + startOffset + i);
			const key = isoDay(d);
			const label = d.toLocaleDateString(lang === 'lo' ? 'lo-LA' : 'en-US', {
				weekday: 'short',
				day: 'numeric',
				month: 'short'
			});
			return { key, label, isToday: key === todayIso };
		});
	});

	const categoryStyle: Record<
		Task['category'],
		{ icon: string; card: string; iconBg: string }
	> = {
		planting: {
			icon: 'sprout',
			card: 'bg-amber-500/10 border-amber-500/20 dark:bg-amber-500/12',
			iconBg: 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
		},
		irrigation: {
			icon: 'droplets',
			card: 'bg-sky-500/10 border-sky-500/20 dark:bg-sky-500/12',
			iconBg: 'bg-sky-500/20 text-sky-600 dark:text-sky-300'
		},
		harvest: {
			icon: 'shopping-basket',
			card: 'bg-[var(--accent-dim)] border-[var(--accent)]/25',
			iconBg: 'bg-[var(--accent)]/20 text-[var(--accent)]'
		},
		pest: {
			icon: 'bug',
			card: 'bg-rose-500/10 border-rose-500/20 dark:bg-rose-500/12',
			iconBg: 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
		},
		maintenance: {
			icon: 'wrench',
			card: 'bg-violet-500/10 border-violet-500/20 dark:bg-violet-500/12',
			iconBg: 'bg-violet-500/20 text-violet-600 dark:text-violet-300'
		},
		other: {
			icon: 'clipboard-list',
			card: 'bg-[var(--surface-2)] border-[var(--border)]',
			iconBg: 'bg-[var(--surface-3)] text-[var(--muted)]'
		}
	};

	const activityIcon: Record<ActivityType, string> = {
		watering: 'droplets',
		fertilizing: 'flask-conical',
		pest_treatment: 'spray-can',
		weeding: 'shovel',
		pruning: 'scissors',
		observation: 'eye',
		other: 'circle-dot'
	};

	function tasksForDay(dayKey: string): Task[] {
		return taskList.filter((tk) => {
			const due = tk.dueAt ? tk.dueAt.slice(0, 10) : todayIso;
			return due === dayKey;
		});
	}

	function activitiesForDay(dayKey: string): PlantingActivity[] {
		if (!showCareLogs) return [];
		return garden.state.activities.filter((a) => a.date.slice(0, 10) === dayKey);
	}

	function activityTitle(a: PlantingActivity): string {
		const planting = garden.state.plantings.find((p) => p.id === a.plantingId);
		const crop = planting ? garden.cropById[planting.cropId] : undefined;
		const typeLabel = t('enums.activityType.' + a.type);
		return crop ? `${crop.name} · ${typeLabel}` : typeLabel;
	}

	function activityPlotName(a: PlantingActivity): string | undefined {
		const planting = garden.state.plantings.find((p) => p.id === a.plantingId);
		return planting ? garden.plotById[planting.plotId]?.name : undefined;
	}

	const hasAnyActivities = $derived(garden.state.activities.length > 0);
	const visibleItemsCount = $derived(
		days.reduce((sum, d) => sum + tasksForDay(d.key).length + activitiesForDay(d.key).length, 0)
	);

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

	function toggleDone(tk: Task, e: MouseEvent) {
		e.stopPropagation();
		const nextStatus = tk.status === 'done' ? 'todo' : 'done';
		garden.updateTask(tk.id, { status: nextStatus });

		if (nextStatus === 'done' && tk.plotId) {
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

	const nowLabel = $derived(
		todayDate.toLocaleTimeString(lang === 'lo' ? 'lo-LA' : 'en-US', {
			hour: 'numeric',
			minute: '2-digit'
		})
	);
</script>

<div class="bento-card p-5">
	<!-- Header row: Upcoming Tasks + Range pill switcher -->
	<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
		{#if showHeader}
			<div class="flex items-center gap-2">
				<h2 class="text-base font-semibold text-[var(--fg)]">{t('tasks.title')}</h2>
				{#if compact}
					<a
						href="/tasks"
						class="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--fg)]"
						aria-label="Open Tasks"
					>
						<Icon name="arrow-up-right" size={13} />
					</a>
				{/if}
			</div>
		{:else}
			<div></div>
		{/if}

		<div class="flex flex-wrap items-center gap-2">
			{#if hasAnyActivities}
				<button
					type="button"
					onclick={() => (showCareLogs = !showCareLogs)}
					class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition {showCareLogs
						? 'border-[var(--accent)]/40 bg-[var(--accent-dim)] text-[var(--accent)]'
						: 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'}"
				>
					<Icon name="droplets" size={12} />
					<span>{t('tasks.careLogs')}</span>
				</button>
			{/if}
			<div class="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
				{#each (['today', 'week', 'month'] as const) as r (r)}
					<button
						type="button"
						class="rounded-full px-3 py-1 text-xs font-semibold capitalize transition {range === r
							? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
							: 'text-[var(--muted)] hover:text-[var(--fg)]'}"
						onclick={() => (range = r)}
					>
						{r}
					</button>
				{/each}
			</div>
			{#if onAddTask || onCreate}
				<button
					type="button"
					class="btn-accent flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold"
					onclick={() => handleCreate()}
				>
					<Icon name="plus" size={12} />{t('tasks.add')}
				</button>
			{/if}
		</div>
	</div>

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

	{#if compact && visibleItemsCount === 0}
		<div
			class="flex flex-col items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-5 py-6 text-center sm:flex-row sm:text-left"
		>
			<div class="flex items-center gap-3">
				<span
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-dim)] text-[var(--accent)]"
				>
					<Icon name="calendar-check" size={18} />
				</span>
				<div>
					<div class="text-sm font-semibold text-[var(--fg)]">{t('tasks.emptyRangeTitle')}</div>
					<p class="mt-0.5 text-xs text-[var(--muted)]">{t('tasks.emptyRangeDesc')}</p>
				</div>
			</div>
			{#if onAddTask || onCreate}
				<button
					type="button"
					class="btn-accent inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
					onclick={() => handleCreate(todayIso)}
				>
					<Icon name="plus" size={13} />{t('tasks.add')}
				</button>
			{/if}
		</div>
	{:else}
	<!-- Mobile day selector strip (< md) -->
	<div class="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1 md:hidden">
		{#each days as d (d.key)}
			{@const count = tasksForDay(d.key).length + activitiesForDay(d.key).length}
			<button
				type="button"
				onclick={() => (selectedMobileDay = d.key)}
				class="flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition {selectedMobileDay ===
				d.key
					? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
					: 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]'}"
			>
				{#if d.isToday}
					<span class="h-1.5 w-1.5 rounded-full bg-current"></span>
				{/if}
				<span>{d.label}</span>
				{#if count > 0}
					<span class="rounded-full bg-black/15 px-1.5 text-[10px]">{count}</span>
				{/if}
			</button>
		{/each}
	</div>

	<!-- Mobile single-day card list -->
	<div class="space-y-2.5 md:hidden">
		{#each tasksForDay(selectedMobileDay) as tk (tk.id)}
			{@const style = categoryStyle[tk.category] ?? categoryStyle.other}
			{@const plotName = tk.plotId ? garden.plotById[tk.plotId]?.name : undefined}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div
				class="rounded-2xl border p-3.5 transition {style.card} {tk.status === 'done'
					? 'opacity-55'
					: ''}"
				onclick={() => handleEdit(tk)}
			>
				<div class="flex items-start justify-between gap-2">
					<span class="flex h-8 w-8 items-center justify-center rounded-xl {style.iconBg}">
						<Icon name={style.icon} size={15} />
					</span>
					<button
						type="button"
						onclick={(e) => toggleDone(tk, e)}
						aria-label="Toggle task complete"
						class="flex h-6 w-6 items-center justify-center rounded-full border transition {tk.status ===
						'done'
							? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
							: 'border-[var(--border-bright)] bg-[var(--panel)] text-transparent hover:border-[var(--accent)]'}"
					>
						<Icon name="check" size={12} />
					</button>
				</div>
				<div class="mt-2 text-sm font-semibold text-[var(--fg)] {tk.status === 'done' ? 'line-through' : ''}">
					{tk.title}
				</div>
				{#if tk.description}
					<p class="mt-1 line-clamp-2 text-xs text-[var(--muted)]">{tk.description}</p>
				{/if}
				<div class="mt-3 flex flex-wrap items-center gap-1.5">
					{#if plotName}
						<span class="rounded-full bg-[var(--panel)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--fg)]">
							🌱 {plotName}
						</span>
					{/if}
					<span class="rounded-full bg-[var(--panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)] capitalize">
						{tk.priority}
					</span>
				</div>
			</div>
		{/each}
		{#each activitiesForDay(selectedMobileDay) as act (act.id)}
			{@const plotName = activityPlotName(act)}
			<div
				class="flex items-start gap-2.5 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/70 p-3"
			>
				<span
					class="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-dim)] text-[var(--accent)]"
				>
					<Icon name={activityIcon[act.type] ?? 'circle-dot'} size={13} />
				</span>
				<div class="min-w-0 flex-1">
					<div class="flex items-center gap-1.5">
						<span class="truncate text-xs font-semibold text-[var(--fg)]">{activityTitle(act)}</span>
						<span class="shrink-0 rounded-full bg-[var(--accent-dim)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
							{t('tasks.loggedBadge')}
						</span>
					</div>
					{#if act.note}
						<p class="mt-0.5 line-clamp-2 text-[11px] text-[var(--muted)]">{act.note}</p>
					{/if}
					{#if plotName}
						<div class="mt-1 text-[10px] text-[var(--muted)]">🌱 {plotName}</div>
					{/if}
				</div>
			</div>
		{/each}
		{#if tasksForDay(selectedMobileDay).length === 0 && activitiesForDay(selectedMobileDay).length === 0}
			<p class="py-6 text-center text-xs text-[var(--muted)]">{t('common.noData')}</p>
		{/if}
	</div>

	<!-- Desktop Weekly / Bi-weekly Schedule Grid (md+) -->
	<div class="relative hidden overflow-x-auto md:block">
		<!-- Subtle live current-time hairline -->
		<div class="mb-2 flex items-center gap-2 text-[11px] font-semibold text-[var(--accent)]">
			<span class="h-2 w-2 rounded-full bg-[var(--accent)]"></span>
			<span>{nowLabel}</span>
			<div class="h-px flex-1 bg-[var(--accent)]/30"></div>
		</div>

		<div
			class="grid gap-2.5"
			style="grid-template-columns: repeat({Math.min(days.length, 7)}, minmax(150px, 1fr));"
		>
			{#each days as d (d.key)}
				{@const dayTasks = tasksForDay(d.key)}
				{@const dayActivities = activitiesForDay(d.key)}
				<div class="group/day flex min-h-[190px] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 p-2.5">
					<div
						class="mb-2.5 flex items-center justify-between gap-1 rounded-full px-2 py-1 text-xs font-semibold {d.isToday
							? 'bg-[var(--accent-dim)] text-[var(--accent)]'
							: 'text-[var(--muted)]'}"
					>
						<div class="flex items-center gap-1.5">
							{#if d.isToday}
								<span class="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"></span>
							{/if}
							<span>{d.label}</span>
						</div>
						{#if onAddTask || onCreate}
							<button
								type="button"
								onclick={() => handleCreate(d.key)}
								aria-label={t('tasks.add')}
								class="flex h-5 w-5 items-center justify-center rounded-full opacity-0 transition group-hover/day:opacity-100 hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]"
							>
								<Icon name="plus" size={11} />
							</button>
						{/if}
					</div>

					<div class="flex-1 space-y-2">
						{#each dayTasks as tk (tk.id)}
							{@const style = categoryStyle[tk.category] ?? categoryStyle.other}
							{@const plotName = tk.plotId ? garden.plotById[tk.plotId]?.name : undefined}
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
							<div
								class="cursor-pointer rounded-2xl border p-3 transition hover:scale-[1.01] {style.card} {tk.status ===
								'done'
									? 'opacity-55'
									: ''}"
								onclick={() => handleEdit(tk)}
							>
								<div class="flex items-start justify-between gap-1.5">
									<span class="flex h-7 w-7 items-center justify-center rounded-xl {style.iconBg}">
										<Icon name={style.icon} size={13} />
									</span>
									<button
										type="button"
										onclick={(e) => toggleDone(tk, e)}
										aria-label="Toggle task complete"
										class="flex h-5 w-5 items-center justify-center rounded-full border transition {tk.status ===
										'done'
											? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
											: 'border-[var(--border-bright)] bg-[var(--panel)] text-transparent hover:border-[var(--accent)]'}"
									>
										<Icon name="check" size={10} />
									</button>
								</div>
								<div
									class="mt-2 text-xs leading-snug font-semibold text-[var(--fg)] {tk.status === 'done'
										? 'line-through'
										: ''}"
								>
									{tk.title}
								</div>
								{#if tk.description}
									<p class="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--muted)]">
										{tk.description}
									</p>
								{/if}
								{#if plotName}
									<div class="mt-2.5">
										<span
											class="inline-flex items-center gap-1 rounded-full bg-[var(--panel)] px-2 py-0.5 text-[10px] font-semibold text-[var(--fg)]"
										>
											🌱 {plotName}
										</span>
									</div>
								{/if}
							</div>
						{/each}
						{#each dayActivities as act (act.id)}
							{@const plotName = activityPlotName(act)}
							<div
								class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/70 p-2.5"
							>
								<div class="flex items-center justify-between gap-1">
									<span
										class="flex h-5 w-5 items-center justify-center rounded-lg bg-[var(--accent-dim)] text-[var(--accent)]"
									>
										<Icon name={activityIcon[act.type] ?? 'circle-dot'} size={11} />
									</span>
									<span
										class="rounded-full bg-[var(--accent-dim)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]"
									>
										{t('tasks.loggedBadge')}
									</span>
								</div>
								<div class="mt-1.5 text-[11px] leading-snug font-semibold text-[var(--fg)]">
									{activityTitle(act)}
								</div>
								{#if act.note}
									<p class="mt-0.5 line-clamp-2 text-[10px] text-[var(--muted)]">{act.note}</p>
								{/if}
								{#if plotName}
									<div class="mt-1 text-[10px] text-[var(--muted)]">🌱 {plotName}</div>
								{/if}
							</div>
						{/each}
						{#if dayTasks.length === 0 && dayActivities.length === 0}
							<div class="flex h-24 items-center justify-center text-[11px] text-[var(--muted-2)]">
								—
							</div>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	</div>
	{/if}
</div>
