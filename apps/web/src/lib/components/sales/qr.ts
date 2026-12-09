/**
 * Pure TypeScript offline ISO/IEC 18004 QR Code generator.
 *
 * Supports ECC Level L, Byte mode, Mask 0, Versions 1–40 (including version
 * information and alignment patterns for V7+). Zero external dependencies and
 * zero network/CDN calls, so it works in an offline PWA and for long payloads
 * such as NIP-46 `nostrconnect://` URIs.
 */

// ECC Level L: error-correction codewords per block, indexed by version.
const ECC_PER_BLOCK_L = [
	-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30,
	26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30
];

// ECC Level L: number of error-correction blocks, indexed by version.
const NUM_BLOCKS_L = [
	-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14,
	15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25
];

const MIN_VERSION = 1;
const MAX_VERSION = 40;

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

/** Number of data + error-correction bits available after function patterns. */
function getNumRawDataModules(version: number): number {
	let result = (16 * version + 128) * version + 64;
	if (version >= 2) {
		const numAlign = Math.floor(version / 7) + 2;
		result -= (25 * numAlign - 10) * numAlign - 55;
		if (version >= 7) result -= 36;
	}
	return result;
}

function getTotalCodewords(version: number): number {
	return Math.floor(getNumRawDataModules(version) / 8);
}

function getDataCodewords(version: number): number {
	return getTotalCodewords(version) - ECC_PER_BLOCK_L[version] * NUM_BLOCKS_L[version];
}

/** Byte-mode payload capacity (excluding mode + length fields). */
function byteCapacity(version: number): number {
	const lengthBits = version < 10 ? 8 : 16;
	return Math.floor((getDataCodewords(version) * 8 - 4 - lengthBits) / 8);
}

/** Alignment-pattern center coordinates for a version (empty for V1). */
function getAlignmentPositions(version: number): number[] {
	if (version === 1) return [];
	const numAlign = Math.floor(version / 7) + 2;
	const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (numAlign * 2 - 2)) * 2;
	const result = [6];
	for (let pos = version * 4 + 10; result.length < numAlign; pos -= step) {
		result.splice(1, 0, pos);
	}
	return result;
}

/** BCH(18,6) version information for V7+. */
function getVersionBits(version: number): number {
	let rem = version;
	for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
	return (version << 12) | rem;
}

// Precomputed BCH(15,5) format bits for ECC Level L (01) and Mask 0, XORed with 0x5412.
const FORMAT_L_MASK0 = 0x77c4;

export interface QrMatrix {
	size: number;
	modules: boolean[][];
}

/** Choose the smallest version that fits the payload. */
function chooseVersion(byteLength: number): number {
	for (let v = MIN_VERSION; v <= MAX_VERSION; v++) {
		if (byteLength <= byteCapacity(v)) return v;
	}
	throw new Error('QR payload is too large');
}

export function encodeQrMatrix(text: string): QrMatrix {
	const payload = new TextEncoder().encode(text);
	const version = chooseVersion(payload.length);
	const size = version * 4 + 17;
	const ecPerBlock = ECC_PER_BLOCK_L[version];
	const numBlocks = NUM_BLOCKS_L[version];
	const dataCodewords = getDataCodewords(version);

	// 1. Build bit stream: Mode (0100) + length + payload + terminator + pad bytes.
	const bits: number[] = [];
	const pushBits = (val: number, len: number) => {
		for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
	};

	pushBits(0b0100, 4);
	pushBits(payload.length, version < 10 ? 8 : 16);
	for (const b of payload) pushBits(b, 8);

	const totalDataBits = dataCodewords * 8;
	const terminatorLen = Math.min(4, totalDataBits - bits.length);
	pushBits(0, terminatorLen);
	while (bits.length % 8 !== 0) bits.push(0);

	const dataBytes = new Uint8Array(dataCodewords);
	for (let i = 0; i < bits.length / 8; i++) {
		let byte = 0;
		for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
		dataBytes[i] = byte;
	}

	const padBytes = [0xec, 0x11];
	let padIdx = 0;
	for (let i = bits.length / 8; i < dataCodewords; i++) {
		dataBytes[i] = padBytes[padIdx % 2];
		padIdx++;
	}

	// 2. Split into RS blocks (short blocks first, then long) & interleave.
	const baseLen = Math.floor(dataCodewords / numBlocks);
	const shortCount = numBlocks - (dataCodewords % numBlocks);
	const dataBlocks: Uint8Array[] = [];
	const ecBlocks: Uint8Array[] = [];
	let offset = 0;
	for (let i = 0; i < numBlocks; i++) {
		const len = baseLen + (i < shortCount ? 0 : 1);
		const slice = dataBytes.slice(offset, offset + len);
		offset += len;
		dataBlocks.push(slice);
		ecBlocks.push(rsEncode(slice, ecPerBlock));
	}

	const finalBytes: number[] = [];
	const maxDataLen = baseLen + (shortCount === numBlocks ? 0 : 1);
	for (let i = 0; i < maxDataLen; i++) {
		for (const block of dataBlocks) {
			if (i < block.length) finalBytes.push(block[i]);
		}
	}
	for (let i = 0; i < ecPerBlock; i++) {
		for (const block of ecBlocks) finalBytes.push(block[i]);
	}

	// 3. Initialize module grid & function mask.
	const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
	const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

	const setFunc = (r: number, c: number, dark: boolean) => {
		if (r >= 0 && r < size && c >= 0 && c < size) {
			modules[r][c] = dark;
			isFunc[r][c] = true;
		}
	};

	const drawFinder = (top: number, left: number) => {
		for (let dr = -1; dr <= 7; dr++) {
			for (let dc = -1; dc <= 7; dc++) {
				const r = top + dr;
				const c = left + dc;
				if (r < 0 || r >= size || c < 0 || c >= size) continue;
				const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
				const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
				const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
				setFunc(r, c, inOuter && (onBorder || inInner));
			}
		}
	};

	drawFinder(0, 0);
	drawFinder(0, size - 7);
	drawFinder(size - 7, 0);

	// Timing patterns
	for (let i = 8; i < size - 8; i++) {
		setFunc(6, i, i % 2 === 0);
		setFunc(i, 6, i % 2 === 0);
	}

	// Alignment patterns (skip the three corners occupied by finder patterns).
	const align = getAlignmentPositions(version);
	for (let i = 0; i < align.length; i++) {
		for (let j = 0; j < align.length; j++) {
			if (
				(i === 0 && j === 0) ||
				(i === 0 && j === align.length - 1) ||
				(i === align.length - 1 && j === 0)
			) {
				continue;
			}
			const r = align[i];
			const c = align[j];
			for (let dr = -2; dr <= 2; dr++) {
				for (let dc = -2; dc <= 2; dc++) {
					const dist = Math.max(Math.abs(dr), Math.abs(dc));
					setFunc(r + dr, c + dc, dist === 0 || dist === 2);
				}
			}
		}
	}

	// Version information (V7+)
	if (version >= 7) {
		const bitsVal = getVersionBits(version);
		for (let i = 0; i < 18; i++) {
			const bit = ((bitsVal >>> i) & 1) === 1;
			const a = size - 11 + (i % 3);
			const b = Math.floor(i / 3);
			setFunc(a, b, bit);
			setFunc(b, a, bit);
		}
	}

	// Reserve format info areas + dark module
	for (let i = 0; i <= 8; i++) {
		if (!isFunc[8][i]) setFunc(8, i, false);
		if (!isFunc[i][8]) setFunc(i, 8, false);
	}
	for (let i = 0; i < 8; i++) {
		setFunc(8, size - 1 - i, false);
		setFunc(size - 1 - i, 8, false);
	}
	setFunc(size - 8, 8, true);

	// 4. Place data bits in upward/downward 2-column zigzag with Mask 0: (r + c) % 2 === 0.
	const allBits: number[] = [];
	for (const byte of finalBytes) {
		for (let i = 7; i >= 0; i--) allBits.push((byte >>> i) & 1);
	}

	let bitIdx = 0;
	let upward = true;
	for (let right = size - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		for (let step = 0; step < size; step++) {
			const r = upward ? size - 1 - step : step;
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

	// 5. Write format info bits (ECC L, Mask 0).
	const fmtBit = (i: number) => ((FORMAT_L_MASK0 >>> i) & 1) === 1;
	// Top-left around finder
	for (let i = 0; i <= 5; i++) modules[8][i] = fmtBit(14 - i);
	modules[8][7] = fmtBit(8);
	modules[8][8] = fmtBit(7);
	modules[7][8] = fmtBit(6);
	for (let i = 9; i < 15; i++) modules[14 - i][8] = fmtBit(14 - i);

	// Bottom-left & top-right
	for (let i = 0; i < 7; i++) modules[size - 1 - i][8] = fmtBit(14 - i);
	for (let i = 0; i < 8; i++) modules[8][size - 8 + i] = fmtBit(7 - i);

	return { size, modules };
}
