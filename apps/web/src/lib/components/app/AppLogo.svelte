<script lang="ts">
	let { size = 36, compact = false }: { size?: number; compact?: boolean } = $props();
</script>

<div class="flex items-center gap-2.5">
	<div
		class="accent-glow flex items-center justify-center rounded-xl bg-[var(--accent)]"
		style={`width: ${size}px; height: ${size}px`}
	>
		<span class="display-font font-bold text-[var(--bg)]" style={`font-size: ${size * 0.5}px`}
			>G</span
		>
	</div>
	{#if !compact}
		<div class="leading-none">
			<div class="display-font text-xl font-bold tracking-tight">GardenOS</div>
			<div class="text-muted-2 mt-0.5 text-[10px] tracking-[0.15em] uppercase">
				Farm &amp; Garden
			</div>
		</div>
	{/if}
</div>
