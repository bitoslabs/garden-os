//! `garden-ffi`: Typed cross-platform Contract Facade consumed by iOS, macOS,
//! Android, Windows, and Linux native apps (and WebAssembly).
//!
//! Mirrors the `pocketzap-ffi` pattern: a single stable JSON request/response
//! dispatcher (`GardenCore::invoke_json` / C-ABI `garden_invoke`) so every
//! native shell shares one wire contract.

pub mod c_api;

use std::sync::{Arc, Mutex};

use garden_contract::*;
use garden_domain::{apply_command, FarmMetrics};
use garden_sim::{run_monte_carlo, simulate_crop};
use garden_storage::{InMemoryStoreRepository, StoreRepository};
use garden_sync::OutboxQueue;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Standard response envelope returned across FFI / IPC / WASM boundaries.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum FfiResponse<T> {
    Ok { data: T },
    Err { error: String },
}

/// Request payload for dispatching a command against a serialized `GardenState`.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DispatchEnvelope {
    pub state: GardenState,
    pub command: GardenCommand,
}

/// Output payload containing the updated `GardenState` and `CommandResult`.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DispatchOutput {
    pub state: GardenState,
    pub result: CommandResult,
}

/// Single JSON RPC request routed by `GardenCore::invoke_json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "method", content = "params", rename_all = "snake_case")]
pub enum CoreRequest {
    GetState {
        owner: String,
    },
    Dispatch {
        owner: String,
        command: GardenCommand,
    },
    ComputeMetrics {
        owner: String,
    },
    SimulateCrop(SimulationRequest),
    RunMonteCarlo {
        request: SimulationRequest,
        iterations: u32,
        seed: u64,
    },
    ScaleCapabilities {
        tier: ScaleTier,
    },
    PendingOutboxCount,
}

/// Stateful cross-platform core instance held by Swift, Kotlin, Windows, and Linux shells.
pub struct GardenCore {
    store: Arc<dyn StoreRepository>,
    outbox: Mutex<OutboxQueue>,
}

impl GardenCore {
    pub fn in_memory() -> Self {
        Self {
            store: Arc::new(InMemoryStoreRepository::new()),
            outbox: Mutex::new(OutboxQueue::default()),
        }
    }

    pub fn invoke_json(&self, request_json: &str) -> String {
        let req: CoreRequest = match serde_json::from_str(request_json) {
            Ok(r) => r,
            Err(e) => {
                return serialize_err(format!("invalid request JSON: {e}"));
            }
        };

        match req {
            CoreRequest::GetState { owner } => match self.store.load_state(&owner) {
                Ok(state) => serialize_ok(state),
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::Dispatch { owner, command } => {
                let mut state = match self.store.load_state(&owner) {
                    Ok(s) => s,
                    Err(e) => return serialize_err(e.to_string()),
                };
                match apply_command(&mut state, command) {
                    Ok(result) => {
                        if let Err(e) = self.store.save_state(&owner, &state) {
                            return serialize_err(e.to_string());
                        }
                        if let Ok(mut outbox) = self.outbox.lock() {
                            for entity in &result.affected {
                                outbox.enqueue(entity);
                            }
                        }
                        serialize_ok(DispatchOutput { state, result })
                    }
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::ComputeMetrics { owner } => match self.store.load_state(&owner) {
                Ok(state) => serialize_ok(FarmMetrics::compute(&state)),
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::SimulateCrop(sim_req) => serialize_ok(simulate_crop(&sim_req)),
            CoreRequest::RunMonteCarlo {
                request,
                iterations,
                seed,
            } => serialize_ok(run_monte_carlo(&request, iterations, seed)),
            CoreRequest::ScaleCapabilities { tier } => serialize_ok(tier.default_capabilities()),
            CoreRequest::PendingOutboxCount => {
                let count = self
                    .outbox
                    .lock()
                    .map(|q| q.pending().len())
                    .unwrap_or(0);
                serialize_ok(count)
            }
        }
    }
}

fn serialize_ok<T: Serialize>(data: T) -> String {
    serde_json::to_string(&FfiResponse::Ok { data })
        .unwrap_or_else(|e| format!("{{\"status\":\"err\",\"error\":\"{e}\"}}"))
}

fn serialize_err(error: String) -> String {
    serde_json::to_string(&FfiResponse::<()>::Err { error })
        .unwrap_or_else(|e| format!("{{\"status\":\"err\",\"error\":\"{e}\"}}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn core_invoke_dispatches_and_enqueues_outbox() {
        let core = GardenCore::in_memory();
        let req = CoreRequest::Dispatch {
            owner: "local".into(),
            command: GardenCommand::UpsertPlot(Plot {
                id: "plot_1".into(),
                name: "Balcony Herb Box".into(),
                space_type: SpaceType::Container,
                area: 2.5,
                area_unit: AreaUnit::SquareMeter,
                soil_type: Some("potting_mix".into()),
                sun_exposure: Some(SunExposure::Partial),
                zone: None,
                active_crop_id: None,
                notes: None,
            }),
        };
        let raw = core.invoke_json(&serde_json::to_string(&req).unwrap());
        let parsed: FfiResponse<DispatchOutput> = serde_json::from_str(&raw).unwrap();
        match parsed {
            FfiResponse::Ok { data } => assert_eq!(data.state.plots.len(), 1),
            FfiResponse::Err { error } => panic!("Unexpected error: {error}"),
        }

        let count_raw =
            core.invoke_json(&serde_json::to_string(&CoreRequest::PendingOutboxCount).unwrap());
        let count: FfiResponse<usize> = serde_json::from_str(&count_raw).unwrap();
        assert!(matches!(count, FfiResponse::Ok { data: 1 }));
    }
}
