//! GardenOS Nostr Event Kind Registry (32000–32099, NIP-33 parameterized replaceable).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Non-colliding block of NIP-33 addressable event kinds for GardenOS.
pub mod garden_kinds {
    // --- Land & Space (32000–32009) ---
    pub const FARM_PROFILE: u16 = 32000;
    pub const FIELD_PLOT: u16 = 32001;
    pub const GARDEN_BED: u16 = 32002;

    // --- Crop Planning (32010–32019) ---
    pub const CROP_VARIETY: u16 = 32010;
    pub const CROP_PLAN: u16 = 32011;
    pub const PLANTING_RECORD: u16 = 32012;
    pub const GROWTH_LOG: u16 = 32013;
    pub const CROP_ROTATION_PLAN: u16 = 32014;
    pub const ORCHARD: u16 = 32015;
    pub const ORCHARD_TREE: u16 = 32016;

    // --- Irrigation & Environment (32020–32029) ---
    pub const IRRIGATION_SCHEDULE: u16 = 32020;
    pub const IRRIGATION_LOG: u16 = 32021;
    pub const WEATHER_SNAPSHOT: u16 = 32022;
    pub const SENSOR_READING: u16 = 32023;
    pub const SOIL_TEST: u16 = 32024;

    // --- Harvest & Yield (32030–32039) ---
    pub const HARVEST_RECORD: u16 = 32030;
    pub const YIELD_REPORT: u16 = 32031;
    pub const TREE_HARVEST: u16 = 32032;
    pub const HARVEST_LOT: u16 = 32033;
    pub const COLD_CHAIN_LOG: u16 = 32034;

    // --- Inventory & Inputs (32040–32049) ---
    pub const INPUT_INVENTORY: u16 = 32040;
    pub const INPUT_APPLICATION: u16 = 32041;
    pub const TOOL_EQUIPMENT: u16 = 32042;
    pub const STOCK_MOVEMENT: u16 = 32043;
    pub const FARM_ASSET: u16 = 32044;
    pub const MAINTENANCE_LOG: u16 = 32045;

    // --- Labor & Tasks (32050–32059) ---
    pub const TASK: u16 = 32050;
    pub const TASK_ASSIGNMENT: u16 = 32051;
    pub const LABOR_LOG: u16 = 32052;
    pub const WORKER_PROFILE: u16 = 32053;

    // --- Livestock (32060–32069) ---
    pub const LIVESTOCK_PROFILE: u16 = 32060;
    pub const LIVESTOCK_HEALTH_LOG: u16 = 32061;
    pub const LIVESTOCK_PRODUCTION_LOG: u16 = 32062;
    pub const LIVESTOCK_MOVEMENT: u16 = 32063;
    pub const LIVESTOCK_FEED_LOG: u16 = 32064;

    // --- Pest & Disease (32070–32079) ---
    pub const PEST_SIGHTING: u16 = 32070;
    pub const TREATMENT_RECORD: u16 = 32071;

    // --- Marketplace (32080–32089) ---
    pub const MARKET_LISTING: u16 = 32080;
    pub const MARKET_ORDER: u16 = 32081;
    pub const PRICE_QUOTE: u16 = 32082;
    pub const CUSTOMER: u16 = 32083;
    pub const CSA_SUBSCRIPTION: u16 = 32084;
    pub const OUTGROWER_MEMBER: u16 = 32085;
    pub const OUTGROWER_INTAKE: u16 = 32086;

    // --- Financial & Compliance (32090–32097) ---
    pub const EXPENSE_RECORD: u16 = 32090;
    pub const INCOME_RECORD: u16 = 32091;
    pub const SEASON_REPORT: u16 = 32092;
    pub const CERTIFICATION: u16 = 32095;
    pub const COMPLIANCE_LOG: u16 = 32096;

    // --- Community & Knowledge (32098–32099) ---
    pub const KNOWLEDGE_ARTICLE: u16 = 32098;
    pub const COMMUNITY_POST: u16 = 32099;
}

/// Typed representation of GardenOS Nostr kinds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
#[ts(export)]
pub enum GardenKind {
    FarmProfile,
    FieldPlot,
    GardenBed,
    CropVariety,
    CropPlan,
    PlantingRecord,
    GrowthLog,
    CropRotationPlan,
    Orchard,
    OrchardTree,
    IrrigationSchedule,
    IrrigationLog,
    WeatherSnapshot,
    SensorReading,
    SoilTest,
    HarvestRecord,
    YieldReport,
    TreeHarvest,
    HarvestLot,
    ColdChainLog,
    InputInventory,
    InputApplication,
    ToolEquipment,
    StockMovement,
    FarmAsset,
    MaintenanceLog,
    Task,
    TaskAssignment,
    LaborLog,
    WorkerProfile,
    LivestockProfile,
    LivestockHealthLog,
    LivestockProductionLog,
    LivestockMovement,
    LivestockFeedLog,
    PestSighting,
    TreatmentRecord,
    MarketListing,
    MarketOrder,
    PriceQuote,
    Customer,
    CsaSubscription,
    OutgrowerMember,
    OutgrowerIntake,
    ExpenseRecord,
    IncomeRecord,
    SeasonReport,
    Certification,
    ComplianceLog,
    KnowledgeArticle,
    CommunityPost,
}

impl GardenKind {
    pub const fn as_u16(self) -> u16 {
        use garden_kinds::*;
        match self {
            Self::FarmProfile => FARM_PROFILE,
            Self::FieldPlot => FIELD_PLOT,
            Self::GardenBed => GARDEN_BED,
            Self::CropVariety => CROP_VARIETY,
            Self::CropPlan => CROP_PLAN,
            Self::PlantingRecord => PLANTING_RECORD,
            Self::GrowthLog => GROWTH_LOG,
            Self::CropRotationPlan => CROP_ROTATION_PLAN,
            Self::Orchard => ORCHARD,
            Self::OrchardTree => ORCHARD_TREE,
            Self::IrrigationSchedule => IRRIGATION_SCHEDULE,
            Self::IrrigationLog => IRRIGATION_LOG,
            Self::WeatherSnapshot => WEATHER_SNAPSHOT,
            Self::SensorReading => SENSOR_READING,
            Self::SoilTest => SOIL_TEST,
            Self::HarvestRecord => HARVEST_RECORD,
            Self::YieldReport => YIELD_REPORT,
            Self::TreeHarvest => TREE_HARVEST,
            Self::HarvestLot => HARVEST_LOT,
            Self::ColdChainLog => COLD_CHAIN_LOG,
            Self::InputInventory => INPUT_INVENTORY,
            Self::InputApplication => INPUT_APPLICATION,
            Self::ToolEquipment => TOOL_EQUIPMENT,
            Self::StockMovement => STOCK_MOVEMENT,
            Self::FarmAsset => FARM_ASSET,
            Self::MaintenanceLog => MAINTENANCE_LOG,
            Self::Task => TASK,
            Self::TaskAssignment => TASK_ASSIGNMENT,
            Self::LaborLog => LABOR_LOG,
            Self::WorkerProfile => WORKER_PROFILE,
            Self::LivestockProfile => LIVESTOCK_PROFILE,
            Self::LivestockHealthLog => LIVESTOCK_HEALTH_LOG,
            Self::LivestockProductionLog => LIVESTOCK_PRODUCTION_LOG,
            Self::LivestockMovement => LIVESTOCK_MOVEMENT,
            Self::LivestockFeedLog => LIVESTOCK_FEED_LOG,
            Self::PestSighting => PEST_SIGHTING,
            Self::TreatmentRecord => TREATMENT_RECORD,
            Self::MarketListing => MARKET_LISTING,
            Self::MarketOrder => MARKET_ORDER,
            Self::PriceQuote => PRICE_QUOTE,
            Self::Customer => CUSTOMER,
            Self::CsaSubscription => CSA_SUBSCRIPTION,
            Self::OutgrowerMember => OUTGROWER_MEMBER,
            Self::OutgrowerIntake => OUTGROWER_INTAKE,
            Self::ExpenseRecord => EXPENSE_RECORD,
            Self::IncomeRecord => INCOME_RECORD,
            Self::SeasonReport => SEASON_REPORT,
            Self::Certification => CERTIFICATION,
            Self::ComplianceLog => COMPLIANCE_LOG,
            Self::KnowledgeArticle => KNOWLEDGE_ARTICLE,
            Self::CommunityPost => COMMUNITY_POST,
        }
    }

    pub const fn from_u16(kind: u16) -> Option<Self> {
        use garden_kinds::*;
        match kind {
            FARM_PROFILE => Some(Self::FarmProfile),
            FIELD_PLOT => Some(Self::FieldPlot),
            GARDEN_BED => Some(Self::GardenBed),
            CROP_VARIETY => Some(Self::CropVariety),
            CROP_PLAN => Some(Self::CropPlan),
            PLANTING_RECORD => Some(Self::PlantingRecord),
            GROWTH_LOG => Some(Self::GrowthLog),
            CROP_ROTATION_PLAN => Some(Self::CropRotationPlan),
            ORCHARD => Some(Self::Orchard),
            ORCHARD_TREE => Some(Self::OrchardTree),
            IRRIGATION_SCHEDULE => Some(Self::IrrigationSchedule),
            IRRIGATION_LOG => Some(Self::IrrigationLog),
            WEATHER_SNAPSHOT => Some(Self::WeatherSnapshot),
            SENSOR_READING => Some(Self::SensorReading),
            SOIL_TEST => Some(Self::SoilTest),
            HARVEST_RECORD => Some(Self::HarvestRecord),
            YIELD_REPORT => Some(Self::YieldReport),
            TREE_HARVEST => Some(Self::TreeHarvest),
            HARVEST_LOT => Some(Self::HarvestLot),
            COLD_CHAIN_LOG => Some(Self::ColdChainLog),
            INPUT_INVENTORY => Some(Self::InputInventory),
            INPUT_APPLICATION => Some(Self::InputApplication),
            TOOL_EQUIPMENT => Some(Self::ToolEquipment),
            STOCK_MOVEMENT => Some(Self::StockMovement),
            FARM_ASSET => Some(Self::FarmAsset),
            MAINTENANCE_LOG => Some(Self::MaintenanceLog),
            TASK => Some(Self::Task),
            TASK_ASSIGNMENT => Some(Self::TaskAssignment),
            LABOR_LOG => Some(Self::LaborLog),
            WORKER_PROFILE => Some(Self::WorkerProfile),
            LIVESTOCK_PROFILE => Some(Self::LivestockProfile),
            LIVESTOCK_HEALTH_LOG => Some(Self::LivestockHealthLog),
            LIVESTOCK_PRODUCTION_LOG => Some(Self::LivestockProductionLog),
            LIVESTOCK_MOVEMENT => Some(Self::LivestockMovement),
            LIVESTOCK_FEED_LOG => Some(Self::LivestockFeedLog),
            PEST_SIGHTING => Some(Self::PestSighting),
            TREATMENT_RECORD => Some(Self::TreatmentRecord),
            MARKET_LISTING => Some(Self::MarketListing),
            MARKET_ORDER => Some(Self::MarketOrder),
            PRICE_QUOTE => Some(Self::PriceQuote),
            CUSTOMER => Some(Self::Customer),
            CSA_SUBSCRIPTION => Some(Self::CsaSubscription),
            OUTGROWER_MEMBER => Some(Self::OutgrowerMember),
            OUTGROWER_INTAKE => Some(Self::OutgrowerIntake),
            EXPENSE_RECORD => Some(Self::ExpenseRecord),
            INCOME_RECORD => Some(Self::IncomeRecord),
            SEASON_REPORT => Some(Self::SeasonReport),
            CERTIFICATION => Some(Self::Certification),
            COMPLIANCE_LOG => Some(Self::ComplianceLog),
            KNOWLEDGE_ARTICLE => Some(Self::KnowledgeArticle),
            COMMUNITY_POST => Some(Self::CommunityPost),
            _ => None,
        }
    }
}
