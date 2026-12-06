/**
 * GardenOS Core Client — Transport-agnostic contract between Svelte 5 UI
 * and the Rust Core (`garden-bridge`), whether running via:
 * - Tauri v2 IPC (macOS, Windows, Linux, iOS, Android)
 * - WebAssembly (`garden-wasm`) in Browser / PWA
 */

import type { GardenState } from './generated/GardenState';
import type { GardenCommand } from './generated/GardenCommand';
import type { DispatchOutput } from './generated/DispatchOutput';
import type { FarmMetrics } from './generated/FarmMetrics';
import type { SimulationRequest } from './generated/SimulationRequest';
import type { SimulationResult } from './generated/SimulationResult';
import type { MonteCarloResult } from './generated/MonteCarloResult';
import type { ScaleTier } from './generated/ScaleTier';
import type { ScaleCapabilities } from './generated/ScaleCapabilities';

export type {
	GardenState,
	GardenCommand,
	DispatchOutput,
	FarmMetrics,
	SimulationRequest,
	SimulationResult,
	MonteCarloResult,
	ScaleTier,
	ScaleCapabilities
};

export interface GardenCoreTransport {
	dispatch(state: GardenState, command: GardenCommand): Promise<DispatchOutput>;
	computeMetrics(state: GardenState): Promise<FarmMetrics>;
	simulateCrop(request: SimulationRequest): Promise<SimulationResult>;
	runMonteCarlo(
		request: SimulationRequest,
		iterations: number,
		seed?: number
	): Promise<MonteCarloResult>;
	getScaleCapabilities(tier: ScaleTier): Promise<ScaleCapabilities>;
}
