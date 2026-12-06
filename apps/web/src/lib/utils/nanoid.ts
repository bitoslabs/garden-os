let counter = 0;
/** Small unique id generator for SVG gradient ids (avoids the crypto UUID overhead). */
export function nanoid(): string {
	counter += 1;
	return `g${Date.now().toString(36)}${counter.toString(36)}`;
}
