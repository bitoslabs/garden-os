<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { aiAssistant } from '$lib/stores/ai-assistant.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { chatTime, fullTime } from '$lib/utils/format';
	import { t } from '$lib/utils/i18n.svelte';
	import type { AiArtifact, AiChartDatum } from '$lib/utils/ai-artifacts';

	let { artifact }: { artifact: AiArtifact } = $props();

	const lang = $derived(settings.value.locale.lang);

	const CHART_PALETTE = ['var(--accent)', '#38bdf8', '#a78bfa', '#fbbf24', '#34d399', '#f87171'];

	const kindLabel = $derived(
		artifact.kind === 'chart'
			? t('ai.artifactChart')
			: artifact.kind === 'table'
				? t('ai.artifactTable')
				: t('ai.artifactProposal')
	);

	const kindIcon = $derived(
		artifact.kind === 'chart' ? 'bar-chart-3' : artifact.kind === 'table' ? 'table' : 'sparkles'
	);

	function formatValue(value: number, unit?: string): string {
		const num = Number.isInteger(value) ? String(value) : value.toFixed(1);
		return unit ? `${num} ${unit}` : num;
	}

	function plain(text: string): string {
		return text
			.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
			.replace(/\*\*([^*]+)\*\*/g, '$1')
			.replace(/\*([^*]+)\*/g, '$1')
			.replace(/`([^`]+)`/g, '$1');
	}

	function linePoints(data: AiChartDatum[]) {
		const w = 260;
		const h = 92;
		const padX = 16;
		const padY = 12;
		const maxVal = Math.max(...data.map((d) => d.value), 1);
		const stepX = data.length > 1 ? (w - padX * 2) / (data.length - 1) : 0;
		return data.map((d, idx) => ({
			x: data.length === 1 ? w / 2 : padX + idx * stepX,
			y: h - padY - (Math.max(0, d.value) / maxVal) * (h - padY * 2),
			label: d.label,
			value: d.value
		}));
	}

	function donutSegments(data: AiChartDatum[]) {
		const total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0) || 1;
		const r = 34;
		const circ = 2 * Math.PI * r;
		let offset = 0;
		return data.map((d, idx) => {
			const frac = Math.max(0, d.value) / total;
			const len = frac * circ;
			const seg = {
				label: d.label,
				value: d.value,
				pct: Math.round(frac * 100),
				color: d.color ?? CHART_PALETTE[idx % CHART_PALETTE.length],
				dashArray: `${len} ${circ - len}`,
				dashOffset: -offset
			};
			offset += len;
			return seg;
		});
	}

	function jumpToMessage() {
		const el = document.getElementById(`ai-msg-${artifact.messageId}`);
		el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
	}
</script>

<article class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
	<div class="mb-2 flex items-center justify-between gap-2">
		<span
			class="text-muted inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider uppercase"
		>
			<Icon name={kindIcon} size={11} class="text-[var(--accent)]" />
			{kindLabel}
		</span>
		<div class="flex items-center gap-1">
			<span class="text-muted text-[10px]" title={fullTime(artifact.createdAt, lang)}>
				{chatTime(artifact.createdAt, lang)}
			</span>
			<button
				type="button"
				onclick={jumpToMessage}
				title={t('ai.jumpToMessage')}
				aria-label={t('ai.jumpToMessage')}
				class="text-muted hover:text-fg rounded-md p-1 transition hover:bg-[var(--surface-2)]"
			>
				<Icon name="corner-down-right" size={12} />
			</button>
		</div>
	</div>

	{#if artifact.kind === 'chart'}
		{#if artifact.title}
			<div class="mb-2 text-xs font-semibold text-[var(--fg)]">{plain(artifact.title)}</div>
		{/if}

		{#if artifact.chartType === 'bar'}
			{@const maxVal = Math.max(...artifact.data.map((d) => d.value), 1)}
			<div class="space-y-1.5">
				{#each artifact.data as d, di (di)}
					{@const pct = Math.max(2, Math.round((Math.max(0, d.value) / maxVal) * 100))}
					{@const color = d.color ?? CHART_PALETTE[di % CHART_PALETTE.length]}
					<div>
						<div class="mb-0.5 flex items-center justify-between text-[11px]">
							<span class="truncate text-[var(--fg)]/90">{plain(d.label)}</span>
							<span class="font-mono font-semibold text-[var(--fg)]">
								{formatValue(d.value, artifact.unit)}
							</span>
						</div>
						<div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
							<div
								class="h-full rounded-full"
								style={`width: ${pct}%; background-color: ${color};`}
							></div>
						</div>
					</div>
				{/each}
			</div>
		{:else if artifact.chartType === 'line'}
			{@const pts = linePoints(artifact.data)}
			{@const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ')}
			<div>
				<svg viewBox="0 0 260 96" class="h-24 w-full overflow-visible">
					<line x1="12" y1="82" x2="248" y2="82" stroke="var(--border)" stroke-width="1" />
					<polyline
						fill="none"
						stroke="var(--accent)"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						points={polyline}
					/>
					{#each pts as pt, pi (pi)}
						<circle cx={pt.x} cy={pt.y} r="3.2" fill="var(--accent)">
							<title>{plain(pt.label)}: {formatValue(pt.value, artifact.unit)}</title>
						</circle>
					{/each}
				</svg>
				<div class="text-muted mt-1 flex justify-between gap-1 text-[10px]">
					{#each artifact.data as d, di (di)}
						<span class="truncate">{plain(d.label)}</span>
					{/each}
				</div>
			</div>
		{:else}
			{@const segs = donutSegments(artifact.data)}
			<div class="flex items-center gap-3">
				<svg viewBox="0 0 90 90" class="h-20 w-20 shrink-0 -rotate-90">
					{#each segs as seg, si (si)}
						<circle
							cx="45"
							cy="45"
							r="34"
							fill="none"
							stroke={seg.color}
							stroke-width="11"
							stroke-dasharray={seg.dashArray}
							stroke-dashoffset={seg.dashOffset}
						>
							<title>{plain(seg.label)}: {formatValue(seg.value, artifact.unit)} ({seg.pct}%)</title
							>
						</circle>
					{/each}
				</svg>
				<div class="min-w-0 flex-1 space-y-1">
					{#each segs as seg, si (si)}
						<div class="flex items-center justify-between gap-2 text-[11px]">
							<span class="flex min-w-0 items-center gap-1.5 truncate">
								<span
									class="h-2 w-2 shrink-0 rounded-full"
									style={`background-color: ${seg.color};`}
								></span>
								<span class="truncate text-[var(--fg)]/90">{plain(seg.label)}</span>
							</span>
							<span class="shrink-0 font-mono text-[10px] text-[var(--muted)]">
								{formatValue(seg.value, artifact.unit)} ({seg.pct}%)
							</span>
						</div>
					{/each}
				</div>
			</div>
		{/if}
	{:else if artifact.kind === 'table'}
		{#if artifact.title}
			<div class="mb-2 text-xs font-semibold text-[var(--fg)]">{plain(artifact.title)}</div>
		{/if}
		<div class="max-h-56 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg)]/70">
			<table class="w-full border-collapse text-left text-[11px]">
				<thead>
					<tr class="sticky top-0 border-b border-[var(--border)] bg-[var(--surface-2)]">
						{#each artifact.headers as header, hi (hi)}
							<th class="px-2.5 py-1.5 font-semibold whitespace-nowrap text-[var(--fg)]">
								{plain(header)}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each artifact.rows as row, ri (ri)}
						<tr class="border-b border-[var(--border)]/50 last:border-b-0">
							{#each row as cell, ci (ci)}
								<td class="px-2.5 py-1.5 whitespace-nowrap text-[var(--fg)]/90">{plain(cell)}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		{@const prop = artifact.proposal}
		<span
			class="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-300"
		>
			GardenCommand: {prop.command}
		</span>
		<div class="mt-1.5 text-xs font-semibold text-[var(--fg)]">{prop.title}</div>
		<div class="text-muted text-[11px]">{prop.summary}</div>

		{#if prop.status === 'pending'}
			<div class="mt-2.5 flex items-center gap-2">
				<button
					type="button"
					onclick={() => aiAssistant.approveProposal(artifact.messageId, prop.id)}
					class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
				>
					<Icon name="check" size={12} />
					{prop.tool === 'propose_navigate' ? t('ai.approveOpen') : t('ai.approveApply')}
				</button>
				<button
					type="button"
					onclick={() => aiAssistant.rejectProposal(artifact.messageId, prop.id)}
					class="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--fg)] transition hover:border-red-500/50 hover:text-red-400"
				>
					<Icon name="x" size={12} />
					{t('ai.reject')}
				</button>
			</div>
		{:else}
			<span
				class="mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold {prop.status ===
				'approved'
					? 'bg-emerald-500/15 text-emerald-400'
					: 'bg-red-500/15 text-red-400'}"
			>
				<Icon name={prop.status === 'approved' ? 'check' : 'x'} size={10} />
				{prop.status === 'approved' ? t('ai.approved') : t('ai.rejected')}
			</span>
		{/if}
	{/if}
</article>
