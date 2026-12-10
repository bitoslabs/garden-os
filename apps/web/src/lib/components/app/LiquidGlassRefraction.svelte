<script lang="ts">
	import { onMount } from 'svelte';

	const SVG_NS = 'http://www.w3.org/2000/svg';
	const SELECTOR = '.glass, .bento-card';
	const MAX_MAP_DIM = 720;

	/**
	 * Chromium is the only engine that renders `backdrop-filter: url(#filter)`
	 * with `feImage` + `feDisplacementMap`. Safari passes @supports but draws
	 * nothing, and Firefox silently skips non-GPU filters, so gate on brands.
	 */
	function supportsBackdropRefraction(): boolean {
		const uaData = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } })
			.userAgentData;
		return Boolean(uaData?.brands?.some((brand) => brand.brand === 'Chromium'));
	}

	/** Signed distance to a rounded rectangle: negative inside, positive outside. */
	function roundedRectSdf(x: number, y: number, w: number, h: number, r: number): number {
		const qx = Math.abs(x - w / 2) - (w / 2 - r);
		const qy = Math.abs(y - h / 2) - (h / 2 - r);
		return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
	}

	/**
	 * Builds the displacement map: neutral grey through the flat middle, bending
	 * along the edge normal inside a `bezel`-wide rim (canvas SDF approach from
	 * the liquidglassdesign CSS/SVG reference).
	 */
	function buildDisplacementMap(w: number, h: number, radius: number, bezel: number): string {
		const downscale = Math.min(1, MAX_MAP_DIM / Math.max(w, h));
		const mapW = Math.max(2, Math.round(w * downscale));
		const mapH = Math.max(2, Math.round(h * downscale));
		const mapR = Math.max(0, radius * downscale);
		const mapBezel = Math.max(1, bezel * downscale);

		const canvas = document.createElement('canvas');
		canvas.width = mapW;
		canvas.height = mapH;
		const ctx = canvas.getContext('2d');
		if (!ctx) return '';
		const image = ctx.createImageData(mapW, mapH);

		for (let y = 0; y < mapH; y++) {
			for (let x = 0; x < mapW; x++) {
				const inset = -roundedRectSdf(x, y, mapW, mapH, mapR);
				let dx = 0;
				let dy = 0;

				if (inset > 0 && inset < mapBezel) {
					const nx =
						roundedRectSdf(x + 1, y, mapW, mapH, mapR) - roundedRectSdf(x - 1, y, mapW, mapH, mapR);
					const ny =
						roundedRectSdf(x, y + 1, mapW, mapH, mapR) - roundedRectSdf(x, y - 1, mapW, mapH, mapR);
					const len = Math.hypot(nx, ny) || 1;
					const t = 1 - inset / mapBezel;
					const strength = t * t;
					dx = (-nx / len) * strength;
					dy = (-ny / len) * strength;
				}

				const i = (y * mapW + x) * 4;
				image.data[i] = 128 + dx * 127;
				image.data[i + 1] = 128 + dy * 127;
				image.data[i + 2] = 128;
				image.data[i + 3] = 255;
			}
		}

		ctx.putImageData(image, 0, 0);
		return canvas.toDataURL('image/png');
	}

	onMount(() => {
		if (
			!supportsBackdropRefraction() ||
			matchMedia('(prefers-reduced-transparency: reduce)').matches ||
			matchMedia('(prefers-contrast: more)').matches
		) {
			return;
		}

		const host = document.createElementNS(SVG_NS, 'svg');
		host.setAttribute('aria-hidden', 'true');
		host.setAttribute(
			'style',
			'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0'
		);
		document.body.appendChild(host);

		const filters = new Map<string, string>();
		const tracked = new Set<HTMLElement>();
		let filterSeq = 0;
		let scanTimer: number | undefined;

		const resizeObserver = new ResizeObserver((entries) => {
			for (const entry of entries) {
				applyRefraction(entry.target as HTMLElement);
			}
		});

		function radiusOf(el: HTMLElement, w: number, h: number): number {
			const raw = getComputedStyle(el).borderTopLeftRadius || '0px';
			const token = raw.split(/\s+/)[0] ?? '0px';
			let radius = parseFloat(token) || 0;
			if (token.endsWith('%')) radius = (radius / 100) * Math.min(w, h);
			return Math.min(radius, Math.min(w, h) / 2);
		}

		function ensureFilter(w: number, h: number, radius: number, bezel: number): string | null {
			const key = `${w}x${h}x${radius}x${bezel}`;
			const cached = filters.get(key);
			if (cached) return cached;

			const id = `liquid-glass-refract-${++filterSeq}`;
			const filter = document.createElementNS(SVG_NS, 'filter');
			filter.setAttribute('id', id);
			filter.setAttribute('x', '0');
			filter.setAttribute('y', '0');
			filter.setAttribute('width', '100%');
			filter.setAttribute('height', '100%');
			filter.setAttribute('color-interpolation-filters', 'sRGB');

			const map = document.createElementNS(SVG_NS, 'feImage');
			map.setAttribute('x', '0');
			map.setAttribute('y', '0');
			map.setAttribute('width', '100%');
			map.setAttribute('height', '100%');
			map.setAttribute('preserveAspectRatio', 'none');
			map.setAttribute('result', 'map');
			const href = buildDisplacementMap(w, h, radius, bezel);
			if (!href) return null;
			map.setAttribute('href', href);

			const displace = document.createElementNS(SVG_NS, 'feDisplacementMap');
			displace.setAttribute('in', 'SourceGraphic');
			displace.setAttribute('in2', 'map');
			displace.setAttribute('scale', String(Math.round(bezel * 2.4)));
			displace.setAttribute('xChannelSelector', 'R');
			displace.setAttribute('yChannelSelector', 'G');

			filter.appendChild(map);
			filter.appendChild(displace);
			host.appendChild(filter);
			filters.set(key, id);
			return id;
		}

		function clearRefraction(el: HTMLElement) {
			el.style.removeProperty('backdrop-filter');
		}

		function applyRefraction(el: HTMLElement) {
			if (!el.isConnected) return;
			const rect = el.getBoundingClientRect();
			if (rect.width < 8 || rect.height < 8) {
				clearRefraction(el);
				return;
			}

			// Quantise so similarly sized cards share one generated filter/map.
			const w = Math.max(8, Math.round(rect.width / 4) * 4);
			const h = Math.max(8, Math.round(rect.height / 4) * 4);
			const radius = Math.round(radiusOf(el, rect.width, rect.height));
			const bezel = Math.round(Math.min(24, Math.max(5, Math.min(w, h) * 0.22)));

			const id = ensureFilter(w, h, radius, bezel);
			if (!id) return;

			el.style.setProperty(
				'backdrop-filter',
				`url(#${id}) blur(3px) saturate(190%) contrast(1.02) brightness(1.03)`
			);
		}

		function reconcile() {
			scanTimer = undefined;
			for (const el of Array.from(tracked)) {
				if (!el.isConnected) {
					resizeObserver.unobserve(el);
					tracked.delete(el);
				}
			}
			for (const el of document.querySelectorAll<HTMLElement>(SELECTOR)) {
				if (!tracked.has(el)) {
					tracked.add(el);
					resizeObserver.observe(el);
					applyRefraction(el);
				}
			}
		}

		function scheduleReconcile() {
			if (scanTimer !== undefined) return;
			scanTimer = window.setTimeout(reconcile, 120);
		}

		const mutationObserver = new MutationObserver(scheduleReconcile);
		mutationObserver.observe(document.body, { childList: true, subtree: true });

		reconcile();

		return () => {
			if (scanTimer !== undefined) clearTimeout(scanTimer);
			mutationObserver.disconnect();
			resizeObserver.disconnect();
			for (const el of tracked) clearRefraction(el);
			tracked.clear();
			host.remove();
		};
	});
</script>
