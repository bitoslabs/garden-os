<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { ui, type Toast } from '$lib/stores/ui.svelte';

	type Variant = NonNullable<Toast['variant']>;

	const VARIANTS: Record<Variant, { icon: string; color: string }> = {
		default: { icon: 'bell', color: 'var(--accent)' },
		success: { icon: 'check-circle-2', color: 'var(--positive)' },
		error: { icon: 'x-circle', color: 'var(--negative)' },
		warning: { icon: 'alert-triangle', color: 'var(--warning)' },
		info: { icon: 'info', color: 'var(--info)' }
	};

	const variantOf = (toast: Toast) => VARIANTS[toast.variant ?? 'default'] ?? VARIANTS.default;
</script>

<div
	class="pointer-events-none fixed inset-x-4 bottom-4 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:w-full sm:max-w-sm"
	aria-live="polite"
	aria-atomic="false"
>
	{#each ui.toasts as toast (toast.id)}
		{@const v = variantOf(toast)}
		<div
			class="glass fade-up motion-fast pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-2xl p-3.5 pl-4"
			style={`--toast-color: ${v.color}`}
			role="alert"
		>
			<span class="absolute inset-y-0 left-0 w-1 bg-[var(--toast-color)]" aria-hidden="true"></span>

			<div
				class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
				style="background: color-mix(in srgb, var(--toast-color) 14%, transparent); border-color: color-mix(in srgb, var(--toast-color) 28%, transparent); color: var(--toast-color)"
			>
				<Icon name={toast.icon ?? v.icon} size={16} />
			</div>

			<div class="min-w-0 flex-1">
				{#if toast.title}
					<div class="text-fg text-sm leading-snug font-semibold">{toast.title}</div>
				{/if}
				{#if toast.description}
					<div class="text-muted mt-0.5 text-xs leading-relaxed">{toast.description}</div>
				{/if}
			</div>

			<button
				type="button"
				class="text-muted-2 hover:bg-surface-2 hover:text-fg -m-1 shrink-0 rounded-md p-1 transition-colors"
				aria-label="Dismiss"
				onclick={() => ui.dismiss(toast.id)}
			>
				<Icon name="x" size={14} />
			</button>

			{#if toast.timeout && toast.timeout > 0}
				<span
					class="toast-progress"
					style={`--toast-duration: ${toast.timeout}ms; background: var(--toast-color)`}
					aria-hidden="true"
				></span>
			{/if}
		</div>
	{/each}
</div>

<style>
	.toast-progress {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		height: 2px;
		transform-origin: left;
		opacity: 0.45;
		animation: toast-progress var(--toast-duration) linear forwards;
	}

	@keyframes toast-progress {
		from {
			transform: scaleX(1);
		}
		to {
			transform: scaleX(0);
		}
	}
</style>
