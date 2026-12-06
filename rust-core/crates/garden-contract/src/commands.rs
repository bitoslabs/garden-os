//! CQRS Command, Result, Warning, and Error contracts shared across all UI shells.

use serde::{Deserialize, Serialize};
use thiserror::Error;
use ts_rs::TS;

use crate::entities::*;
use crate::kinds::GardenKind;

/// Every state mutation flows through a typed, auditable `GardenCommand`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "type", content = "payload", rename_all = "snake_case")]
#[ts(export)]
pub enum GardenCommand {
    UpdateFarmProfile(FarmProfile),
    UpsertPlot(Plot),
    DeletePlot { id: Id },
    UpsertCrop(CropVariety),
    CreatePlanting(Planting),
    AdvancePlantingStage {
        planting_id: Id,
        stage: GrowthStage,
        at: IsoDate,
    },
    /// Logs a care activity and atomically decrements inventory if `input_id` + `input_qty` are set.
    LogPlantingActivity(PlantingActivity),
    /// Records a harvest and updates the planting stage to `Harvested` if `close_planting` is true.
    RecordHarvest {
        harvest: Harvest,
        close_planting: bool,
    },
    UpsertOrchard(Orchard),
    UpsertOrchardTree(OrchardTree),
    LogTreeHarvest(TreeHarvest),
    UpsertTask(Task),
    UpsertInventoryItem(InventoryItem),
    AdjustInventoryStock {
        item_id: Id,
        delta: f64,
    },
    UpsertFarmAsset(FarmAsset),
    LogMaintenance(MaintenanceLog),
    RecordFinance(FinanceRecord),
    UpsertLivestock(LivestockProfile),
    /// Atomically updates livestock head count and optionally generates a linked `FinanceRecord`.
    RecordLivestockMovement {
        movement: LivestockMovement,
        generate_finance: bool,
    },
}

/// Reference to an entity mutated by a command (drives Nostr outbox publishing).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct EntityRef {
    pub kind: GardenKind,
    pub nostr_kind: u16,
    pub id: Id,
}

/// Non-fatal operational warnings emitted by domain invariants.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "code", rename_all = "snake_case")]
#[ts(export)]
pub enum DomainWarning {
    LowInventoryStock {
        item_id: Id,
        name: String,
        remaining: f64,
        reorder_level: f64,
    },
    CropRotationRisk {
        plot_id: Id,
        family: String,
        message: String,
    },
    LivestockCountDepleted {
        animal_id: Id,
        name: String,
    },
}

/// Result returned by executing any `GardenCommand`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CommandResult {
    pub affected: Vec<EntityRef>,
    pub warnings: Vec<DomainWarning>,
}

/// Validation or invariant errors returned when a command is rejected.
#[derive(Debug, Error, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "code", content = "detail", rename_all = "snake_case")]
#[ts(export)]
pub enum DomainError {
    #[error("Entity not found: {entity} ({id})")]
    NotFound { entity: String, id: Id },
    #[error("Invalid input: {message}")]
    Validation { message: String },
    #[error("Insufficient inventory stock for {item_id}: requested {requested}, available {available}")]
    InsufficientStock {
        item_id: Id,
        requested: f64,
        available: f64,
    },
    #[error("Insufficient livestock head count for {animal_id}: requested {requested}, available {available}")]
    InsufficientHeadCount {
        animal_id: Id,
        requested: u32,
        available: u32,
    },
}
