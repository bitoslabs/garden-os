<script lang="ts">
	import { nanoid } from '$lib/utils/nanoid';

	/** Two-series area+line chart (income vs expense). */
	let {
		income,
		expense,
		labels,
		height = 260
	}: {
		income: number[];
		expense: number[];
		labels: string[];
		height?: number;
	} = $props();

	const W = 800;
	const PAD = 24;
	const gradInc = nanoid();
	const gradExp = nanoid();

	const max = $derived(Math.max(1, ...income, ...expense) * 1.15);

	function toPath(values: number[], h: number, smooth = true): string {
		const n = values.length;
		if (!n) return '';
		const step = (W - PAD * 2) / (n - 1 || 1);
		const pts = values.map((v, i) => {
			const x = PAD + i * step;
			const y = h - PAD - (v / max) * (h - PAD * 2);
			return [x, y] as const;
		});
		if (!smooth) {
			return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
		}
		let d = `M${pts[0][0]},${pts[0][1]}`;
		for (let i = 0; i < pts.length - 1; i++) {
			const p0 = pts[i - 1] || pts[i];
			const p1 = pts[i];
			const p2 = pts[i + 1];
			const p3 = pts[i + 2] || p2;
			const c1x = p1[0] + (p2[0] - p0[0]) / 6;
			const c1y = p1[1] + (p2[1] - p0[1]) / 6;
			const c2x = p2[0] - (p3[0] - p1[0]) / 6;
			const c2y = p2[1] - (p3[1] - p1[1]) / 6;
			d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
		}
		return d;
	}

	const incomeLine = $derived(toPath(income, height));
	const expenseLine = $derived(toPath(expense, height));
	const incomeArea = $derived(
		`${incomeLine} L${W - PAD},${height - PAD} L${PAD},${height - PAD} Z`
	);
	const expenseArea = $derived(
		`${expenseLine} L${W - PAD},${height - PAD} L${PAD},${height - PAD} Z`
	);
	const lastIncomePoint = $derived.by(() => {
		const n = income.length;
		const step = (W - PAD * 2) / (n - 1 || 1);
		const x = PAD + (n - 1) * step;
		const y = height - PAD - (income[n - 1] / max) * (height - PAD * 2);
		return { x, y };
	});
</script>

<div class="relative" style={`height: ${height}px`}>
	<svg class="h-full w-full" viewBox={`0 0 800 ${height}`} preserveAspectRatio="none">
		<g>
			<line x1="0" y1="50" x2="800" y2="50" stroke="var(--border)" />
			<line x1="0" y1="100" x2="800" y2="100" stroke="var(--border)" />
			<line x1="0" y1="150" x2="800" y2="150" stroke="var(--border)" />
			<line x1="0" y1="200" x2="800" y2="200" stroke="var(--border)" />
		</g>
		<defs>
			<linearGradient id={gradInc} x1="0" y1="0" x2="0" y2="1">
				<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.35" />
				<stop offset="100%" stop-color="var(--accent)" stop-opacity="0" />
			</linearGradient>
			<linearGradient id={gradExp} x1="0" y1="0" x2="0" y2="1">
				<stop offset="0%" stop-color="var(--negative)" stop-opacity="0.18" />
				<stop offset="100%" stop-color="var(--negative)" stop-opacity="0" />
			</linearGradient>
		</defs>

		<path d={expenseArea} fill={`url(#${gradExp})`} />
		<path
			d={expenseLine}
			stroke="var(--negative)"
			stroke-width="2"
			fill="none"
			stroke-linecap="round"
			opacity="0.6"
		/>

		<path d={incomeArea} fill={`url(#${gradInc})`} />
		<path
			d={incomeLine}
			stroke="var(--accent)"
			stroke-width="2.5"
			fill="none"
			stroke-linecap="round"
			stroke-linejoin="round"
			class="chart-path"
		/>
		<circle
			cx={lastIncomePoint.x}
			cy={lastIncomePoint.y}
			r="4.5"
			fill="var(--accent)"
			stroke="var(--bg)"
			stroke-width="2"
		/>
	</svg>
	<div
		class="text-muted-2 absolute right-0 -bottom-1 left-0 flex justify-between px-1 text-[10px] font-medium"
	>
		{#each labels as l (l)}
			<span>{l}</span>
		{/each}
	</div>
</div>

<style>
	.chart-path {
		stroke-dasharray: 2000;
		stroke-dashoffset: 2000;
		animation: drawLine 2s ease-out 0.3s forwards;
	}
	@keyframes drawLine {
		to {
			stroke-dashoffset: 0;
		}
	}
</style>
