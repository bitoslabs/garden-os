<script lang="ts">
	let { content }: { content: string } = $props();

	interface ChartDatum {
		label: string;
		value: number;
		color?: string;
	}

	interface ChartSpec {
		type: 'bar' | 'line' | 'donut';
		title?: string;
		unit?: string;
		data: ChartDatum[];
	}

	type Block =
		| { kind: 'heading'; level: 1 | 2 | 3 | 4; text: string }
		| { kind: 'hr' }
		| { kind: 'paragraph'; text: string }
		| { kind: 'checklist'; items: { checked: boolean; text: string }[] }
		| { kind: 'list'; ordered: boolean; items: string[] }
		| { kind: 'quote'; text: string }
		| { kind: 'table'; headers: string[]; rows: string[][] }
		| { kind: 'code'; lang: string; code: string }
		| { kind: 'chart'; spec: ChartSpec };

	const CHART_PALETTE = [
		'var(--accent)',
		'#38bdf8',
		'#a78bfa',
		'#fbbf24',
		'#34d399',
		'#f87171'
	];

	function parseChartSpec(raw: string): ChartSpec | null {
		try {
			const parsed = JSON.parse(raw.trim());
			if (!parsed || !Array.isArray(parsed.data) || parsed.data.length === 0) return null;
			const data: ChartDatum[] = parsed.data
				.filter((d: unknown) => d && typeof (d as ChartDatum).label === 'string')
				.map((d: ChartDatum) => ({
					label: String(d.label),
					value: Number(d.value) || 0,
					color: typeof d.color === 'string' ? d.color : undefined
				}));
			if (data.length === 0) return null;
			const type =
				parsed.type === 'line' || parsed.type === 'donut' || parsed.type === 'bar'
					? parsed.type
					: 'bar';
			return {
				type,
				title: typeof parsed.title === 'string' ? parsed.title : undefined,
				unit: typeof parsed.unit === 'string' ? parsed.unit : undefined,
				data
			};
		} catch {
			return null;
		}
	}

	function splitTableRow(line: string): string[] {
		return line
			.trim()
			.replace(/^\|/, '')
			.replace(/\|$/, '')
			.split('|')
			.map((c) => c.trim());
	}

	function isTableSeparator(line: string): boolean {
		return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim());
	}

	const blocks = $derived.by<Block[]>(() => {
		const lines = content.replace(/\r\n/g, '\n').split('\n');
		const out: Block[] = [];
		let i = 0;

		while (i < lines.length) {
			const line = lines[i];
			const trimmed = line.trim();

			if (!trimmed) {
				i++;
				continue;
			}

			// Fenced code or dynamic ```chart block
			if (trimmed.startsWith('```')) {
				const lang = trimmed.slice(3).trim().toLowerCase();
				const buf: string[] = [];
				i++;
				while (i < lines.length && !lines[i].trim().startsWith('```')) {
					buf.push(lines[i]);
					i++;
				}
				i++; // skip closing ```
				const raw = buf.join('\n');
				if (lang === 'chart' || lang === 'json' || lang === '') {
					const spec = parseChartSpec(raw);
					if (spec) {
						out.push({ kind: 'chart', spec });
						continue;
					}
				}
				out.push({ kind: 'code', lang, code: raw });
				continue;
			}

			// Horizontal rule (---, ***, ___)
			if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
				out.push({ kind: 'hr' });
				i++;
				continue;
			}

			// Headings (#, ##, ###, ####)
			const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
			if (headingMatch) {
				out.push({
					kind: 'heading',
					level: headingMatch[1].length as 1 | 2 | 3 | 4,
					text: headingMatch[2]
				});
				i++;
				continue;
			}

			// Markdown table
			if (
				trimmed.includes('|') &&
				i + 1 < lines.length &&
				isTableSeparator(lines[i + 1])
			) {
				const headers = splitTableRow(line);
				i += 2;
				const rows: string[][] = [];
				while (i < lines.length && lines[i].trim().includes('|')) {
					rows.push(splitTableRow(lines[i]));
					i++;
				}
				out.push({ kind: 'table', headers, rows });
				continue;
			}

			// Blockquote
			if (trimmed.startsWith('>')) {
				const qLines: string[] = [];
				while (i < lines.length && lines[i].trim().startsWith('>')) {
					qLines.push(lines[i].trim().replace(/^>\s?/, ''));
					i++;
				}
				out.push({ kind: 'quote', text: qLines.join('\n') });
				continue;
			}

			// Task checklist (- [ ] / - [x])
			if (/^[-*]\s+\[([ xX])\]\s+/.test(trimmed)) {
				const items: { checked: boolean; text: string }[] = [];
				while (i < lines.length) {
					const m = lines[i].trim().match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
					if (!m) break;
					items.push({ checked: m[1].toLowerCase() === 'x', text: m[2] });
					i++;
				}
				out.push({ kind: 'checklist', items });
				continue;
			}

			// Unordered or ordered list
			if (/^([-*•]|\d+\.)\s+/.test(trimmed)) {
				const ordered = /^\d+\.\s+/.test(trimmed);
				const items: string[] = [];
				while (i < lines.length) {
					const t = lines[i].trim();
					if (ordered && /^\d+\.\s+/.test(t)) {
						items.push(t.replace(/^\d+\.\s+/, ''));
						i++;
					} else if (!ordered && /^[-*•]\s+/.test(t)) {
						items.push(t.replace(/^[-*•]\s+/, ''));
						i++;
					} else {
						break;
					}
				}
				out.push({ kind: 'list', ordered, items });
				continue;
			}

			// Paragraph
			const pLines: string[] = [];
			while (i < lines.length) {
				const t = lines[i].trim();
				if (
					!t ||
					t.startsWith('```') ||
					/^(-{3,}|\*{3,}|_{3,})$/.test(t) ||
					/^#{1,4}\s+/.test(t) ||
					t.startsWith('>') ||
					/^[-*]\s+\[([ xX])\]\s+/.test(t) ||
					/^([-*•]|\d+\.)\s+/.test(t) ||
					(t.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
				) {
					break;
				}
				pLines.push(lines[i]);
				i++;
			}
			out.push({ kind: 'paragraph', text: pLines.join('\n') });
		}

		return out;
	});

	type InlineToken =
		| { type: 'text'; text: string }
		| { type: 'bold'; text: string }
		| { type: 'italic'; text: string }
		| { type: 'code'; text: string }
		| { type: 'link'; text: string; href: string };

	function tokenizeInline(text: string): InlineToken[] {
		const tokens: InlineToken[] = [];
		const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
		let last = 0;
		let m: RegExpExecArray | null;

		while ((m = regex.exec(text)) !== null) {
			if (m.index > last) {
				tokens.push({ type: 'text', text: text.slice(last, m.index) });
			}
			const raw = m[0];
			if (raw.startsWith('**')) {
				tokens.push({ type: 'bold', text: raw.slice(2, -2) });
			} else if (raw.startsWith('*')) {
				tokens.push({ type: 'italic', text: raw.slice(1, -1) });
			} else if (raw.startsWith('`')) {
				tokens.push({ type: 'code', text: raw.slice(1, -1) });
			} else if (raw.startsWith('[')) {
				const lm = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
				if (lm && (/^https?:\/\//i.test(lm[2]) || lm[2].startsWith('/'))) {
					tokens.push({ type: 'link', text: lm[1], href: lm[2] });
				} else {
					tokens.push({ type: 'text', text: raw });
				}
			}
			last = regex.lastIndex;
		}
		if (last < text.length) {
			tokens.push({ type: 'text', text: text.slice(last) });
		}
		return tokens;
	}

	function formatValue(val: number, unit?: string): string {
		const num = Number.isInteger(val) ? String(val) : val.toFixed(1);
		return unit ? `${num} ${unit}` : num;
	}

	function donutSegments(data: ChartDatum[]) {
		const total = data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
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

	function linePoints(data: ChartDatum[]) {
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
</script>

{#snippet inlineContent(text: string)}
	{#each tokenizeInline(text) as tok, idx (idx)}
		{#if tok.type === 'bold'}
			<strong class="font-semibold text-[var(--fg)]">{tok.text}</strong>
		{:else if tok.type === 'italic'}
			<em class="italic opacity-90">{tok.text}</em>
		{:else if tok.type === 'code'}
			<code class="rounded bg-[var(--bg)] px-1 py-0.5 font-mono text-[11px] text-[var(--accent)]"
				>{tok.text}</code
			>
		{:else if tok.type === 'link'}
			<a
				href={tok.href}
				target={tok.href.startsWith('http') ? '_blank' : undefined}
				rel={tok.href.startsWith('http') ? 'noopener noreferrer' : undefined}
				class="text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
			>
				{tok.text}
			</a>
		{:else}
			{tok.text}
		{/if}
	{/each}
{/snippet}

<div class="space-y-2.5 text-xs leading-relaxed">
	{#each blocks as block, bi (bi)}
		{#if block.kind === 'heading'}
			{#if block.level === 1}
				<h3 class="border-b border-[var(--border)] pb-1 text-sm font-bold text-[var(--fg)]">
					{@render inlineContent(block.text)}
				</h3>
			{:else if block.level === 2}
				<h4 class="text-[13px] font-bold text-[var(--fg)]">
					{@render inlineContent(block.text)}
				</h4>
			{:else if block.level === 3}
				<h5 class="text-xs font-semibold tracking-wide text-[var(--accent)] uppercase">
					{@render inlineContent(block.text)}
				</h5>
			{:else}
				<h6 class="text-xs font-semibold text-[var(--fg)]">
					{@render inlineContent(block.text)}
				</h6>
			{/if}
		{:else if block.kind === 'hr'}
			<hr class="border-[var(--border)]" />
		{:else if block.kind === 'checklist'}
			<ul class="space-y-1">
				{#each block.items as item, ci (ci)}
					<li class="flex items-start gap-2 text-[var(--fg)]/95">
						<span
							class="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] font-bold {item.checked
								? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
								: 'border-[var(--border-bright)] bg-[var(--surface)]'}"
						>
							{#if item.checked}✓{/if}
						</span>
						<span class={item.checked ? 'text-[var(--muted)] line-through' : ''}>
							{@render inlineContent(item.text)}
						</span>
					</li>
				{/each}
			</ul>
		{:else if block.kind === 'paragraph'}
			<p class="whitespace-pre-wrap text-[var(--fg)]/95">
				{@render inlineContent(block.text)}
			</p>
		{:else if block.kind === 'quote'}
			<blockquote
				class="border-l-2 border-[var(--accent)] bg-[var(--surface-2)]/50 py-1.5 pr-2 pl-3 text-[11px] text-[var(--muted)] italic"
			>
				{@render inlineContent(block.text)}
			</blockquote>
		{:else if block.kind === 'list'}
			{#if block.ordered}
				<ol class="list-decimal space-y-1 pl-4 text-[var(--fg)]/95">
					{#each block.items as item, ii (ii)}
						<li>{@render inlineContent(item)}</li>
					{/each}
				</ol>
			{:else}
				<ul class="list-disc space-y-1 pl-4 text-[var(--fg)]/95">
					{#each block.items as item, ii (ii)}
						<li>{@render inlineContent(item)}</li>
					{/each}
				</ul>
			{/if}
		{:else if block.kind === 'table'}
			<div class="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg)]/70">
				<table class="w-full border-collapse text-left text-[11px]">
					<thead>
						<tr class="border-b border-[var(--border)] bg-[var(--surface-2)]/80">
							{#each block.headers as h, hi (hi)}
								<th class="px-2.5 py-1.5 font-semibold whitespace-nowrap text-[var(--fg)]">
									{@render inlineContent(h)}
								</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each block.rows as row, ri (ri)}
							<tr class="border-b border-[var(--border)]/50 last:border-b-0">
								{#each row as cell, ci (ci)}
									<td class="px-2.5 py-1.5 whitespace-nowrap text-[var(--fg)]/90">
										{@render inlineContent(cell)}
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else if block.kind === 'code'}
			<pre
				class="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[10px] text-[var(--muted)]"
			><code>{block.code}</code></pre>
		{:else if block.kind === 'chart'}
			{@const spec = block.spec}
			<div class="rounded-xl border border-[var(--border)] bg-[var(--bg)]/80 p-3">
				{#if spec.title}
					<div class="mb-2 text-[11px] font-semibold text-[var(--fg)]">{spec.title}</div>
				{/if}

				{#if spec.type === 'bar'}
					{@const maxVal = Math.max(...spec.data.map((d) => d.value), 1)}
					<div class="space-y-1.5">
						{#each spec.data as d, di (di)}
							{@const pct = Math.max(2, Math.round((Math.max(0, d.value) / maxVal) * 100))}
							{@const color = d.color ?? CHART_PALETTE[di % CHART_PALETTE.length]}
							<div>
								<div class="mb-0.5 flex items-center justify-between text-[11px]">
									<span class="truncate text-[var(--fg)]/90">{d.label}</span>
									<span class="font-mono font-semibold text-[var(--fg)]">
										{formatValue(d.value, spec.unit)}
									</span>
								</div>
								<div class="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
									<div
										class="h-full rounded-full transition-all"
										style={`width: ${pct}%; background-color: ${color};`}
									></div>
								</div>
							</div>
						{/each}
					</div>
				{:else if spec.type === 'line'}
					{@const pts = linePoints(spec.data)}
					{@const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ')}
					<div>
						<svg viewBox="0 0 260 96" class="h-24 w-full overflow-visible">
							<line
								x1="12"
								y1="82"
								x2="248"
								y2="82"
								stroke="var(--border)"
								stroke-width="1"
							/>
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
									<title>{pt.label}: {formatValue(pt.value, spec.unit)}</title>
								</circle>
							{/each}
						</svg>
						<div class="text-muted mt-1 flex justify-between text-[10px]">
							{#each spec.data as d, di (di)}
								<span class="truncate">{d.label}</span>
							{/each}
						</div>
					</div>
				{:else if spec.type === 'donut'}
					{@const segs = donutSegments(spec.data)}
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
									<title>{seg.label}: {formatValue(seg.value, spec.unit)} ({seg.pct}%)</title>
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
										<span class="truncate text-[var(--fg)]/90">{seg.label}</span>
									</span>
									<span class="shrink-0 font-mono text-[10px] text-[var(--muted)]">
										{formatValue(seg.value, spec.unit)} ({seg.pct}%)
									</span>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		{/if}
	{/each}
</div>
