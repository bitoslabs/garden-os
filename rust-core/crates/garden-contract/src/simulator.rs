//! Farm & Garden Simulator contract types (Bio/Soil/Water/Finance + Monte Carlo).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::entities::{GrowthStage, Id, SunExposure};
use crate::units::AreaUnit;

/// Botanical growth morphology used by Web, SwiftUI, Compose, and egui visualizers.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum PlantArchetype {
    Leafy,
    Trellis,
    Vine,
    Fruiting,
    Grain,
    Root,
    Tree,
}

/// Detect botanical archetype from crop name, species, or family (EN / LO / TH).
pub fn detect_plant_archetype(name: &str, species: &str, family: &str) -> PlantArchetype {
    let hay = format!("{name} {species} {family}").to_lowercase();
    let has = |terms: &[&str]| terms.iter().any(|t| hay.contains(t));

    if has(&["bean", "pea", "yardlong", "cowpea", "fabaceae", "leguminosae", "ຖົວ", "ถั่ว"]) {
        PlantArchetype::Trellis
    } else if has(&[
        "cucumber", "melon", "watermelon", "pumpkin", "squash", "gourd", "zucchini",
        "cucurbitaceae", "ໝາກແຕງ", "ແຕງ", "แตง", "ฟัก",
    ]) {
        PlantArchetype::Vine
    } else if has(&[
        "lettuce", "cabbage", "kale", "spinach", "bok choy", "pak choi", "mustard", "herb",
        "basil", "mint", "cilantro", "coriander", "asteraceae", "brassicaceae", "lamiaceae",
        "ຜັກກາດ", "ຜັກສະຫຼັດ", "ຜັກຫອມ", "ผักกาด", "สลัด", "คะน้า", "กะหล่ำ",
    ]) {
        PlantArchetype::Leafy
    } else if has(&["rice", "corn", "maize", "wheat", "barley", "sorghum", "poaceae", "ເຂົ້າ", "ສາລີ", "ข้าว"]) {
        PlantArchetype::Grain
    } else if has(&[
        "carrot", "radish", "onion", "garlic", "shallot", "potato", "cassava", "ginger",
        "turmeric", "apiaceae", "alliaceae", "ແຄຣອດ", "ຫົວຜັກ", "ກະທຽມ", "ຫົວຫອມ",
        "แครอท", "กระเทียม", "หอม",
    ]) {
        PlantArchetype::Root
    } else if has(&[
        "coconut", "durian", "mango", "coffee", "banana", "papaya", "orange", "lemon", "lime",
        "avocado", "orchard", "tree", "arecaceae", "malvaceae", "anacardiaceae", "rutaceae",
        "ໝາກພ້າວ", "ທຸລຽນ", "ໝາກມ່ວງ", "ກາເຟ", "มะพร้าว", "ทุเรียน", "มะม่วง",
    ]) {
        PlantArchetype::Tree
    } else {
        PlantArchetype::Fruiting
    }
}

/// Interactive care intervention applied on a specific simulation day.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum InterventionType {
    Water,
    Fertilizer,
    Compost,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DayIntervention {
    pub day_index: u32,
    pub intervention_type: InterventionType,
    pub water_mm: Option<f64>,
    pub fertility_boost: Option<f64>,
}

/// Agronomic profile for simulating a crop's biological growth and economics.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CropSimProfile {
    pub crop_id: Id,
    pub name: String,
    pub family: String,
    /// Base temperature (°C) below which Growing Degree Days (GDD) do not accumulate.
    pub base_temp_c: f64,
    /// Optimal temperature (°C) for peak daily photosynthesis.
    pub optimal_temp_c: f64,
    /// Upper heat-stress threshold (°C).
    pub max_temp_c: f64,
    /// Total GDD required from seeding to harvest readiness.
    pub target_gdd: f64,
    /// Crop water coefficient (Kc) multiplying reference evapotranspiration ET0.
    pub water_kc: f64,
    /// Potential yield in kg per m² under ideal conditions.
    pub max_yield_kg_per_m2: f64,
    /// Expected farm-gate price per kg.
    pub price_per_kg: f64,
    /// Upfront seed + input cost per m².
    pub input_cost_per_m2: f64,
    /// Estimated labor hours per m² across the full cycle.
    pub labor_hours_per_m2: f64,
    /// Companion families that boost yield (+5% each, capped).
    #[serde(default)]
    pub companion_families: Vec<String>,
    /// Antagonist families that penalize yield (-8% each).
    #[serde(default)]
    pub antagonist_families: Vec<String>,
}

/// Daily weather input for deterministic or forecast-driven simulation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WeatherDay {
    pub day_index: u32,
    pub temp_min_c: f64,
    pub temp_max_c: f64,
    /// Daily rainfall in millimeters (mm).
    pub rainfall_mm: f64,
    /// Reference evapotranspiration (ET0) in mm/day.
    pub et0_mm: f64,
    /// Planned irrigation applied on this day (mm).
    pub irrigation_mm: f64,
}

/// Plot soil & environment initial conditions.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SoilProfile {
    /// Available water holding capacity (mm) in root zone (e.g. 60 sandy, 120 loam, 160 clay).
    pub field_capacity_mm: f64,
    /// Starting soil moisture (mm).
    pub initial_moisture_mm: f64,
    /// Soil fertility index (0.0–1.0; 1.0 = optimal N-P-K).
    pub fertility_index: f64,
    /// Previously grown crop family on this plot (checks rotation penalty).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub previous_family: Option<String>,
}

/// Request to run a single deterministic crop/plot simulation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SimulationRequest {
    pub scenario_name: String,
    pub area: f64,
    pub area_unit: AreaUnit,
    pub sun_exposure: SunExposure,
    pub soil: SoilProfile,
    pub crop: CropSimProfile,
    /// Neighboring crop families planted in the same bed/plot (companion planting).
    #[serde(default)]
    pub companion_families_present: Vec<String>,
    /// Hourly labor cost in farm currency.
    pub labor_cost_per_hour: f64,
    pub currency: String,
    /// Daily weather timeline (e.g., 60–180 days).
    pub weather: Vec<WeatherDay>,
    /// Optional day-by-day care interventions (watering / fertilizing / compost).
    #[serde(default)]
    pub interventions: Vec<DayIntervention>,
}

/// Daily snapshot emitted by the simulator for timeline scrubbing & charts.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DailySimTick {
    pub day_index: u32,
    pub stage: GrowthStage,
    pub cumulative_gdd: f64,
    pub progress_pct: u8,
    pub soil_moisture_mm: f64,
    /// 0.0 (no stress) to 1.0 (severe drought/heat stress).
    pub stress_index: f64,
    pub projected_yield_kg: f64,
}

/// Aggregated result of a single simulation run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SimulationResult {
    pub scenario_name: String,
    pub area_m2: f64,
    pub days_to_ready: Option<u32>,
    pub final_stage: GrowthStage,
    pub estimated_yield_kg: f64,
    pub estimated_revenue: f64,
    pub estimated_input_cost: f64,
    pub estimated_labor_cost: f64,
    pub estimated_net_profit: f64,
    pub total_water_needed_mm: f64,
    pub average_stress_index: f64,
    pub alerts: Vec<String>,
    pub timeline: Vec<DailySimTick>,
}

/// Monte Carlo risk distribution across randomized weather & price shocks.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MonteCarloResult {
    pub scenario_name: String,
    pub iterations: u32,
    pub yield_p10_kg: f64,
    pub yield_p50_kg: f64,
    pub yield_p90_kg: f64,
    pub profit_p10: f64,
    pub profit_p50: f64,
    pub profit_p90: f64,
    pub probability_of_profit: f64,
}
