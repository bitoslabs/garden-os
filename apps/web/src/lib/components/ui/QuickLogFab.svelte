<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { fly, fade } from 'svelte/transition';
	import Icon from '$lib/components/Icon.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { aiAssistant } from '$lib/stores/ai-assistant.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';

	type QuickAction = 'watering' | 'harvest' | 'task';

	let menuOpen = $state(false);
	let activeModal = $state<QuickAction | null>(null);

	// Form drafts
	let taskTitle = $state('');
	let taskDue = $state(new Date().toISOString().slice(0, 10));
	let harvestQty = $state(5);
	let harvestUnit = $state<'kg' | 'g' | 'piece' | 'bunch'>('kg');
	let harvestQuality = $state<'A' | 'B' | 'C'>('A');
	let waterNote = $state('Morning watering cycle');

	const activePlanting = $derived(
		garden.state.plantings.find((p) => p.stage !== 'harvested') ?? garden.state.plantings[0]
	);
	const firstPlot = $derived(garden.state.plots[0]);
	const today = () => new Date().toISOString().slice(0, 10);

	function openAction(action: QuickAction) {
		menuOpen = false;
		activeModal = action;
	}

	function submitWatering() {
		if (activePlanting) {
			garden.addActivity({
				plantingId: activePlanting.id,
				type: 'watering',
				date: today(),
				note: waterNote.trim() || 'Watered'
			});
		} else {
			garden.addTask({
				title: waterNote.trim() || 'Water garden beds',
				status: 'done',
				priority: 'medium',
				dueAt: today(),
				plotId: firstPlot?.id,
				category: 'irrigation'
			});
		}
		ui.success('Watering logged');
		activeModal = null;
	}

	function submitHarvest() {
		if (!activePlanting) {
			ui.toast({ title: 'Create a planting first to log a harvest' });
			activeModal = null;
			return;
		}
		garden.addHarvest({
			plantingId: activePlanting.id,
			cropId: activePlanting.cropId,
			plotId: activePlanting.plotId,
			quantity: Math.max(0.1, Number(harvestQty) || 1),
			unit: harvestUnit,
			quality: harvestQuality,
			harvestedAt: today(),
			notes: 'Quick-logged from field'
		});
		ui.success(`Harvest logged (${harvestQty} ${harvestUnit})`);
		activeModal = null;
	}

	function submitTask() {
		const title = taskTitle.trim();
		if (!title) return;
		garden.addTask({
			title,
			status: 'todo',
			priority: 'medium',
			dueAt: taskDue || today(),
			plotId: firstPlot?.id,
			category: 'maintenance'
		});
		taskTitle = '';
		ui.success('Task added');
		activeModal = null;
	}

	const aiEnabled = $derived(settings.value.ai.enabled);
	const onAiPage = $derived(page.url.pathname === '/ai' || page.url.pathname.startsWith('/ai/'));
</script>

<!-- Unified Floating Liquid Glass Dock: [ + | ✦ Ask AI ] -->
{#if !aiAssistant.open}
	<div
		class="fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2 sm:right-5 lg:right-6 lg:bottom-6"
	>
		{#if menuOpen}
			<div
				transition:fly={{ y: 10, duration: 150 }}
				class="bento-card flex w-48 flex-col gap-1 rounded-2xl p-1.5"
			>
				<button
					type="button"
					onclick={() => openAction('watering')}
					class="hover:bg-surface-2 flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition"
				>
					<Icon name="droplets" size={14} class="text-sky-400" />
					<span>Log Watering</span>
				</button>
				<button
					type="button"
					onclick={() => openAction('harvest')}
					class="hover:bg-surface-2 flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition"
				>
					<Icon name="shopping-basket" size={14} class="text-emerald-400" />
					<span>Log Harvest</span>
				</button>
				<button
					type="button"
					onclick={() => openAction('task')}
					class="hover:bg-surface-2 flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition"
				>
					<Icon name="check-square" size={14} class="text-amber-400" />
					<span>Add Task</span>
				</button>
				<button
					type="button"
					onclick={() => {
						menuOpen = false;
						void goto('/marketplace');
					}}
					class="hover:bg-surface-2 flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition"
				>
					<Icon name="store" size={14} class="text-accent" />
					<span>Quick POS Sale</span>
				</button>
			</div>
		{/if}

		<div class="bento-card flex h-11 items-center gap-0.5 rounded-full p-1">
			<button
				type="button"
				onclick={() => (menuOpen = !menuOpen)}
				aria-label="Quick field log"
				title="Quick Field Log"
				class="flex h-9 w-9 items-center justify-center rounded-full text-[var(--fg)] transition hover:bg-[var(--surface-2)] hover:text-[var(--accent)]"
			>
				<Icon name={menuOpen ? 'x' : 'plus'} size={17} />
			</button>

			{#if aiEnabled && !onAiPage}
				<span class="mx-0.5 h-5 w-px bg-[var(--border)]"></span>
				<button
					type="button"
					onclick={() => {
						menuOpen = false;
						aiAssistant.toggleDrawer(true);
					}}
					aria-label={t('ai.copilotTitle')}
					class="group flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[var(--fg)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]"
				>
					<Icon
						name="sparkles"
						size={14}
						class="text-accent group-hover:text-[var(--accent-contrast)]"
					/>
					<span>{t('ai.askAi')}</span>
				</button>
			{/if}
		</div>
	</div>
{/if}

<!-- Compact Quick-Log Modal -->
{#if activeModal}
	<div
		transition:fade={{ duration: 120 }}
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
	>
		<div
			class="border-app w-full max-w-sm space-y-4 rounded-2xl border bg-[var(--bg)] p-5 shadow-2xl"
		>
			<div class="flex items-center justify-between">
				<h3 class="text-sm font-semibold">
					{activeModal === 'watering'
						? 'Quick Log Watering'
						: activeModal === 'harvest'
							? 'Quick Log Harvest'
							: 'Quick Add Task'}
				</h3>
				<button
					type="button"
					onclick={() => (activeModal = null)}
					class="text-muted hover:text-fg rounded-lg p-1"
				>
					<Icon name="x" size={16} />
				</button>
			</div>

			{#if activeModal === 'watering'}
				<label class="block space-y-1">
					<span class="text-muted text-xs">Watering note</span>
					<input
						type="text"
						bind:value={waterNote}
						class="input-glass w-full rounded-xl px-3 py-2 text-sm"
					/>
				</label>
				<button
					type="button"
					onclick={submitWatering}
					class="btn-accent w-full rounded-xl py-2.5 text-sm font-semibold"
				>
					Save Watering Log
				</button>
			{:else if activeModal === 'harvest'}
				<div class="grid grid-cols-3 gap-2">
					<label class="col-span-2 block space-y-1">
						<span class="text-muted text-xs">Quantity</span>
						<input
							type="number"
							min="0.1"
							step="0.5"
							bind:value={harvestQty}
							class="input-glass w-full rounded-xl px-3 py-2 text-sm"
						/>
					</label>
					<label class="block space-y-1">
						<span class="text-muted text-xs">Unit</span>
						<select
							bind:value={harvestUnit}
							class="input-glass w-full rounded-xl px-2.5 py-2 text-sm"
						>
							<option value="kg">kg</option>
							<option value="g">g</option>
							<option value="bunch">bunch</option>
							<option value="piece">piece</option>
						</select>
					</label>
				</div>
				<div class="flex gap-2">
					{#each ['A', 'B', 'C'] as g (g)}
						<button
							type="button"
							onclick={() => (harvestQuality = g as 'A' | 'B' | 'C')}
							class="flex-1 rounded-xl border py-2 text-xs font-semibold transition {harvestQuality ===
							g
								? 'border-accent bg-accent-dim text-accent'
								: 'border-app bg-surface text-muted'}"
						>
							Grade {g}
						</button>
					{/each}
				</div>
				<button
					type="button"
					onclick={submitHarvest}
					class="btn-accent w-full rounded-xl py-2.5 text-sm font-semibold"
				>
					Save Harvest
				</button>
			{:else}
				<label class="block space-y-1">
					<span class="text-muted text-xs">Task title</span>
					<input
						type="text"
						bind:value={taskTitle}
						placeholder="e.g. Check drip lines on Plot 2"
						class="input-glass w-full rounded-xl px-3 py-2 text-sm"
					/>
				</label>
				<label class="block space-y-1">
					<span class="text-muted text-xs">Due date</span>
					<input
						type="date"
						bind:value={taskDue}
						class="input-glass w-full rounded-xl px-3 py-2 text-sm"
					/>
				</label>
				<button
					type="button"
					onclick={submitTask}
					disabled={!taskTitle.trim()}
					class="btn-accent w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-40"
				>
					Add Task
				</button>
			{/if}
		</div>
	</div>
{/if}
