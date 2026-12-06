/** Calls `onOutside` when a pointer interaction starts outside the bound element. */
export function clickOutside(node: HTMLElement, onOutside: () => void) {
	function handlePointerDown(event: PointerEvent) {
		if (!node.contains(event.target as Node)) onOutside();
	}

	document.addEventListener('pointerdown', handlePointerDown, true);

	return {
		update(next: () => void) {
			onOutside = next;
		},
		destroy() {
			document.removeEventListener('pointerdown', handlePointerDown, true);
		}
	};
}
