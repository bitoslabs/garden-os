//! GardenOS Farm & Garden Simulator Engine (`garden-sim`).
//!
//! Pure, deterministic daily-tick engine modeling Growing Degree Days (GDD),
//! soil water balance, companion planting, crop rotation penalties, economics,
//! and Monte Carlo weather/price risk distributions.

use garden_contract::*;

fn stage_from_ratio(ratio: f64) -> GrowthStage {
    if ratio <= 0.0 {
        GrowthStage::Seeded
    } else if ratio < 0.12 {
        GrowthStage::Germinating
    } else if ratio < 0.28 {
        GrowthStage::Seedling
    } else if ratio < 0.55 {
        GrowthStage::Vegetative
    } else if ratio < 0.75 {
        GrowthStage::Flowering
    } else if ratio < 0.95 {
        GrowthStage::Fruiting
    } else {
        GrowthStage::Ready
    }
}

fn sun_multiplier(sun: SunExposure) -> f64 {
    match sun {
        SunExposure::Full => 1.0,
        SunExposure::Partial => 0.78,
        SunExposure::Shade => 0.55,
    }
}

/// Run a deterministic daily-tick simulation for a crop/plot scenario.
pub fn simulate_crop(req: &SimulationRequest) -> SimulationResult {
    let area_m2 = req.area_unit.to_m2(req.area).max(0.0);
    let target_gdd = req.crop.target_gdd.max(1.0);
    let field_capacity = req.soil.field_capacity_mm.max(10.0);
    let mut moisture = req.soil.initial_moisture_mm.clamp(0.0, field_capacity);
    let mut fertility = req.soil.fertility_index.clamp(0.2, 1.0);

    let mut alerts = Vec::new();

    // Companion planting & rotation multipliers.
    let mut ecology_multiplier: f64 = 1.0;
    let mut companion_hits = 0usize;
    for present in &req.companion_families_present {
        if req
            .crop
            .companion_families
            .iter()
            .any(|f| f.eq_ignore_ascii_case(present))
        {
            companion_hits += 1;
        }
        if req
            .crop
            .antagonist_families
            .iter()
            .any(|f| f.eq_ignore_ascii_case(present))
        {
            ecology_multiplier -= 0.08;
            alerts.push(format!(
                "Antagonist family '{}' present — expected yield penalty (-8%).",
                present
            ));
        }
    }
    ecology_multiplier += (companion_hits as f64 * 0.05).min(0.15);

    if let Some(prev) = &req.soil.previous_family
        && !req.crop.family.is_empty()
        && prev.eq_ignore_ascii_case(&req.crop.family)
    {
        ecology_multiplier *= 0.85;
        alerts.push(format!(
            "Continuous '{}' rotation detected — soil disease risk (-15% yield).",
            req.crop.family
        ));
    }

    let env_multiplier = sun_multiplier(req.sun_exposure)
        * (0.5 + 0.5 * req.soil.fertility_index.clamp(0.0, 1.0))
        * ecology_multiplier.clamp(0.35, 1.25);

    let max_total_yield_kg = area_m2 * req.crop.max_yield_kg_per_m2 * env_multiplier;

    let mut cumulative_gdd = 0.0;
    let mut total_water_needed_mm = 0.0;
    let mut total_stress = 0.0;
    let mut drought_days = 0u32;
    let mut heat_days = 0u32;
    let mut days_to_ready = None;
    let mut health_factor = 1.0;
    let mut timeline = Vec::with_capacity(req.weather.len());

    for day in &req.weather {
        let mut extra_water = 0.0;
        for act in req
            .interventions
            .iter()
            .filter(|i| i.day_index == day.day_index)
        {
            if let Some(w) = act.water_mm {
                extra_water += w.max(0.0);
            }
            if let Some(f) = act.fertility_boost {
                fertility = (fertility + f.max(0.0)).min(1.0);
            }
        }
        fertility = (fertility - 0.0025).max(0.25);

        let crop_et = (day.et0_mm.max(0.0)) * req.crop.water_kc.max(0.1);
        total_water_needed_mm += crop_et;

        // Soil water balance.
        moisture = (moisture
            + day.rainfall_mm.max(0.0)
            + day.irrigation_mm.max(0.0)
            + extra_water
            - crop_et)
            .clamp(0.0, field_capacity);

        // Water stress (triggers below 35% of field capacity).
        let drought_threshold = field_capacity * 0.35;
        let water_stress = if moisture < drought_threshold {
            drought_days += 1;
            ((drought_threshold - moisture) / drought_threshold).clamp(0.0, 1.0)
        } else {
            0.0
        };

        // Temperature / GDD and heat stress.
        let avg_temp = (day.temp_min_c + day.temp_max_c) * 0.5;
        let heat_stress = if day.temp_max_c > req.crop.max_temp_c {
            heat_days += 1;
            ((day.temp_max_c - req.crop.max_temp_c) / 10.0).clamp(0.0, 1.0)
        } else {
            0.0
        };

        let daily_stress = (water_stress * 0.7 + heat_stress * 0.5).clamp(0.0, 1.0);
        total_stress += daily_stress;

        // Cumulative stress gradually erodes realizable yield potential.
        let day_weight = 1.0 / (req.weather.len().max(1) as f64);
        health_factor = (health_factor - daily_stress * day_weight * 0.65).clamp(0.2, 1.0);

        // GDD accumulation slowed by stress.
        let raw_gdd = (avg_temp - req.crop.base_temp_c).max(0.0);
        let effective_gdd = raw_gdd * (1.0 - daily_stress * 0.4);
        cumulative_gdd += effective_gdd;

        let ratio = (cumulative_gdd / target_gdd).clamp(0.0, 1.0);
        let stage = stage_from_ratio(ratio);
        if stage == GrowthStage::Ready && days_to_ready.is_none() {
            days_to_ready = Some(day.day_index);
        }

        let projected_yield_kg = max_total_yield_kg * health_factor * ratio;
        timeline.push(DailySimTick {
            day_index: day.day_index,
            stage,
            cumulative_gdd: (cumulative_gdd * 10.0).round() / 10.0,
            progress_pct: (ratio * 100.0).round() as u8,
            soil_moisture_mm: (moisture * 10.0).round() / 10.0,
            stress_index: (daily_stress * 100.0).round() / 100.0,
            projected_yield_kg: (projected_yield_kg * 100.0).round() / 100.0,
        });
    }

    if drought_days > 5 {
        alerts.push(format!(
            "Water deficit detected on {} days — increase irrigation frequency.",
            drought_days
        ));
    }
    if heat_days > 3 {
        alerts.push(format!(
            "Heat stress (> {:.1}°C) on {} days — consider shade cloth or misting.",
            req.crop.max_temp_c, heat_days
        ));
    }

    let final_ratio = (cumulative_gdd / target_gdd).clamp(0.0, 1.0);
    let final_stage = stage_from_ratio(final_ratio);
    let estimated_yield_kg = (max_total_yield_kg * health_factor * final_ratio * 100.0).round() / 100.0;
    let estimated_revenue = (estimated_yield_kg * req.crop.price_per_kg * 100.0).round() / 100.0;
    let estimated_input_cost = (area_m2 * req.crop.input_cost_per_m2 * 100.0).round() / 100.0;
    let estimated_labor_cost =
        (area_m2 * req.crop.labor_hours_per_m2 * req.labor_cost_per_hour * 100.0).round() / 100.0;
    let estimated_net_profit =
        ((estimated_revenue - estimated_input_cost - estimated_labor_cost) * 100.0).round() / 100.0;

    if estimated_net_profit < 0.0 {
        alerts.push(format!(
            "Projected net loss ({:.2} {}) — review input/labor costs or crop spacing.",
            estimated_net_profit, req.currency
        ));
    }

    let average_stress_index = if req.weather.is_empty() {
        0.0
    } else {
        ((total_stress / req.weather.len() as f64) * 100.0).round() / 100.0
    };

    SimulationResult {
        scenario_name: req.scenario_name.clone(),
        area_m2,
        days_to_ready,
        final_stage,
        estimated_yield_kg,
        estimated_revenue,
        estimated_input_cost,
        estimated_labor_cost,
        estimated_net_profit,
        total_water_needed_mm: (total_water_needed_mm * 10.0).round() / 10.0,
        average_stress_index,
        alerts,
        timeline,
    }
}

/// Deterministic XorShift64 PRNG so Monte Carlo results are 100% reproducible across platforms.
struct XorShift64(u64);

impl XorShift64 {
    fn new(seed: u64) -> Self {
        Self(if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed })
    }
    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }
    /// Uniform in [-1.0, 1.0].
    fn next_signed(&mut self) -> f64 {
        let u = (self.next_u64() as f64) / (u64::MAX as f64);
        u * 2.0 - 1.0
    }
}

fn percentile(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let idx = ((sorted.len() - 1) as f64 * p.clamp(0.0, 1.0)).round() as usize;
    sorted[idx]
}

/// Run a deterministic Monte Carlo risk simulation across weather and market price shocks.
pub fn run_monte_carlo(
    req: &SimulationRequest,
    iterations: u32,
    seed: u64,
) -> MonteCarloResult {
    let n = iterations.clamp(10, 2_000);
    let mut rng = XorShift64::new(seed);
    let mut yields = Vec::with_capacity(n as usize);
    let mut profits = Vec::with_capacity(n as usize);
    let mut profitable = 0u32;

    for _ in 0..n {
        let temp_shift = rng.next_signed() * 2.5; // ±2.5 °C seasonal shift
        let rain_factor = 1.0 + rng.next_signed() * 0.4; // 0.6x – 1.4x rainfall
        let price_factor = 1.0 + rng.next_signed() * 0.2; // ±20% farm-gate price

        let mut trial = req.clone();
        trial.crop.price_per_kg = (trial.crop.price_per_kg * price_factor).max(0.0);
        for d in &mut trial.weather {
            d.temp_min_c += temp_shift;
            d.temp_max_c += temp_shift;
            d.rainfall_mm = (d.rainfall_mm * rain_factor).max(0.0);
        }

        let res = simulate_crop(&trial);
        yields.push(res.estimated_yield_kg);
        profits.push(res.estimated_net_profit);
        if res.estimated_net_profit >= 0.0 {
            profitable += 1;
        }
    }

    yields.sort_by(|a, b| a.total_cmp(b));
    profits.sort_by(|a, b| a.total_cmp(b));

    MonteCarloResult {
        scenario_name: req.scenario_name.clone(),
        iterations: n,
        yield_p10_kg: percentile(&yields, 0.10),
        yield_p50_kg: percentile(&yields, 0.50),
        yield_p90_kg: percentile(&yields, 0.90),
        profit_p10: percentile(&profits, 0.10),
        profit_p50: percentile(&profits, 0.50),
        profit_p90: percentile(&profits, 0.90),
        probability_of_profit: ((profitable as f64 / n as f64) * 1000.0).round() / 1000.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_request() -> SimulationRequest {
        let weather = (1..=90)
            .map(|day_index| WeatherDay {
                day_index,
                temp_min_c: 20.0,
                temp_max_c: 30.0,
                rainfall_mm: if day_index % 4 == 0 { 12.0 } else { 0.0 },
                et0_mm: 4.5,
                irrigation_mm: 3.0,
            })
            .collect();

        SimulationRequest {
            scenario_name: "Dry Season Roma Tomatoes".into(),
            area: 1.0,
            area_unit: AreaUnit::Rai, // 1,600 m²
            sun_exposure: SunExposure::Full,
            soil: SoilProfile {
                field_capacity_mm: 120.0,
                initial_moisture_mm: 95.0,
                fertility_index: 0.9,
                previous_family: Some("Leguminosae".into()),
            },
            crop: CropSimProfile {
                crop_id: "crop_tomato".into(),
                name: "Roma Tomato".into(),
                family: "Solanaceae".into(),
                base_temp_c: 10.0,
                optimal_temp_c: 25.0,
                max_temp_c: 34.0,
                target_gdd: 1100.0,
                water_kc: 1.05,
                max_yield_kg_per_m2: 4.5,
                price_per_kg: 1.2,
                input_cost_per_m2: 0.65,
                labor_hours_per_m2: 0.15,
                companion_families: vec!["Lamiaceae".into()],
                antagonist_families: vec!["Brassicaceae".into()],
            },
            companion_families_present: vec!["Lamiaceae".into()],
            labor_cost_per_hour: 4.0,
            currency: "USD".into(),
            weather,
            interventions: vec![],
        }
    }

    #[test]
    fn detects_lao_and_english_plant_archetypes() {
        assert_eq!(detect_plant_archetype("ຜັກກາດ", "", ""), PlantArchetype::Leafy);
        assert_eq!(detect_plant_archetype("ຖົວຝັກຍາວ", "", ""), PlantArchetype::Trellis);
        assert_eq!(detect_plant_archetype("ໝາກແຕງ", "", ""), PlantArchetype::Vine);
        assert_eq!(detect_plant_archetype("Jasmine Rice", "", "Poaceae"), PlantArchetype::Grain);
        assert_eq!(detect_plant_archetype("Monthong Durian", "", ""), PlantArchetype::Tree);
    }

    #[test]
    fn deterministic_crop_simulation_reaches_ready_and_computes_profit() {
        let req = sample_request();
        let res = simulate_crop(&req);
        assert_eq!(res.area_m2, 1600.0);
        assert_eq!(res.final_stage, GrowthStage::Ready);
        assert!(res.days_to_ready.is_some());
        assert!(res.estimated_yield_kg > 5000.0);
        assert!(res.estimated_net_profit > 0.0);
    }

    #[test]
    fn monte_carlo_is_reproducible_and_ordered() {
        let req = sample_request();
        let mc1 = run_monte_carlo(&req, 100, 42);
        let mc2 = run_monte_carlo(&req, 100, 42);
        assert_eq!(mc1, mc2);
        assert!(mc1.yield_p10_kg <= mc1.yield_p50_kg);
        assert!(mc1.yield_p50_kg <= mc1.yield_p90_kg);
        assert!(mc1.profit_p10 <= mc1.profit_p50);
        assert!(mc1.profit_p50 <= mc1.profit_p90);
    }
}
