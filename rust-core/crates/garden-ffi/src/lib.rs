//! `garden-ffi`: Typed cross-platform Contract Facade consumed by iOS, macOS,
//! Android, Windows, and Linux native apps (and WebAssembly).
//!
//! Mirrors the `pocketzap-ffi` pattern: a single stable JSON request/response
//! dispatcher (`GardenCore::invoke_json` / C-ABI `garden_invoke`) so every
//! native shell shares one wire contract.

pub mod c_api;

use std::sync::{Arc, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};

use garden_contract::*;
use garden_domain::{
    FarmMetrics, apply_command, compute_crop_economics, group_tasks_by_day, trace_harvest_lot,
};
use garden_nostr::{
    IdentityInfo, NostrSigner, RelayConfig, RelayPool, auth_snapshot_read_only,
    auth_snapshot_remote, build_d_tag,
};
use garden_sim::{run_monte_carlo, simulate_crop};
use garden_storage::{
    InMemoryStoreRepository, SqliteStoreRepository, StorageError, StoreRepository, StoredOutboxItem,
};
use garden_sync::SyncEngine;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Configuration for opening a `GardenCore` instance.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoreConfig {
    /// SQLite database file path; `None` or empty uses in-memory storage (tests/previews).
    pub db_path: Option<String>,
}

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

/// Generated keypair returned once so the host OS can store `nsec` in Keychain/Keystore.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedIdentity {
    pub pubkey_hex: String,
    pub npub: String,
    pub nsec: String,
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
    CropEconomics {
        owner: String,
    },
    TraceHarvestLot {
        owner: String,
        lot_id: Id,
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
    FeaturePreset {
        preset: FeaturePreset,
    },
    WeatherDefaults,
    WeatherBuildUrl {
        settings: WeatherSettings,
        lat: f64,
        lng: f64,
    },
    WeatherNormalize {
        payload_json: String,
    },
    IotNormalize {
        payload_json: String,
    },
    DetectArchetype {
        name: String,
        species: String,
        family: String,
    },
    TaskSchedule {
        owner: String,
        today_iso: String,
    },
    PendingOutboxCount {
        owner: String,
    },
    GenerateIdentity,
    LoadSecretKey {
        secret: String,
    },
    GetIdentity,
    /// Load a local `nsec`/hex secret and return the canonical auth snapshot.
    LoginWithSecret {
        secret: String,
    },
    /// Adopt a public key for read-only browsing (no signing).
    LoginWithPublicKey {
        pubkey: String,
    },
    /// Adopt a NIP-07 extension public key (signing stays in the extension).
    LoginWithExtension {
        pubkey: String,
    },
    /// Current canonical auth snapshot, if any.
    GetAuthSnapshot,
    /// Clear the in-memory identity and return the signed-out snapshot.
    Logout,
    SyncPush {
        owner: String,
        relays: Vec<String>,
        #[serde(default)]
        encrypt_private: bool,
        #[serde(default)]
        timeout_ms: Option<u64>,
    },
    SyncPull {
        relays: Vec<String>,
        #[serde(default)]
        since: Option<u64>,
        #[serde(default)]
        timeout_ms: Option<u64>,
    },
}

/// Stateful cross-platform core instance held by Swift, Kotlin, Windows, and Linux shells.
pub struct GardenCore {
    store: Arc<dyn StoreRepository>,
    signer: RwLock<Option<NostrSigner>>,
}

impl GardenCore {
    pub fn open(config: CoreConfig) -> Result<Self, StorageError> {
        let store: Arc<dyn StoreRepository> = match config.db_path.as_deref() {
            Some(path) if !path.trim().is_empty() => Arc::new(SqliteStoreRepository::open(path)?),
            _ => Arc::new(InMemoryStoreRepository::new()),
        };
        Ok(Self {
            store,
            signer: RwLock::new(None),
        })
    }

    pub fn in_memory() -> Self {
        Self {
            store: Arc::new(InMemoryStoreRepository::new()),
            signer: RwLock::new(None),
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
                let command_payload_json =
                    serde_json::to_string(&command).unwrap_or_else(|_| "{}".into());
                match apply_command(&mut state, command) {
                    Ok(result) => {
                        if let Err(e) = self.store.save_state(&owner, &state) {
                            return serialize_err(e.to_string());
                        }
                        let now = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_millis() as i64)
                            .unwrap_or(0);
                        for entity in &result.affected {
                            let item = StoredOutboxItem {
                                d_tag: build_d_tag(entity.kind, &entity.id),
                                owner: owner.clone(),
                                nostr_kind: entity.nostr_kind,
                                entity_id: entity.id.clone(),
                                payload_json: command_payload_json.clone(),
                                attempts: 0,
                                updated_at: now,
                            };
                            let _ = self.store.upsert_outbox(&item);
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
            CoreRequest::CropEconomics { owner } => match self.store.load_state(&owner) {
                Ok(state) => serialize_ok(compute_crop_economics(&state)),
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::TraceHarvestLot { owner, lot_id } => match self.store.load_state(&owner) {
                Ok(state) => serialize_ok(trace_harvest_lot(&state, &lot_id)),
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::SimulateCrop(sim_req) => serialize_ok(simulate_crop(&sim_req)),
            CoreRequest::RunMonteCarlo {
                request,
                iterations,
                seed,
            } => serialize_ok(run_monte_carlo(&request, iterations, seed)),
            CoreRequest::ScaleCapabilities { tier } => serialize_ok(tier.default_capabilities()),
            CoreRequest::FeaturePreset { preset } => serialize_ok(FeatureFlags::for_preset(preset)),
            CoreRequest::WeatherDefaults => serialize_ok(WeatherSettings::default()),
            CoreRequest::WeatherBuildUrl { settings, lat, lng } => {
                match settings.build_url(lat, lng) {
                    Ok(url) => serialize_ok(url),
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::WeatherNormalize { payload_json } => {
                match WeatherReading::from_provider_json(&payload_json) {
                    Ok(reading) => serialize_ok(reading),
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::IotNormalize { payload_json } => {
                match WeatherReading::from_iot_json(&payload_json) {
                    Ok(reading) => serialize_ok(reading),
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::DetectArchetype {
                name,
                species,
                family,
            } => serialize_ok(detect_plant_archetype(&name, &species, &family)),
            CoreRequest::TaskSchedule { owner, today_iso } => match self.store.load_state(&owner) {
                Ok(state) => serialize_ok(group_tasks_by_day(&state.tasks, &today_iso)),
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::PendingOutboxCount { owner } => {
                match self.store.list_pending_outbox(&owner) {
                    Ok(items) => serialize_ok(items.len()),
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::GenerateIdentity => {
                let signer = NostrSigner::generate();
                let generated = match (signer.npub(), signer.nsec()) {
                    (Ok(npub), Ok(nsec)) => GeneratedIdentity {
                        pubkey_hex: signer.pubkey_hex(),
                        npub,
                        nsec,
                    },
                    (Err(e), _) | (_, Err(e)) => return serialize_err(e.to_string()),
                };
                if let Ok(mut guard) = self.signer.write() {
                    *guard = Some(signer);
                }
                serialize_ok(generated)
            }
            CoreRequest::LoadSecretKey { secret } => match NostrSigner::from_secret(&secret) {
                Ok(signer) => {
                    let info = match signer.identity_info() {
                        Ok(i) => i,
                        Err(e) => return serialize_err(e.to_string()),
                    };
                    if let Ok(mut guard) = self.signer.write() {
                        *guard = Some(signer);
                    }
                    serialize_ok(info)
                }
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::GetIdentity => {
                let info: Option<IdentityInfo> = self
                    .signer
                    .read()
                    .ok()
                    .and_then(|g| g.as_ref().and_then(|s| s.identity_info().ok()));
                serialize_ok(info)
            }
            CoreRequest::LoginWithSecret { secret } => {
                match NostrSigner::from_secret(&secret) {
                    Ok(signer) => match signer.auth_snapshot() {
                        Ok(snapshot) => {
                            if let Ok(mut guard) = self.signer.write() {
                                *guard = Some(signer);
                            }
                            serialize_ok(snapshot)
                        }
                        Err(e) => serialize_err(e.to_string()),
                    },
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::LoginWithPublicKey { pubkey } => match auth_snapshot_read_only(&pubkey) {
                Ok(snapshot) => {
                    if let Ok(mut guard) = self.signer.write() {
                        *guard = None;
                    }
                    serialize_ok(snapshot)
                }
                Err(e) => serialize_err(e.to_string()),
            },
            CoreRequest::LoginWithExtension { pubkey } => {
                match auth_snapshot_remote(LoginMethod::Nip07, &pubkey) {
                    Ok(snapshot) => {
                        if let Ok(mut guard) = self.signer.write() {
                            *guard = None;
                        }
                        serialize_ok(snapshot)
                    }
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::GetAuthSnapshot => {
                let snapshot: Option<AuthSnapshot> = self
                    .signer
                    .read()
                    .ok()
                    .and_then(|g| g.as_ref().and_then(|s| s.auth_snapshot().ok()));
                serialize_ok(snapshot)
            }
            CoreRequest::Logout => {
                if let Ok(mut guard) = self.signer.write() {
                    *guard = None;
                }
                serialize_ok(AuthSnapshot::none())
            }
            CoreRequest::SyncPush {
                owner,
                relays,
                encrypt_private,
                timeout_ms,
            } => {
                let signer = match self.signer.read().ok().and_then(|g| g.clone()) {
                    Some(s) => s,
                    None => return serialize_err("no nostr identity loaded".into()),
                };
                let mut cfg = RelayConfig::new(relays);
                if let Some(ms) = timeout_ms {
                    cfg = cfg.with_timeout(ms);
                }
                let pool = RelayPool::new(cfg);
                match SyncEngine::push_outbox(
                    self.store.as_ref(),
                    &owner,
                    &signer,
                    &pool,
                    encrypt_private,
                ) {
                    Ok(report) => serialize_ok(report),
                    Err(e) => serialize_err(e.to_string()),
                }
            }
            CoreRequest::SyncPull {
                relays,
                since,
                timeout_ms,
            } => {
                let signer = match self.signer.read().ok().and_then(|g| g.clone()) {
                    Some(s) => s,
                    None => return serialize_err("no nostr identity loaded".into()),
                };
                let mut cfg = RelayConfig::new(relays);
                if let Some(ms) = timeout_ms {
                    cfg = cfg.with_timeout(ms);
                }
                let pool = RelayPool::new(cfg);
                match SyncEngine::pull_events(&signer, &pool, since) {
                    Ok(report) => serialize_ok(report),
                    Err(e) => serialize_err(e.to_string()),
                }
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

        let count_raw = core.invoke_json(
            &serde_json::to_string(&CoreRequest::PendingOutboxCount {
                owner: "local".into(),
            })
            .unwrap(),
        );
        let count: FfiResponse<usize> = serde_json::from_str(&count_raw).unwrap();
        assert!(matches!(count, FfiResponse::Ok { data: 1 }));
    }

    #[test]
    fn core_login_flows_return_auth_snapshots() {
        let core = GardenCore::in_memory();

        let gen_raw =
            core.invoke_json(&serde_json::to_string(&CoreRequest::GenerateIdentity).unwrap());
        let generated: FfiResponse<GeneratedIdentity> = serde_json::from_str(&gen_raw).unwrap();
        let generated = match generated {
            FfiResponse::Ok { data } => data,
            FfiResponse::Err { error } => panic!("Unexpected error: {error}"),
        };

        // Secret login adopts a signing snapshot.
        let secret_raw = core.invoke_json(
            &serde_json::to_string(&CoreRequest::LoginWithSecret {
                secret: generated.nsec.clone(),
            })
            .unwrap(),
        );
        let secret: FfiResponse<AuthSnapshot> = serde_json::from_str(&secret_raw).unwrap();
        match secret {
            FfiResponse::Ok { data } => {
                assert_eq!(data.login_method, LoginMethod::Nsec);
                assert!(data.can_sign);
                assert_eq!(data.pubkey_hex.as_deref(), Some(generated.pubkey_hex.as_str()));
            }
            FfiResponse::Err { error } => panic!("Unexpected error: {error}"),
        }

        // Snapshot round-trips through GetAuthSnapshot.
        let snap_raw =
            core.invoke_json(&serde_json::to_string(&CoreRequest::GetAuthSnapshot).unwrap());
        let snap: FfiResponse<Option<AuthSnapshot>> = serde_json::from_str(&snap_raw).unwrap();
        assert!(matches!(snap, FfiResponse::Ok { data: Some(_) }));

        // Read-only login cannot sign.
        let ro_raw = core.invoke_json(
            &serde_json::to_string(&CoreRequest::LoginWithPublicKey {
                pubkey: generated.npub.clone(),
            })
            .unwrap(),
        );
        let ro: FfiResponse<AuthSnapshot> = serde_json::from_str(&ro_raw).unwrap();
        match ro {
            FfiResponse::Ok { data } => {
                assert_eq!(data.login_method, LoginMethod::Npub);
                assert!(!data.can_sign);
            }
            FfiResponse::Err { error } => panic!("Unexpected error: {error}"),
        }

        // Logout returns to the signed-out snapshot.
        let out_raw = core.invoke_json(&serde_json::to_string(&CoreRequest::Logout).unwrap());
        let out: FfiResponse<AuthSnapshot> = serde_json::from_str(&out_raw).unwrap();
        match out {
            FfiResponse::Ok { data } => {
                assert_eq!(data.login_method, LoginMethod::None);
                assert!(!data.is_authenticated());
            }
            FfiResponse::Err { error } => panic!("Unexpected error: {error}"),
        }
    }

    #[test]
    fn core_generates_and_reloads_nostr_identity() {
        let core = GardenCore::in_memory();
        let gen_raw =
            core.invoke_json(&serde_json::to_string(&CoreRequest::GenerateIdentity).unwrap());
        let generated: FfiResponse<GeneratedIdentity> = serde_json::from_str(&gen_raw).unwrap();
        let ident = match generated {
            FfiResponse::Ok { data } => data,
            FfiResponse::Err { error } => panic!("Unexpected error: {error}"),
        };
        assert!(ident.npub.starts_with("npub1"));
        assert!(ident.nsec.starts_with("nsec1"));
    }
}
