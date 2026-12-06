//! Measurement units, regional conversions, and progressive farm scale tiers.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Supported measurement units across personal gardens and commercial farms.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum Unit {
    #[serde(rename = "g")]
    Gram,
    #[serde(rename = "kg")]
    Kilogram,
    #[serde(rename = "ton")]
    MetricTon,
    #[serde(rename = "ml")]
    Milliliter,
    #[serde(rename = "liter")]
    Liter,
    #[serde(rename = "piece")]
    Piece,
    #[serde(rename = "bunch")]
    Bunch,
    #[serde(rename = "m²")]
    SquareMeter,
    #[serde(rename = "ha")]
    Hectare,
    #[serde(rename = "rai")]
    Rai,
    #[serde(rename = "acre")]
    Acre,
}

/// Area units supporting Metric, Thai/Lao Rai (1,600 m²), and Imperial Acres.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum AreaUnit {
    #[serde(rename = "m²")]
    SquareMeter,
    #[serde(rename = "ha")]
    Hectare,
    #[serde(rename = "rai")]
    Rai,
    #[serde(rename = "acre")]
    Acre,
}

impl AreaUnit {
    /// Convert any supported area unit to square meters (m²).
    pub fn to_m2(self, value: f64) -> f64 {
        match self {
            Self::SquareMeter => value,
            Self::Hectare => value * 10_000.0,
            Self::Rai => value * 1_600.0,
            Self::Acre => value * 4_046.8564224,
        }
    }

    /// Convert square meters (m²) to the target area unit.
    pub fn from_m2(self, m2: f64) -> f64 {
        match self {
            Self::SquareMeter => m2,
            Self::Hectare => m2 / 10_000.0,
            Self::Rai => m2 / 1_600.0,
            Self::Acre => m2 / 4_046.8564224,
        }
    }
}

/// Progressive capability tier from home balcony garden to multi-site enterprise.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS, Default)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum ScaleTier {
    /// Balcony, backyard, 1–20 beds/containers.
    #[default]
    Personal,
    /// Smallholder / market garden (0.1–5 ha, family-run).
    Smallholder,
    /// Medium commercial farm (5–100 ha, multi-worker, assets, IoT).
    Commercial,
    /// Large / multi-site enterprise or cooperative (100+ ha, ERP, GAP/Organic).
    Enterprise,
}

/// Feature flags derived from a farm's `ScaleTier` (can also be overridden per user).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ScaleCapabilities {
    pub tier: ScaleTier,
    pub bed_planner_2d: bool,
    pub orchard_qr_tracking: bool,
    pub livestock_module: bool,
    pub marketplace_module: bool,
    pub multi_worker_rbac: bool,
    pub asset_depreciation: bool,
    pub gis_geojson_maps: bool,
    pub iot_telemetry: bool,
    pub monte_carlo_simulator: bool,
    pub compliance_certifications: bool,
}

impl ScaleTier {
    pub const fn default_capabilities(self) -> ScaleCapabilities {
        match self {
            Self::Personal => ScaleCapabilities {
                tier: self,
                bed_planner_2d: true,
                orchard_qr_tracking: false,
                livestock_module: false,
                marketplace_module: false,
                multi_worker_rbac: false,
                asset_depreciation: false,
                gis_geojson_maps: false,
                iot_telemetry: false,
                monte_carlo_simulator: false,
                compliance_certifications: false,
            },
            Self::Smallholder => ScaleCapabilities {
                tier: self,
                bed_planner_2d: true,
                orchard_qr_tracking: true,
                livestock_module: true,
                marketplace_module: true,
                multi_worker_rbac: false,
                asset_depreciation: false,
                gis_geojson_maps: false,
                iot_telemetry: false,
                monte_carlo_simulator: false,
                compliance_certifications: false,
            },
            Self::Commercial => ScaleCapabilities {
                tier: self,
                bed_planner_2d: true,
                orchard_qr_tracking: true,
                livestock_module: true,
                marketplace_module: true,
                multi_worker_rbac: true,
                asset_depreciation: true,
                gis_geojson_maps: true,
                iot_telemetry: true,
                monte_carlo_simulator: true,
                compliance_certifications: false,
            },
            Self::Enterprise => ScaleCapabilities {
                tier: self,
                bed_planner_2d: true,
                orchard_qr_tracking: true,
                livestock_module: true,
                marketplace_module: true,
                multi_worker_rbac: true,
                asset_depreciation: true,
                gis_geojson_maps: true,
                iot_telemetry: true,
                monte_carlo_simulator: true,
                compliance_certifications: true,
            },
        }
    }
}
