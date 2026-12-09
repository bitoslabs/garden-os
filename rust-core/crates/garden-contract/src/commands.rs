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
    /// Records a harvest, enforces active PHI locks (unless overridden),
    /// updates the planting stage to `Harvested` if `close_planting` is true,
    /// and optionally mints a `HarvestLot`.
    RecordHarvest {
        harvest: Harvest,
        close_planting: bool,
        #[serde(default)]
        create_lot: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        override_phi_reason: Option<String>,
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
    // --- Phase 1: Agronomy, PHI/REI Safety, Irrigation, Soil & Packhouse ---
    LogPestSighting(PestSighting),
    /// Logs a chemical/organic treatment, atomically deducts inventory if `input_id` + `dosage` are set,
    /// computes `safe_harvest_at` / `safe_reentry_at`, and emits `DomainWarning::PhiLockActive`.
    LogTreatment(TreatmentRecord),
    UpsertIrrigationSchedule(IrrigationSchedule),
    LogSoilTest(SoilTest),
    /// Deducts packed + shrinkage quantities from `HarvestLot.remaining_qty` and increments `ProductSku.available_stock`.
    PackHarvestLot {
        lot_id: Id,
        sku_id: Id,
        packed_qty: f64,
        shrinkage_qty: f64,
    },
    // --- Phase 2: Farmer Sales, POS, Packhouse SKUs, CRM & Market Quotes ---
    UpsertCustomer(Customer),
    UpsertProductSku(ProductSku),
    /// Validates stock, atomically deducts `ProductSku` (and linked `HarvestLot` if set),
    /// and generates a linked Income `FinanceRecord` when `generate_finance` is true and paid.
    CreateSaleOrder {
        order: SaleOrder,
        generate_finance: bool,
    },
    LogPriceQuote(PriceQuote),
    // --- Phase 3: CSA Subscriptions & Precision Livestock (PLF) ---
    UpsertCsaSubscription(CsaSubscription),
    /// Toggles a vacation skip date on an existing CSA subscription.
    ToggleCsaSkipDate {
        subscription_id: Id,
        date: IsoDate,
    },
    /// Logs livestock health treatment; sets `withdrawal_until` when `withdrawal_days > 0`
    /// and emits `DomainWarning::WithdrawalPeriodActive`.
    LogLivestockHealth(LivestockHealthLog),
    /// Logs livestock feed consumption (atomically deducting inventory if `input_id` is set).
    LogLivestockFeed(LivestockFeedLog),
    // --- Phase 4: Crew/RBAC, IoT/CEA Telemetry, Cold Chain & Compliance ---
    UpsertWorker(WorkerProfile),
    /// Logs crew labor (hours / piece-rate) and optionally creates a linked Expense `FinanceRecord`.
    LogLabor {
        log: LaborLog,
        generate_finance: bool,
    },
    LogSensorReading(SensorReading),
    /// Logs cold-room / cold-chain temperature; auto-flags `alert_triggered` and emits
    /// `DomainWarning::ColdChainBreak` when `temp_c > max_temp_c`.
    LogColdChain(ColdChainLog),
    UpsertCertification(Certification),
    LogCompliance(ComplianceLog),
    // --- Phase 5: Cooperative & Outgrower Settlement Hub ---
    UpsertOutgrower(OutgrowerMember),
    /// Records an outgrower harvest intake, auto-computes gross & net payout,
    /// reduces the member's input credit balance, and optionally generates a linked Expense `FinanceRecord`.
    RecordOutgrowerIntake {
        intake: OutgrowerIntake,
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
    PhiLockActive {
        treatment_id: Id,
        plot_id: Id,
        #[serde(skip_serializing_if = "Option::is_none")]
        planting_id: Option<Id>,
        safe_harvest_at: IsoDate,
        #[serde(skip_serializing_if = "Option::is_none")]
        safe_reentry_at: Option<IsoDate>,
    },
    WithdrawalPeriodActive {
        animal_id: Id,
        name: String,
        withdrawal_until: IsoDate,
    },
    ColdChainBreak {
        log_id: Id,
        storage_location: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        lot_id: Option<Id>,
        temp_c: f64,
        max_temp_c: f64,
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
    #[error("PHI violation on plot {plot_id} (treatment {treatment_id}): harvest at {harvested_at} precedes safe harvest date {safe_harvest_at}")]
    PhiViolation {
        treatment_id: Id,
        plot_id: Id,
        safe_harvest_at: IsoDate,
        harvested_at: IsoDate,
    },
    #[error("Veterinary withdrawal violation for animal {animal_id}: sale at {action_date} precedes withdrawal end {withdrawal_until}")]
    WithdrawalViolation {
        animal_id: Id,
        withdrawal_until: IsoDate,
        action_date: IsoDate,
    },
}
