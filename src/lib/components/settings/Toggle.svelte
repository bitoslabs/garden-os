<script lang="ts">
	let {
		checked = $bindable(false),
		onToggle,
		ariaLabel = 'Toggle'
	}: {
		checked?: boolean;
		onToggle?: (next: boolean) => void;
		ariaLabel?: string;
	} = $props();

	function toggle() {
		checked = !checked;
		onToggle?.(checked);
	}
</script>

<button
	role="switch"
	aria-checked={checked}
	aria-label={ariaLabel}
	class="relative h-5 w-9 shrink-0 rounded-full transition {checked
		? 'bg-[var(--accent)]'
		: 'bg-surface-3'}"
	onclick={toggle}
>
	<span
		class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all {checked
			? 'left-[18px]'
			: 'left-0.5'}"
	></span>
</button>
