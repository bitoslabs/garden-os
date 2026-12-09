//! Core domain entities — 1:1 wire-compatible with `src/lib/types/garden.ts`.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::units::{AreaUnit, ScaleTier, Unit};

pub type Id = String;
pub type IsoDate = String;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum SpaceType {
    Field,
    Plot,
    Bed,
    Greenhouse,
    Container,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum FarmMode {
    Garden,
    Farm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum SunExposure {
    Full,
    Partial,
    Shade,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum Season {
    Wet,
    Dry,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum PlantingMethod {
    Seed,
    Seedling,
    Cutting,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum GrowthStage {
    Planned,
    Seeded,
    Germinating,
    Seedling,
    Vegetative,
    Flowering,
    Fruiting,
    Ready,
    Harvested,
}

impl GrowthStage {
    pub const ALL: [Self; 9] = [
        Self::Planned,
        Self::Seeded,
        Self::Germinating,
        Self::Seedling,
        Self::Vegetative,
        Self::Flowering,
        Self::Fruiting,
        Self::Ready,
        Self::Harvested,
    ];

    pub fn progress_pct(self) -> u8 {
        match self {
            Self::Planned => 0,
            Self::Seeded => 10,
            Self::Germinating => 20,
            Self::Seedling => 35,
            Self::Vegetative => 55,
            Self::Flowering => 70,
            Self::Fruiting => 85,
            Self::Ready => 95,
            Self::Harvested => 100,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct StageHistoryEntry {
    pub stage: GrowthStage,
    pub at: IsoDate,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum ActivityType {
    Watering,
    Fertilizing,
    PestTreatment,
    Weeding,
    Pruning,
    Observation,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum HarvestQuality {
    A,
    B,
    C,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum TreeStatus {
    Active,
    Young,
    Sick,
    Unproductive,
    Removed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum TaskStatus {
    Todo,
    InProgress,
    Done,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum TaskPriority {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum TaskCategory {
    Planting,
    Irrigation,
    Harvest,
    Pest,
    Maintenance,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum InputCategory {
    Seed,
    Fertilizer,
    Pesticide,
    Soil,
    Tool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum AssetCategory {
    Equipment,
    Vehicle,
    Building,
    Tool,
    Irrigation,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum AssetStatus {
    Active,
    Maintenance,
    Retired,
    Lost,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum AssetCondition {
    New,
    Good,
    Fair,
    Poor,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum MaintenanceType {
    Routine,
    Repair,
    Inspection,
    Upgrade,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum FinanceType {
    Expense,
    Income,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum LivestockSpecies {
    Chicken,
    Duck,
    Cow,
    Pig,
    Goat,
    Sheep,
    Fish,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum LivestockStatus {
    Active,
    Sold,
    Deceased,
    Transferred,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum LivestockSex {
    Male,
    Female,
    Mixed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum HealthType {
    Vaccination,
    Treatment,
    Checkup,
    Illness,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum Severity {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum ProductType {
    Eggs,
    Milk,
    Wool,
    Meat,
    Offspring,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum LivestockMovementType {
    Purchase,
    Sale,
    Birth,
    Death,
    TransferIn,
    TransferOut,
    Adjustment,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum PestCategory {
    Insect,
    Fungal,
    Bacterial,
    Viral,
    Weed,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum IrrigationMethod {
    Drip,
    Sprinkler,
    Flood,
    Manual,
    Hydroponic,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum CustomerType {
    Retail,
    Restaurant,
    Wholesale,
    Csa,
    Exporter,
    Cooperative,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum PriceTier {
    Farmgate,
    Retail,
    Wholesale,
    Export,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum SalesChannel {
    Pos,
    D2c,
    Csa,
    Wholesale,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum PaymentMethod {
    Cash,
    LaoQr,
    Promptpay,
    BankTransfer,
    Lightning,
    Card,
    Credit,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum PaymentStatus {
    Pending,
    Partial,
    Paid,
    Refunded,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum FulfillmentStatus {
    Pending,
    Packed,
    Dispatched,
    Delivered,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum CsaFrequency {
    Weekly,
    Biweekly,
    Monthly,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum CsaStatus {
    Active,
    Paused,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum WorkerRole {
    Owner,
    Agronomist,
    FieldCrew,
    Packhouse,
    Sales,
    Auditor,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum SensorMetric {
    TempC,
    RhPct,
    SoilMoisture,
    EcMs,
    Ph,
    DoMgL,
    VpdKpa,
    Co2Ppm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum CertificationStandard {
    AseanGap,
    Globalgap,
    Organic,
    Pgs,
    Fairtrade,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum CertificationStatus {
    Active,
    ExpiringSoon,
    Expired,
    Pending,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum ComplianceStatus {
    Pass,
    Fail,
    ActionRequired,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FarmProfile {
    pub id: Id,
    pub name: String,
    pub location: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lat: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lng: Option<f64>,
    pub total_area: f64,
    pub area_unit: AreaUnit,
    pub owner: String,
    pub mode: FarmMode,
    /// Progressive capability tier (Personal -> Smallholder -> Commercial -> Enterprise).
    #[serde(default)]
    pub scale_tier: ScaleTier,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub established_year: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Plot {
    pub id: Id,
    pub name: String,
    #[serde(rename = "type")]
    pub space_type: SpaceType,
    pub area: f64,
    pub area_unit: AreaUnit,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub soil_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sun_exposure: Option<SunExposure>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_crop_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CropVariety {
    pub id: Id,
    pub name: String,
    pub species: String,
    pub family: String,
    pub days_to_maturity: u32,
    pub spacing_cm: f64,
    pub season: Vec<Season>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PlantingActivity {
    pub id: Id,
    pub planting_id: Id,
    #[serde(rename = "type")]
    pub activity_type: ActivityType,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_qty: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_unit: Option<Unit>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Planting {
    pub id: Id,
    pub plot_id: Id,
    pub crop_id: Id,
    pub method: PlantingMethod,
    pub stage: GrowthStage,
    pub quantity: f64,
    pub unit: Unit,
    pub planted_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expected_harvest: Option<IsoDate>,
    pub progress: u8,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub stage_history: Vec<StageHistoryEntry>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Harvest {
    pub id: Id,
    pub planting_id: Id,
    pub crop_id: Id,
    pub plot_id: Id,
    pub quantity: f64,
    pub unit: Unit,
    pub quality: HarvestQuality,
    pub harvested_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Orchard {
    pub id: Id,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plot_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crop_id: Option<Id>,
    pub species: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub planted_at: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct OrchardTree {
    pub id: Id,
    pub orchard_id: Id,
    pub code: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub row: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position: Option<String>,
    pub status: TreeStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub planted_at: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TreeHarvest {
    pub id: Id,
    pub tree_id: Id,
    pub orchard_id: Id,
    pub quantity: f64,
    pub unit: Unit,
    pub harvested_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Task {
    pub id: Id,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub status: TaskStatus,
    pub priority: TaskPriority,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub due_at: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assignee: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plot_id: Option<Id>,
    pub category: TaskCategory,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct InventoryItem {
    pub id: Id,
    pub name: String,
    pub category: InputCategory,
    pub unit: Unit,
    pub stock: f64,
    pub reorder_level: f64,
    pub cost_per_unit: f64,
    pub currency: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FarmAsset {
    pub id: Id,
    pub name: String,
    pub category: AssetCategory,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_tag: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub serial_number: Option<String>,
    pub status: AssetStatus,
    pub condition: AssetCondition,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assigned_to: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub purchase_date: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub purchase_cost: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_value: Option<f64>,
    pub currency: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warranty_until: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MaintenanceLog {
    pub id: Id,
    pub asset_id: Id,
    #[serde(rename = "type")]
    pub maintenance_type: MaintenanceType,
    pub description: String,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub performed_by: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FinanceRecord {
    pub id: Id,
    #[serde(rename = "type")]
    pub finance_type: FinanceType,
    pub category: String,
    pub amount: f64,
    pub currency: String,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plot_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crop_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub planting_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_id: Option<Id>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LivestockProfile {
    pub id: Id,
    pub name: String,
    pub species: LivestockSpecies,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub breed: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tag_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sex: Option<LivestockSex>,
    pub count: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub birth_date: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_animal_id: Option<Id>,
    pub status: LivestockStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub withdrawal_until: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LivestockHealthLog {
    pub id: Id,
    pub animal_id: Id,
    #[serde(rename = "type")]
    pub health_type: HealthType,
    pub description: String,
    pub severity: Severity,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vet_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub withdrawal_days: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LivestockFeedLog {
    pub id: Id,
    pub animal_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_id: Option<Id>,
    pub feed_name: String,
    pub quantity_kg: f64,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avg_weight_kg: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub currency: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LivestockProductionLog {
    pub id: Id,
    pub animal_id: Id,
    pub product: ProductType,
    pub quantity: f64,
    pub unit: Unit,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LivestockMovement {
    pub id: Id,
    pub animal_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_animal_id: Option<Id>,
    #[serde(rename = "type")]
    pub movement_type: LivestockMovementType,
    pub count: u32,
    pub date: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub counterparty: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unit_price: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total_amount: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub currency: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finance_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

// --- Phase 1: Agronomy, PHI/REI Safety, Irrigation, Soil & Post-Harvest Lots ---

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PestSighting {
    pub id: Id,
    pub plot_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub planting_id: Option<Id>,
    pub pest_name: String,
    pub category: PestCategory,
    pub severity: Severity,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub affected_pct: Option<f64>,
    pub observed_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub photo_ref: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TreatmentRecord {
    pub id: Id,
    pub plot_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub planting_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sighting_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub product_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dosage: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unit: Option<Unit>,
    pub applied_at: IsoDate,
    pub phi_days: u32,
    pub rei_hours: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub safe_harvest_at: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub safe_reentry_at: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub applicator: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct IrrigationSchedule {
    pub id: Id,
    pub plot_id: Id,
    pub method: IrrigationMethod,
    pub frequency_days: u32,
    pub volume_liters: f64,
    pub active: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_run_at: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SoilTest {
    pub id: Id,
    pub plot_id: Id,
    pub tested_at: IsoDate,
    pub ph: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ec_ms: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub n_ppm: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub p_ppm: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub k_ppm: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub organic_matter_pct: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lab_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HarvestLot {
    pub id: Id,
    pub lot_code: String,
    pub harvest_id: Id,
    pub crop_id: Id,
    pub plot_id: Id,
    pub initial_qty: f64,
    pub remaining_qty: f64,
    pub packed_qty: f64,
    pub shrinkage_qty: f64,
    pub unit: Unit,
    pub quality: HarvestQuality,
    pub harvested_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<IsoDate>,
    pub phi_verified: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub storage_location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

// --- Phase 2: Farmer Sales, POS, Packhouse SKUs, CRM & Market Quotes ---

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Customer {
    pub id: Id,
    pub name: String,
    pub customer_type: CustomerType,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub address: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub delivery_zone: Option<String>,
    pub price_tier: PriceTier,
    pub payment_terms_days: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub credit_limit: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ProductSku {
    pub id: Id,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crop_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub livestock_product: Option<ProductType>,
    pub unit: Unit,
    pub sell_by_weight: bool,
    pub retail_price: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wholesale_price: Option<f64>,
    pub currency: String,
    pub available_stock: f64,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub linked_lot_ids: Vec<Id>,
    pub published: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SaleOrderItem {
    pub sku_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lot_id: Option<Id>,
    pub qty: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub actual_weight: Option<f64>,
    pub unit_price: f64,
    pub line_total: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SaleOrder {
    pub id: Id,
    pub order_number: String,
    pub channel: SalesChannel,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub customer_id: Option<Id>,
    pub items: Vec<SaleOrderItem>,
    pub subtotal: f64,
    #[serde(default)]
    pub discount: f64,
    #[serde(default)]
    pub tax: f64,
    pub total: f64,
    pub currency: String,
    pub payment_method: PaymentMethod,
    pub payment_status: PaymentStatus,
    pub fulfillment_status: FulfillmentStatus,
    pub ordered_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub delivery_date: Option<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finance_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PriceQuote {
    pub id: Id,
    pub crop_id: Id,
    pub market_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub grade: Option<HarvestQuality>,
    pub price_per_unit: f64,
    pub unit: Unit,
    pub currency: String,
    pub observed_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

// --- Phase 3: CSA Subscriptions ---

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CsaSubscription {
    pub id: Id,
    pub customer_id: Id,
    pub plan_name: String,
    pub frequency: CsaFrequency,
    pub price_per_box: f64,
    pub currency: String,
    pub next_delivery_at: IsoDate,
    pub status: CsaStatus,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skip_dates: Vec<IsoDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

// --- Phase 4: Crew/RBAC, IoT/CEA Telemetry, Cold Chain & Compliance ---

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WorkerProfile {
    pub id: Id,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pubkey: Option<String>,
    pub role: WorkerRole,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hourly_rate: Option<f64>,
    pub currency: String,
    pub active: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LaborLog {
    pub id: Id,
    pub worker_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub task_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plot_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crop_id: Option<Id>,
    pub date: IsoDate,
    pub hours: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub piece_qty: Option<f64>,
    pub total_cost: f64,
    pub currency: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finance_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SensorReading {
    pub id: Id,
    pub device_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plot_id: Option<Id>,
    pub metric: SensorMetric,
    pub value: f64,
    pub recorded_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ColdChainLog {
    pub id: Id,
    pub storage_location: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lot_id: Option<Id>,
    pub temp_c: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub humidity_pct: Option<f64>,
    pub max_temp_c: f64,
    pub recorded_at: IsoDate,
    #[serde(default)]
    pub alert_triggered: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Certification {
    pub id: Id,
    pub standard: CertificationStandard,
    pub certificate_no: String,
    pub issuer: String,
    pub valid_from: IsoDate,
    pub valid_until: IsoDate,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub plot_ids: Vec<Id>,
    pub status: CertificationStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ComplianceLog {
    pub id: Id,
    pub certification_id: Id,
    pub clause: String,
    pub status: ComplianceStatus,
    pub checked_at: IsoDate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub evidence_ref: Option<String>,
}

// --- Phase 5: Cooperative & Outgrower Settlement Hub ---

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct OutgrowerMember {
    pub id: Id,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub village: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
    pub area: f64,
    pub area_unit: AreaUnit,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub primary_crops: Vec<String>,
    #[serde(default)]
    pub credit_balance: f64,
    pub currency: String,
    pub active: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct OutgrowerIntake {
    pub id: Id,
    pub member_id: Id,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crop_id: Option<Id>,
    pub crop_name: String,
    pub quantity: f64,
    pub unit: Unit,
    pub quality: HarvestQuality,
    pub unit_price: f64,
    #[serde(default)]
    pub gross_amount: f64,
    #[serde(default)]
    pub input_credit_deduction: f64,
    #[serde(default)]
    pub transport_fee: f64,
    #[serde(default)]
    pub net_payout: f64,
    pub currency: String,
    pub received_at: IsoDate,
    #[serde(default)]
    pub settled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finance_id: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

/// Canonical root state persisted across Web, Desktop, and Mobile.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GardenState {
    pub farm: FarmProfile,
    #[serde(default)]
    pub plots: Vec<Plot>,
    #[serde(default)]
    pub crops: Vec<CropVariety>,
    #[serde(default)]
    pub plantings: Vec<Planting>,
    #[serde(default)]
    pub harvests: Vec<Harvest>,
    #[serde(default)]
    pub orchards: Vec<Orchard>,
    #[serde(default)]
    pub orchard_trees: Vec<OrchardTree>,
    #[serde(default)]
    pub tree_harvests: Vec<TreeHarvest>,
    #[serde(default)]
    pub tasks: Vec<Task>,
    #[serde(default)]
    pub inventory: Vec<InventoryItem>,
    #[serde(default)]
    pub finance: Vec<FinanceRecord>,
    #[serde(default)]
    pub livestock: Vec<LivestockProfile>,
    #[serde(default)]
    pub livestock_health: Vec<LivestockHealthLog>,
    #[serde(default)]
    pub livestock_production: Vec<LivestockProductionLog>,
    #[serde(default)]
    pub livestock_movements: Vec<LivestockMovement>,
    #[serde(default)]
    pub livestock_feed: Vec<LivestockFeedLog>,
    #[serde(default)]
    pub assets: Vec<FarmAsset>,
    #[serde(default)]
    pub maintenance_logs: Vec<MaintenanceLog>,
    #[serde(default)]
    pub activities: Vec<PlantingActivity>,
    #[serde(default)]
    pub pest_sightings: Vec<PestSighting>,
    #[serde(default)]
    pub treatments: Vec<TreatmentRecord>,
    #[serde(default)]
    pub irrigation_schedules: Vec<IrrigationSchedule>,
    #[serde(default)]
    pub soil_tests: Vec<SoilTest>,
    #[serde(default)]
    pub harvest_lots: Vec<HarvestLot>,
    #[serde(default)]
    pub customers: Vec<Customer>,
    #[serde(default)]
    pub product_skus: Vec<ProductSku>,
    #[serde(default)]
    pub sale_orders: Vec<SaleOrder>,
    #[serde(default)]
    pub price_quotes: Vec<PriceQuote>,
    #[serde(default)]
    pub csa_subscriptions: Vec<CsaSubscription>,
    #[serde(default)]
    pub workers: Vec<WorkerProfile>,
    #[serde(default)]
    pub labor_logs: Vec<LaborLog>,
    #[serde(default)]
    pub sensor_readings: Vec<SensorReading>,
    #[serde(default)]
    pub cold_chain_logs: Vec<ColdChainLog>,
    #[serde(default)]
    pub certifications: Vec<Certification>,
    #[serde(default)]
    pub compliance_logs: Vec<ComplianceLog>,
    #[serde(default)]
    pub outgrowers: Vec<OutgrowerMember>,
    #[serde(default)]
    pub outgrower_intakes: Vec<OutgrowerIntake>,
}

impl Default for GardenState {
    fn default() -> Self {
        Self {
            farm: FarmProfile {
                id: "farm_default".to_string(),
                name: "My Garden".to_string(),
                location: String::new(),
                lat: None,
                lng: None,
                total_area: 50.0,
                area_unit: AreaUnit::SquareMeter,
                owner: String::new(),
                mode: FarmMode::Garden,
                scale_tier: ScaleTier::Personal,
                established_year: None,
            },
            plots: Vec::new(),
            crops: Vec::new(),
            plantings: Vec::new(),
            harvests: Vec::new(),
            orchards: Vec::new(),
            orchard_trees: Vec::new(),
            tree_harvests: Vec::new(),
            tasks: Vec::new(),
            inventory: Vec::new(),
            finance: Vec::new(),
            livestock: Vec::new(),
            livestock_health: Vec::new(),
            livestock_production: Vec::new(),
            livestock_movements: Vec::new(),
            livestock_feed: Vec::new(),
            assets: Vec::new(),
            maintenance_logs: Vec::new(),
            activities: Vec::new(),
            pest_sightings: Vec::new(),
            treatments: Vec::new(),
            irrigation_schedules: Vec::new(),
            soil_tests: Vec::new(),
            harvest_lots: Vec::new(),
            customers: Vec::new(),
            product_skus: Vec::new(),
            sale_orders: Vec::new(),
            price_quotes: Vec::new(),
            csa_subscriptions: Vec::new(),
            workers: Vec::new(),
            labor_logs: Vec::new(),
            sensor_readings: Vec::new(),
            cold_chain_logs: Vec::new(),
            certifications: Vec::new(),
            compliance_logs: Vec::new(),
            outgrowers: Vec::new(),
            outgrower_intakes: Vec::new(),
        }
    }
}
