/**
 * Pure TypeScript offline ISO/IEC 18004 QR Code generator (ECC Level L, Versions 1–6, Byte mode).
 * Zero external dependencies and zero network/CDN calls.
 */

interface VersionSpec {
	version: number;
	size: number;
	totalDataBytes: number;
	blocks: number;
	ecPerBlock: number;
	align: number[];
}

const VERSIONS: VersionSpec[] = [
	{ version: 1, size: 21, totalDataBytes: 19, blocks: 1, ecPerBlock: 7, align: [] },
	{ version: 2, size: 25, totalDataBytes: 34, blocks: 1, ecPerBlock: 10, align: [6, 18] },
	{ version: 3, size: 29, totalDataBytes: 55, blocks: 1, ecPerBlock: 15, align: [6, 22] },
	{ version: 4, size: 33, totalDataBytes: 80, blocks: 1, ecPerBlock: 20, align: [6, 26] },
	{ version: 5, size: 37, totalDataBytes: 108, blocks: 1, ecPerBlock: 26, align: [6, 30] },
	{ version: 6, size: 41, totalDataBytes: 136, blocks: 2, ecPerBlock: 18, align: [6, 34] }
];

// GF(256) tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
	let x = 1;
	for (let i = 0; i < 255; i++) {
		GF_EXP[i] = x;
		GF_LOG[x] = i;
		x <<= 1;
		if (x & 0x100) x ^= 0x11d;
	}
	for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a: number, b: number): number {
	if (a === 0 || b === 0) return 0;
	return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
	let poly = new Uint8Array([1]);
	for (let i = 0; i < degree; i++) {
		const next = new Uint8Array(poly.length + 1);
		const factor = GF_EXP[i];
		for (let j = 0; j < poly.length; j++) {
			next[j] ^= poly[j];
			next[j + 1] ^= gfMul(poly[j], factor);
		}
		poly = next;
	}
	return poly;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
	const gen = rsGeneratorPoly(ecCount);
	const rem = new Uint8Array(ecCount);
	for (let i = 0; i < data.length; i++) {
		const factor = data[i] ^ rem[0];
		rem.copyWithin(0, 1);
		rem[ecCount - 1] = 0;
		for (let j = 0; j < ecCount; j++) {
			rem[j] ^= gfMul(gen[j + 1], factor);
		}
	}
	return rem;
}

// Precomputed BCH(15,5) format bits for ECC Level L (01) and Mask 0..7, XORed with 0x5412
// For ECC L (01) and Mask 0 (000): data = 0b01000 = 8 -> format = 0x77C4
const FORMAT_L_MASK0 = 0x77c4;

export interface QrMatrix {
	size: number;
	modules: boolean[][];
}

export function encodeQrMatrix(text: string): QrMatrix {
	const rawBytes = new TextEncoder().encode(text);
	// Truncate gracefully if payload exceeds V6-L byte capacity (134 bytes)
	const payload = rawBytes.length > 134 ? rawBytes.slice(0, 134) : rawBytes;

	const spec =
		VERSIONS.find((v) => payload.length + 2 <= v.totalDataBytes) ?? VERSIONS[VERSIONS.length - 1];

	// 1. Build bit stream: Mode (0100) + Length (8 bits) + Payload + Terminator + Pad bytes
	const bits: number[] = [];
	const pushBits = (val: number, len: number) => {
		for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
	};

	pushBits(0b0100, 4);
	pushBits(payload.length, 8);
	for (const b of payload) pushBits(b, 8);

	const totalDataBits = spec.totalDataBytes * 8;
	const terminatorLen = Math.min(4, totalDataBits - bits.length);
	pushBits(0, terminatorLen);
	while (bits.length % 8 !== 0) bits.push(0);

	const dataCodewords = new Uint8Array(spec.totalDataBytes);
	for (let i = 0; i < bits.length / 8; i++) {
		let byte = 0;
		for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
		dataCodewords[i] = byte;
	}

	const padBytes = [0xec, 0x11];
	let padIdx = 0;
	for (let i = bits.length / 8; i < spec.totalDataBytes; i++) {
		dataCodewords[i] = padBytes[padIdx % 2];
		padIdx++;
	}

	// 2. Split into RS blocks & interleave
	const blockDataLen = spec.totalDataBytes / spec.blocks;
	const dataBlocks: Uint8Array[] = [];
	const ecBlocks: Uint8Array[] = [];
	for (let b = 0; b < spec.blocks; b++) {
		const slice = dataCodewords.slice(b * blockDataLen, (b + 1) * blockDataLen);
		dataBlocks.push(slice);
		ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
	}

	const finalBytes: number[] = [];
	for (let i = 0; i < blockDataLen; i++) {
		for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
	}
	for (let i = 0; i < spec.ecPerBlock; i++) {
		for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
	}

	// 3. Initialize module grid & function mask
	const n = spec.size;
	const modules: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
	const isFunc: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

	const setFunc = (r: number, c: number, dark: boolean) => {
		if (r >= 0 && r < n && c >= 0 && c < n) {
			modules[r][c] = dark;
			isFunc[r][c] = true;
		}
	};

	const drawFinder = (top: number, left: number) => {
		for (let dr = -1; dr <= 7; dr++) {
			for (let dc = -1; dc <= 7; dc++) {
				const r = top + dr;
				const c = left + dc;
				if (r < 0 || r >= n || c < 0 || c >= n) continue;
				const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
				const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
				const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
				setFunc(r, c, inOuter && (onBorder || inInner));
			}
		}
	};

	drawFinder(0, 0);
	drawFinder(0, n - 7);
	drawFinder(n - 7, 0);

	// Timing patterns
	for (let i = 8; i < n - 8; i++) {
		setFunc(6, i, i % 2 === 0);
		setFunc(i, 6, i % 2 === 0);
	}

	// Alignment patterns
	for (const r of spec.align) {
		for (const c of spec.align) {
			if (isFunc[r][c]) continue;
			for (let dr = -2; dr <= 2; dr++) {
				for (let dc = -2; dc <= 2; dc++) {
					const dist = Math.max(Math.abs(dr), Math.abs(dc));
					setFunc(r + dr, c + dc, dist === 0 || dist === 2);
				}
			}
		}
	}

	// Reserve format info areas + dark module
	for (let i = 0; i <= 8; i++) {
		if (!isFunc[8][i]) setFunc(8, i, false);
		if (!isFunc[i][8]) setFunc(i, 8, false);
	}
	for (let i = 0; i < 8; i++) {
		setFunc(8, n - 1 - i, false);
		setFunc(n - 1 - i, 8, false);
	}
	setFunc(n - 8, 8, true);

	// 4. Place data bits in upward/downward 2-column zigzag with Mask 0: (r + c) % 2 === 0
	const allBits: number[] = [];
	for (const byte of finalBytes) {
		for (let i = 7; i >= 0; i--) allBits.push((byte >>> i) & 1);
	}

	let bitIdx = 0;
	let upward = true;
	for (let right = n - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		for (let step = 0; step < n; step++) {
			const r = upward ? n - 1 - step : step;
			for (let dx = 0; dx < 2; dx++) {
				const c = right - dx;
				if (isFunc[r][c]) continue;
				const bit = bitIdx < allBits.length ? allBits[bitIdx++] === 1 : false;
				const mask = (r + c) % 2 === 0;
				modules[r][c] = mask ? !bit : bit;
			}
		}
		upward = !upward;
	}

	// 5. Write format info bits (ECC L, Mask 0)
	const fmtBit = (i: number) => ((FORMAT_L_MASK0 >>> i) & 1) === 1;
	// Top-left around finder
	for (let i = 0; i <= 5; i++) modules[8][i] = fmtBit(14 - i);
	modules[8][7] = fmtBit(8);
	modules[8][8] = fmtBit(7);
	modules[7][8] = fmtBit(6);
	for (let i = 9; i < 15; i++) modules[14 - i][8] = fmtBit(14 - i);

	// Bottom-left & top-right
	for (let i = 0; i < 7; i++) modules[n - 1 - i][8] = fmtBit(14 - i);
	for (let i = 0; i < 8; i++) modules[8][n - 8 + i] = fmtBit(7 - i);

	return { size: n, modules };
}
