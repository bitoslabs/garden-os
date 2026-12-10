<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	export type AiSparkleMarkState = 'idle' | 'thinking' | 'streaming';

	let {
		size = 28,
		state = 'idle',
		class: className = ''
	}: {
		size?: number;
		state?: AiSparkleMarkState;
		class?: string;
	} = $props();

	const active = $derived(state !== 'idle');
	const radius = $derived(Math.round(size * 0.28));
</script>

<span
	class="ai-sparkle-mark {active ? 'ai-sparkle-mark--active' : ''} {state === 'streaming'
		? 'ai-sparkle-mark--streaming'
		: ''} {className}"
	style={`--mark-size:${size}px; width:${size}px; height:${size}px; border-radius:${radius}px;`}
	aria-hidden="true"
>
	<span class="ai-sparkle-mark__halo"></span>
	<span class="ai-sparkle-mark__ring"></span>
	<span class="ai-sparkle-mark__orbit"><span class="ai-sparkle-mark__dot"></span></span>
	<span class="ai-sparkle-mark__glyph">
		<Icon name="sparkles" size={Math.round(size * 0.56)} />
	</span>
</span>

<style>
	.ai-sparkle-mark {
		position: relative;
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		background: var(--accent-dim);
		border: 1px solid color-mix(in srgb, var(--accent) 32%, transparent);
		color: var(--accent);
		isolation: isolate;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
	}

	.ai-sparkle-mark__glyph {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 0;
		transform: translateZ(0);
	}

	.ai-sparkle-mark__halo,
	.ai-sparkle-mark__ring,
	.ai-sparkle-mark__orbit {
		position: absolute;
		pointer-events: none;
		opacity: 0;
	}

	.ai-sparkle-mark__halo {
		inset: -45%;
		z-index: -1;
		border-radius: 50%;
		background: radial-gradient(circle, var(--accent-glow) 0%, transparent 68%);
	}

	.ai-sparkle-mark__ring {
		inset: -3px;
		border-radius: calc(var(--mark-size) * 0.28 + 3px);
		background: conic-gradient(
			from 0deg,
			transparent 0deg,
			var(--accent) 110deg,
			transparent 210deg
		);
		-webkit-mask: radial-gradient(
			farthest-side,
			transparent calc(100% - 2px),
			#000 calc(100% - 1px)
		);
		mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px));
	}

	.ai-sparkle-mark__orbit {
		inset: -4px;
		border-radius: 50%;
	}

	.ai-sparkle-mark__dot {
		position: absolute;
		top: 0;
		left: 50%;
		width: max(3px, calc(var(--mark-size) * 0.09));
		height: max(3px, calc(var(--mark-size) * 0.09));
		margin-left: calc(max(3px, calc(var(--mark-size) * 0.09)) / -2);
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 6px var(--accent-glow);
	}

	.ai-sparkle-mark--active {
		animation: ai-sparkle-glow 1.9s ease-in-out infinite;
	}

	.ai-sparkle-mark--active .ai-sparkle-mark__halo {
		opacity: 1;
		animation: ai-sparkle-breathe 1.9s ease-in-out infinite;
	}

	.ai-sparkle-mark--active .ai-sparkle-mark__ring {
		opacity: 1;
		animation: ai-sparkle-spin 2.6s linear infinite;
	}

	.ai-sparkle-mark--active .ai-sparkle-mark__orbit {
		opacity: 1;
		animation: ai-sparkle-spin 1.9s linear infinite;
	}

	.ai-sparkle-mark--streaming .ai-sparkle-mark__ring {
		animation-duration: 1.6s;
	}

	.ai-sparkle-mark--streaming .ai-sparkle-mark__orbit {
		animation-duration: 1.1s;
	}

	.ai-sparkle-mark--active .ai-sparkle-mark__glyph {
		animation: ai-sparkle-pulse 1.9s ease-in-out infinite;
	}

	@keyframes ai-sparkle-glow {
		0%,
		100% {
			box-shadow:
				0 1px 3px rgba(0, 0, 0, 0.08),
				0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent);
		}
		50% {
			box-shadow:
				0 1px 3px rgba(0, 0, 0, 0.08),
				0 0 16px 1px var(--accent-glow);
		}
	}

	@keyframes ai-sparkle-breathe {
		0%,
		100% {
			transform: scale(0.92);
			opacity: 0.45;
		}
		50% {
			transform: scale(1.12);
			opacity: 0.85;
		}
	}

	@keyframes ai-sparkle-pulse {
		0%,
		100% {
			transform: scale(1) rotate(0deg);
		}
		50% {
			transform: scale(0.86) rotate(-8deg);
		}
	}

	@keyframes ai-sparkle-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
