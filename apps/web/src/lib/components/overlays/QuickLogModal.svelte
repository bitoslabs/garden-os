<script lang="ts">
	import Modal from './Modal.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import type { Task, TaskPriority, Unit, MaintenanceType, ActivityType } from '$lib/types/garden';
	import { cn } from '$lib/utils';

	let {
		open = $bindable(false),
		initialDueDate = ''
	}: { open?: boolean; initialDueDate?: string } = $props();

	type LogType = 'task' | 'expense' | 'income' | 'harvest' | 'maintenance' | 'activity';
	let type = $state<LogType>('task');

	const readyPlantings = $derived(garden.state.plantings.filter((p) => p.stage === 'ready'));
	const activePlantings = $derived(garden.state.plantings.filter((p) => p.stage !== 'harvested'));
	const hasAssets = $derived(garden.state.assets.length > 0);

	const types = $derived([
		{ key: 'task' as const, label: 'Task', icon: 'list-checks', available: true },
		{ key: 'expense' as const, label: 'Expense', icon: 'arrow-up-right', available: true },
		{ key: 'income' as const, label: 'Income', icon: 'arrow-down-left', available: true },
		{
			key: 'harvest' as const,
			label: 'Harvest',
			icon: 'shopping-basket',
			available: readyPlantings.length > 0
		},
		{
			key: 'activity' as const,
			label: 'Activity',
			icon: 'droplets',
			available: activePlantings.length > 0
		},
		{ key: 'maintenance' as const, label: 'Maintenance', icon: 'wrench', available: hasAssets }
	]);

	let taskForm = $state<{
		title: string;
		category: Task['category'];
		priority: TaskPriority;
		dueAt: string;
		plotId: string;
	}>({
		title: '',
		category: 'maintenance',
		priority: 'medium',
		dueAt: '',
		plotId: ''
	});
	let finForm = $state({ amount: 0, category: 'inputs', description: '', date: today() });
	let harvForm = $state<{
		plantingId: string;
		quantity: number;
		unit: Unit;
		quality: 'A' | 'B' | 'C';
	}>({
		plantingId: '',
		quantity: 1,
		unit: 'kg',
		quality: 'A'
	});
	let maintForm = $state<{
		assetId: string;
		type: MaintenanceType;
		description: string;
		date: string;
		cost: number;
		performedBy: string;
	}>({
		assetId: '',
		type: 'routine',
		description: '',
		date: today(),
		cost: 0,
		performedBy: ''
	});
	let actForm = $state<{
		plantingId: string;
		type: ActivityType;
		date: string;
		note: string;
		inputId: string;
		inputQty: number;
		scheduleFollowUp: boolean;
		followUpDate: string;
	}>({
		plantingId: '',
		type: 'watering',
		date: today(),
		note: '',
		inputId: '',
		inputQty: 0,
		scheduleFollowUp: false,
		followUpDate: addDaysIso(today(), 3)
	});

	const usesInput = $derived(actForm.type === 'fertilizing' || actForm.type === 'pest_treatment');

	function today(): string {
		return new Date().toISOString().slice(0, 10);
	}

	function addDaysIso(baseDate: string, days: number): string {
		const d = new Date(baseDate || today());
		d.setDate(d.getDate() + days);
		return d.toISOString().slice(0, 10);
	}

	function activityToTaskCategory(
		actType: ActivityType
	): 'planting' | 'irrigation' | 'pest' | 'other' {
		if (actType === 'watering') return 'irrigation';
		if (actType === 'pest_treatment') return 'pest';
		if (actType === 'fertilizing' || actType === 'weeding' || actType === 'pruning')
			return 'planting';
		return 'other';
	}

	function reset() {
		taskForm = {
			title: '',
			category: 'maintenance',
			priority: 'medium',
			dueAt: initialDueDate || '',
			plotId: ''
		};
		finForm = { amount: 0, category: 'inputs', description: '', date: today() };
		harvForm = { plantingId: readyPlantings[0]?.id ?? '', quantity: 1, unit: 'kg', quality: 'A' };
		maintForm = {
			assetId: garden.state.assets[0]?.id ?? '',
			type: 'routine',
			description: '',
			date: today(),
			cost: 0,
			performedBy: ''
		};
		actForm = {
			plantingId: activePlantings[0]?.id ?? '',
			type: 'watering',
			date: today(),
			note: '',
			inputId: '',
			inputQty: 0,
			scheduleFollowUp: false,
			followUpDate: addDaysIso(today(), 3)
		};
		type = 'task';
	}

	$effect(() => {
		if (open) reset();
	});

	function selectType(key: LogType) {
		if (types.find((x) => x.key === key)?.available) type = key;
	}

	function submit() {
		switch (type) {
			case 'task': {
				if (!taskForm.title.trim()) return;
				garden.addTask({
					title: taskForm.title,
					status: 'todo',
					priority: taskForm.priority,
					category: taskForm.category,
					plotId: taskForm.plotId || undefined,
					dueAt: taskForm.dueAt ? new Date(taskForm.dueAt).toISOString() : undefined
				});
				break;
			}
			case 'expense':
			case 'income': {
				if (!finForm.amount) return;
				garden.addFinance({
					type,
					category: finForm.category,
					amount: finForm.amount,
					currency: settings.state.locale.currency,
					description: finForm.description || undefined,
					date: new Date(finForm.date).toISOString()
				});
				break;
			}
			case 'harvest': {
				const p = garden.state.plantings.find((x) => x.id === harvForm.plantingId);
				if (!p) return;
				garden.addHarvest({
					plantingId: p.id,
					cropId: p.cropId,
					plotId: p.plotId,
					quantity: harvForm.quantity,
					unit: harvForm.unit,
					quality: harvForm.quality,
					harvestedAt: new Date().toISOString()
				});
				garden.setPlantingStage(p.id, 'harvested');
				break;
			}
			case 'maintenance': {
				if (!maintForm.assetId || !maintForm.description.trim()) return;
				garden.addMaintenanceLog({
					assetId: maintForm.assetId,
					type: maintForm.type,
					description: maintForm.description,
					date: new Date(maintForm.date).toISOString(),
					cost: maintForm.cost || undefined,
					performedBy: maintForm.performedBy || undefined
				});
				break;
			}
			case 'activity': {
				if (!actForm.plantingId) return;
				const item =
					usesInput && actForm.inputId
						? garden.state.inventory.find((i) => i.id === actForm.inputId)
						: undefined;
				garden.addActivity({
					plantingId: actForm.plantingId,
					type: actForm.type,
					date: new Date(actForm.date).toISOString(),
					note: actForm.note || undefined,
					inputId: usesInput && actForm.inputId ? actForm.inputId : undefined,
					inputQty:
						usesInput && actForm.inputId && actForm.inputQty > 0 ? actForm.inputQty : undefined,
					inputUnit: item?.unit
				});
				if (actForm.scheduleFollowUp && actForm.followUpDate) {
					const planting = garden.state.plantings.find((p) => p.id === actForm.plantingId);
					const crop = planting ? garden.cropById[planting.cropId] : undefined;
					const typeLabel = t('enums.activityType.' + actForm.type);
					garden.addTask({
						title: crop ? `${crop.name} · ${typeLabel}` : typeLabel,
						description: actForm.note || undefined,
						status: 'todo',
						priority: 'medium',
						category: activityToTaskCategory(actForm.type),
						plotId: planting?.plotId,
						dueAt: new Date(actForm.followUpDate).toISOString()
					});
				}
				break;
			}
		}
		ui.success(t('crud.created'));
		open = false;
	}
</script>

<Modal bind:open title={t('dashboard.quickLog')}>
	<p class="text-muted mb-3 text-xs">{t('dashboard.quickLogHint')}</p>

	<div class="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
		{#each types as tp (tp.key)}
			<button
				type="button"
				disabled={!tp.available}
				title={tp.available ? tp.label : 'Nothing available yet'}
				class={cn(
					'flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition',
					type === tp.key
						? 'border-accent bg-accent-dim text-fg'
						: tp.available
							? 'border-app text-muted hover:text-fg hover:bg-surface-2'
							: 'border-app text-muted-2 cursor-not-allowed opacity-50'
				)}
				onclick={() => selectType(tp.key)}
			>
				<Icon name={tp.icon} size={16} />
				<span class="text-[11px] leading-tight font-medium">{tp.label}</span>
			</button>
		{/each}
	</div>

	{#if type === 'task'}
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Title</span>
				<input
					bind:value={taskForm.title}
					placeholder="Task title"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"
				/>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Category</span>
					<select
						bind:value={taskForm.category}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					>
						{#each ['planting', 'irrigation', 'harvest', 'pest', 'maintenance', 'other'] as c (c)}
							<option value={c}>{c}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Priority</span>
					<select
						bind:value={taskForm.priority}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					>
						{#each ['low', 'medium', 'high'] as p (p)}
							<option value={p}>{p}</option>
						{/each}
					</select>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('tasks.dueDate')}</span>
					<input
						bind:value={taskForm.dueAt}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('plantings.plot')}</span>
					<select
						bind:value={taskForm.plotId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					>
						<option value="">—</option>
						{#each garden.state.plots as pl (pl.id)}
							<option value={pl.id}>{pl.name}</option>
						{/each}
					</select>
				</label>
			</div>
		</div>
	{:else if type === 'expense' || type === 'income'}
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('finance.category')}</span>
					<select
						bind:value={finForm.category}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					>
						{#each ['sale', 'inputs', 'labor', 'equipment', 'seed', 'other'] as c (c)}
							<option value={c}>{t('finance.cats.' + c)}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">{t('finance.amount')}</span>
					<input
						bind:value={finForm.amount}
						type="number"
						step="0.01"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">{t('common.date')}</span>
				<input
					bind:value={finForm.date}
					type="date"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"
				/>
			</label>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Description</span>
				<input
					bind:value={finForm.description}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"
				/>
			</label>
		</div>
	{:else if type === 'harvest'}
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Ready planting</span>
				<select
					bind:value={harvForm.plantingId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"
				>
					{#each readyPlantings as p (p.id)}
						<option value={p.id}
							>{garden.cropById[p.cropId]?.name ?? '—'} · {garden.plotById[p.plotId]?.name ??
								''}</option
						>
					{/each}
				</select>
			</label>
			<div class="grid grid-cols-3 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Quantity</span>
					<input
						bind:value={harvForm.quantity}
						type="number"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Unit</span>
					<select bind:value={harvForm.unit} class="input-glass mt-1 w-full rounded-lg px-3 py-2">
						{#each ['kg', 'g', 'piece', 'bunch'] as u (u)}
							<option value={u}>{u}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Grade</span>
					<select
						bind:value={harvForm.quality}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					>
						{#each ['A', 'B', 'C'] as q (q)}
							<option value={q}>{q}</option>
						{/each}
					</select>
				</label>
			</div>
		</div>
	{:else if type === 'maintenance'}
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Asset</span>
					<select
						bind:value={maintForm.assetId}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					>
						{#each garden.state.assets as a (a.id)}
							<option value={a.id}>{a.name}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Type</span>
					<select bind:value={maintForm.type} class="input-glass mt-1 w-full rounded-lg px-3 py-2">
						{#each ['routine', 'repair', 'inspection', 'upgrade'] as mt (mt)}
							<option value={mt}>{mt}</option>
						{/each}
					</select>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Description</span>
				<textarea
					bind:value={maintForm.description}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"></textarea>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Cost</span>
					<input
						bind:value={maintForm.cost}
						type="number"
						step="0.5"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					/>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Performed by</span>
					<input
						bind:value={maintForm.performedBy}
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					/>
				</label>
			</div>
		</div>
	{:else if type === 'activity'}
		<div class="space-y-4">
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Planting</span>
				<select
					bind:value={actForm.plantingId}
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"
				>
					{#each activePlantings as p (p.id)}
						<option value={p.id}
							>{garden.cropById[p.cropId]?.name ?? '—'} · {garden.plotById[p.plotId]?.name ??
								''}</option
						>
					{/each}
				</select>
			</label>
			<div class="grid grid-cols-2 gap-4">
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Type</span>
					<select bind:value={actForm.type} class="input-glass mt-1 w-full rounded-lg px-3 py-2">
						{#each ['watering', 'fertilizing', 'pest_treatment', 'weeding', 'pruning', 'observation', 'other'] as at (at)}
							<option value={at}>{at.replace('_', ' ')}</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-muted text-xs tracking-wider uppercase">Date</span>
					<input
						bind:value={actForm.date}
						type="date"
						class="input-glass mt-1 w-full rounded-lg px-3 py-2"
					/>
				</label>
			</div>
			<label class="block">
				<span class="text-muted text-xs tracking-wider uppercase">Notes</span>
				<textarea
					bind:value={actForm.note}
					rows="2"
					class="input-glass mt-1 w-full rounded-lg px-3 py-2"></textarea>
			</label>
			{#if usesInput}
				<div class="grid grid-cols-2 gap-4">
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">Input used</span>
						<select
							bind:value={actForm.inputId}
							class="input-glass mt-1 w-full rounded-lg px-3 py-2"
						>
							<option value="">None</option>
							{#each garden.state.inventory as i (i.id)}
								<option value={i.id}>{i.name}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-muted text-xs tracking-wider uppercase">Qty used</span>
						<input
							bind:value={actForm.inputQty}
							type="number"
							step="0.1"
							class="input-glass mt-1 w-full rounded-lg px-3 py-2"
						/>
					</label>
				</div>
			{/if}
			<div class="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
				<label class="flex cursor-pointer items-center justify-between gap-2">
					<span class="flex items-center gap-2 text-xs font-semibold text-[var(--fg)]">
						<Icon name="calendar-plus" size={14} class="text-accent" />
						{t('plantings.scheduleFollowUp')}
					</span>
					<input
						type="checkbox"
						bind:checked={actForm.scheduleFollowUp}
						class="h-4 w-4 accent-[var(--accent)]"
					/>
				</label>
				{#if actForm.scheduleFollowUp}
					<div class="mt-3 flex flex-wrap items-center gap-2">
						{#each [3, 7, 14] as d (d)}
							<button
								type="button"
								onclick={() => (actForm.followUpDate = addDaysIso(actForm.date, d))}
								class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition {actForm.followUpDate ===
								addDaysIso(actForm.date, d)
									? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
									: 'border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--fg)]'}"
							>
								+{d}d
							</button>
						{/each}
						<input
							type="date"
							bind:value={actForm.followUpDate}
							class="input-glass ml-auto rounded-lg px-2.5 py-1 text-xs"
						/>
					</div>
				{/if}
			</div>
		</div>
	{/if}

	{#snippet footer()}
		<div class="flex w-full justify-end gap-2">
			<button class="btn-ghost rounded-lg px-4 py-2 text-sm" onclick={() => (open = false)}
				>Cancel</button
			>
			<button
				class="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
				onclick={submit}
			>
				<Icon name="plus" size={12} />Save
			</button>
		</div>
	{/snippet}
</Modal>
