//! Built-in agronomy crop presets for instant Personal -> Commercial farm simulation.

use garden_contract::{CropSimProfile, WeatherDay};

pub fn crop_presets() -> Vec<CropSimProfile> {
    vec![
        CropSimProfile {
            crop_id: "preset_tomato".into(),
            name: "Roma Tomato".into(),
            family: "Solanaceae".into(),
            base_temp_c: 10.0,
            optimal_temp_c: 25.0,
            max_temp_c: 34.0,
            target_gdd: 1100.0,
            water_kc: 1.05,
            max_yield_kg_per_m2: 4.5,
            price_per_kg: 1.4,
            input_cost_per_m2: 0.70,
            labor_hours_per_m2: 0.16,
            companion_families: vec!["Lamiaceae".into(), "Alliaceae".into()],
            antagonist_families: vec!["Brassicaceae".into()],
        },
        CropSimProfile {
            crop_id: "preset_chili".into(),
            name: "Bird's Eye Chili".into(),
            family: "Solanaceae".into(),
            base_temp_c: 12.0,
            optimal_temp_c: 28.0,
            max_temp_c: 36.0,
            target_gdd: 1250.0,
            water_kc: 0.95,
            max_yield_kg_per_m2: 1.8,
            price_per_kg: 3.2,
            input_cost_per_m2: 0.55,
            labor_hours_per_m2: 0.22,
            companion_families: vec!["Lamiaceae".into()],
            antagonist_families: vec!["Fabaceae".into()],
        },
        CropSimProfile {
            crop_id: "preset_rice".into(),
            name: "Jasmine Rice (Khao Dawk Mali)".into(),
            family: "Poaceae".into(),
            base_temp_c: 10.0,
            optimal_temp_c: 29.0,
            max_temp_c: 37.0,
            target_gdd: 1650.0,
            water_kc: 1.20,
            max_yield_kg_per_m2: 0.55,
            price_per_kg: 0.85,
            input_cost_per_m2: 0.12,
            labor_hours_per_m2: 0.03,
            companion_families: vec!["Fabaceae".into()],
            antagonist_families: vec![],
        },
        CropSimProfile {
            crop_id: "preset_lettuce".into(),
            name: "Butterhead Lettuce".into(),
            family: "Asteraceae".into(),
            base_temp_c: 5.0,
            optimal_temp_c: 19.0,
            max_temp_c: 28.0,
            target_gdd: 680.0,
            water_kc: 0.90,
            max_yield_kg_per_m2: 2.8,
            price_per_kg: 2.1,
            input_cost_per_m2: 0.50,
            labor_hours_per_m2: 0.14,
            companion_families: vec!["Apiaceae".into(), "Alliaceae".into()],
            antagonist_families: vec![],
        },
    ]
}

pub fn generate_weather_timeline(days: u32, irrigation_mm: f64, rain_every_n_days: u32) -> Vec<WeatherDay> {
    (1..=days)
        .map(|day_index| {
            let seasonal_wave = ((day_index as f64) * 0.07).sin() * 2.5;
            WeatherDay {
                day_index,
                temp_min_c: 20.5 + seasonal_wave,
                temp_max_c: 31.0 + seasonal_wave,
                rainfall_mm: if rain_every_n_days > 0 && day_index % rain_every_n_days == 0 {
                    12.0
                } else {
                    0.0
                },
                et0_mm: 4.6,
                irrigation_mm,
            }
        })
        .collect()
}
