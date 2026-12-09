//! GardenOS Domain Engine — Pure, deterministic state machine & cross-module invariants.
//!
//! No filesystem, network, or UI dependencies: runs identically on Web (WASM),
//! macOS/Windows/Linux (Tauri), iOS/Android (UniFFI), and Edge CLI.

use garden_contract::*;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

fn entity_ref(kind: GardenKind, id: impl Into<Id>) -> EntityRef {
    EntityRef {
        kind,
        nostr_kind: kind.as_u16(),
        id: id.into(),
    }
}

fn upsert_by_id<T>(list: &mut Vec<T>, item: T, get_id: impl Fn(&T) -> &str) {
    let target_id = get_id(&item).to_string();
    if let Some(existing) = list.iter_mut().find(|x| get_id(x) == target_id) {
        *existing = item;
    } else {
        list.push(item);
    }
}

/// Howard Hinnant's civil-to-days algorithm (days since 1970-01-01).
fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    let y = if month <= 2 { year - 1 } else { year };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u64;
    let m = month as u64;
    let d = day as u64;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + (doe as i64) - 719_468
}

/// Howard Hinnant's days-to-civil algorithm.
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    (year, m as u32, d as u32)
}

fn parse_iso_to_unix_secs(iso: &str) -> Option<i64> {
    let bytes = iso.as_bytes();
    if bytes.len() < 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return None;
    }
    let year: i64 = iso.get(0..4)?.parse().ok()?;
    let month: u32 = iso.get(5..7)?.parse().ok()?;
    let day: u32 = iso.get(8..10)?.parse().ok()?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let days = days_from_civil(year, month, day);
    let mut hour: i64 = 0;
    let mut min: i64 = 0;
    let mut sec: i64 = 0;
    let mut offset_secs: i64 = 0;

    if bytes.len() >= 19 && (bytes[10] == b'T' || bytes[10] == b' ') {
        hour = iso.get(11..13)?.parse().ok()?;
        min = iso.get(14..16)?.parse().ok()?;
        sec = iso.get(17..19)?.parse().ok()?;
        if !(0..24).contains(&hour) || !(0..60).contains(&min) || !(0..60).contains(&sec) {
            return None;
        }
        let rest = &iso[19..];
        let tz = rest.trim_start_matches(|c: char| c == '.' || c.is_ascii_digit());
        if tz.len() >= 6 && (tz.starts_with('+') || tz.starts_with('-')) {
            let sign: i64 = if tz.starts_with('-') { -1 } else { 1 };
            let tz_h: i64 = tz.get(1..3)?.parse().ok()?;
            let tz_m: i64 = tz.get(4..6)?.parse().ok()?;
            offset_secs = sign * (tz_h * 3600 + tz_m * 60);
        }
    }

    Some(days * 86_400 + hour * 3600 + min * 60 + sec - offset_secs)
}

fn unix_secs_to_iso(secs: i64) -> String {
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    let h = rem / 3600;
    let min = (rem % 3600) / 60;
    let s = rem % 60;
    format!("{y:04}-{m:02}-{d:02}T{h:02}:{min:02}:{s:02}Z")
}

fn add_days_iso(iso: &str, days: u32) -> Option<String> {
    let base = parse_iso_to_unix_secs(iso)?;
    Some(unix_secs_to_iso(base + i64::from(days) * 86_400))
}

fn add_hours_iso(iso: &str, hours: u32) -> Option<String> {
    let base = parse_iso_to_unix_secs(iso)?;
    Some(unix_secs_to_iso(base + i64::from(hours) * 3_600))
}

fn is_iso_before(a: &str, b: &str) -> bool {
    match (parse_iso_to_unix_secs(a), parse_iso_to_unix_secs(b)) {
        (Some(ta), Some(tb)) => ta < tb,
        _ => a < b,
    }
}

fn mint_lot_code(harvest: &Harvest, seq: usize) -> String {
    let date_part: String = harvest
        .harvested_at
        .chars()
        .take(10)
        .filter(|c| c.is_ascii_digit())
        .collect();
    let date_tag = if date_part.len() == 8 {
        date_part
    } else {
        "00000000".to_string()
    };
    let plot_tag: String = harvest
        .plot_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(4)
        .collect::<String>()
        .to_uppercase();
    let crop_tag: String = harvest
        .crop_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(4)
        .collect::<String>()
        .to_uppercase();
    format!("LOT-{date_tag}-{plot_tag}-{crop_tag}-{seq:02}")
}

/// Execute a `GardenCommand` against `GardenState`, enforcing all cross-module invariants.
pub fn apply_command(
    state: &mut GardenState,
    command: GardenCommand,
) -> Result<CommandResult, DomainError> {
    let mut affected = Vec::new();
    let mut warnings = Vec::new();

    match command {
        GardenCommand::UpdateFarmProfile(profile) => {
            if profile.name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Farm name cannot be empty".into(),
                });
            }
            if profile.total_area < 0.0 {
                return Err(DomainError::Validation {
                    message: "Farm total area cannot be negative".into(),
                });
            }
            affected.push(entity_ref(GardenKind::FarmProfile, &profile.id));
            state.farm = profile;
        }

        GardenCommand::UpsertPlot(plot) => {
            if plot.area <= 0.0 {
                return Err(DomainError::Validation {
                    message: "Plot area must be greater than zero".into(),
                });
            }
            affected.push(entity_ref(GardenKind::FieldPlot, &plot.id));
            upsert_by_id(&mut state.plots, plot, |p| &p.id);
        }

        GardenCommand::DeletePlot { id } => {
            let before = state.plots.len();
            state.plots.retain(|p| p.id != id);
            if state.plots.len() == before {
                return Err(DomainError::NotFound {
                    entity: "Plot".into(),
                    id,
                });
            }
            affected.push(entity_ref(GardenKind::FieldPlot, id));
        }

        GardenCommand::UpsertCrop(crop) => {
            if crop.days_to_maturity == 0 {
                return Err(DomainError::Validation {
                    message: "daysToMaturity must be at least 1".into(),
                });
            }
            affected.push(entity_ref(GardenKind::CropVariety, &crop.id));
            upsert_by_id(&mut state.crops, crop, |c| &c.id);
        }

        GardenCommand::CreatePlanting(mut planting) => {
            let plot = state
                .plots
                .iter()
                .find(|p| p.id == planting.plot_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "Plot".into(),
                    id: planting.plot_id.clone(),
                })?;

            let crop = state
                .crops
                .iter()
                .find(|c| c.id == planting.crop_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "CropVariety".into(),
                    id: planting.crop_id.clone(),
                })?;

            // Crop rotation check: warn if the plot's previous/active crop shares the same family.
            if let Some(prev_crop_id) = &plot.active_crop_id
                && let Some(prev_crop) = state.crops.iter().find(|c| &c.id == prev_crop_id)
                && !crop.family.is_empty()
                && prev_crop.family.eq_ignore_ascii_case(&crop.family)
            {
                warnings.push(DomainWarning::CropRotationRisk {
                    plot_id: plot.id.clone(),
                    family: crop.family.clone(),
                    message: format!(
                        "Plot '{}' previously grew {} (same family '{}'); consider rotating to reduce soil disease pressure.",
                        plot.name, prev_crop.name, crop.family
                    ),
                });
            }

            if planting.stage_history.is_empty() {
                planting.stage_history.push(StageHistoryEntry {
                    stage: planting.stage,
                    at: planting.planted_at.clone(),
                });
            }
            planting.progress = planting.stage.progress_pct();

            let plot_id = planting.plot_id.clone();
            let crop_id = planting.crop_id.clone();
            affected.push(entity_ref(GardenKind::PlantingRecord, &planting.id));
            upsert_by_id(&mut state.plantings, planting, |p| &p.id);

            if let Some(plot_mut) = state.plots.iter_mut().find(|p| p.id == plot_id) {
                plot_mut.active_crop_id = Some(crop_id);
                affected.push(entity_ref(GardenKind::FieldPlot, &plot_mut.id));
            }
        }

        GardenCommand::AdvancePlantingStage {
            planting_id,
            stage,
            at,
        } => {
            let planting = state
                .plantings
                .iter_mut()
                .find(|p| p.id == planting_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "Planting".into(),
                    id: planting_id.clone(),
                })?;

            planting.stage = stage;
            planting.progress = stage.progress_pct();
            let should_push = planting
                .stage_history
                .last()
                .map(|last| last.stage != stage)
                .unwrap_or(true);
            if should_push {
                planting
                    .stage_history
                    .push(StageHistoryEntry { stage, at });
            }
            affected.push(entity_ref(GardenKind::PlantingRecord, planting_id));
        }

        GardenCommand::LogPlantingActivity(activity) => {
            if !state.plantings.iter().any(|p| p.id == activity.planting_id) {
                return Err(DomainError::NotFound {
                    entity: "Planting".into(),
                    id: activity.planting_id.clone(),
                });
            }

            // Atomic inventory deduction when an input is consumed.
            if let (Some(input_id), Some(qty)) = (&activity.input_id, activity.input_qty) {
                if qty < 0.0 {
                    return Err(DomainError::Validation {
                        message: "inputQty cannot be negative".into(),
                    });
                }
                let item = state
                    .inventory
                    .iter_mut()
                    .find(|i| &i.id == input_id)
                    .ok_or_else(|| DomainError::NotFound {
                        entity: "InventoryItem".into(),
                        id: input_id.clone(),
                    })?;

                if item.stock < qty {
                    return Err(DomainError::InsufficientStock {
                        item_id: item.id.clone(),
                        requested: qty,
                        available: item.stock,
                    });
                }
                item.stock -= qty;
                affected.push(entity_ref(GardenKind::InputInventory, &item.id));
                if item.stock <= item.reorder_level {
                    warnings.push(DomainWarning::LowInventoryStock {
                        item_id: item.id.clone(),
                        name: item.name.clone(),
                        remaining: item.stock,
                        reorder_level: item.reorder_level,
                    });
                }
            }

            affected.push(entity_ref(GardenKind::GrowthLog, &activity.id));
            upsert_by_id(&mut state.activities, activity, |a| &a.id);
        }

        GardenCommand::RecordHarvest {
            harvest,
            close_planting,
            create_lot,
            override_phi_reason,
        } => {
            if harvest.quantity <= 0.0 {
                return Err(DomainError::Validation {
                    message: "Harvest quantity must be positive".into(),
                });
            }
            if !state.plantings.iter().any(|p| p.id == harvest.planting_id) {
                return Err(DomainError::NotFound {
                    entity: "Planting".into(),
                    id: harvest.planting_id.clone(),
                });
            }

            // PHI safety check against active treatments for this planting or plot.
            let mut active_phi_violation: Option<(Id, Id, IsoDate, Option<IsoDate>)> = None;
            for treatment in &state.treatments {
                let applies = match &treatment.planting_id {
                    Some(pid) => pid == &harvest.planting_id,
                    None => treatment.plot_id == harvest.plot_id,
                };
                if !applies {
                    continue;
                }
                // Only treatments applied at or before the harvest date can lock it.
                if is_iso_before(&harvest.harvested_at, &treatment.applied_at) {
                    continue;
                }
                let safe_at = treatment.safe_harvest_at.clone().or_else(|| {
                    if treatment.phi_days > 0 {
                        add_days_iso(&treatment.applied_at, treatment.phi_days)
                    } else {
                        None
                    }
                });
                if let Some(safe_harvest_at) = safe_at
                    && is_iso_before(&harvest.harvested_at, &safe_harvest_at)
                {
                    active_phi_violation = Some((
                        treatment.id.clone(),
                        treatment.plot_id.clone(),
                        safe_harvest_at,
                        treatment.safe_reentry_at.clone(),
                    ));
                    break;
                }
            }

            let mut phi_overridden = false;
            if let Some((treatment_id, plot_id, safe_harvest_at, safe_reentry_at)) =
                active_phi_violation
            {
                let valid_override = override_phi_reason
                    .as_deref()
                    .map(|r| !r.trim().is_empty())
                    .unwrap_or(false);
                if !valid_override {
                    return Err(DomainError::PhiViolation {
                        treatment_id,
                        plot_id,
                        safe_harvest_at,
                        harvested_at: harvest.harvested_at.clone(),
                    });
                }
                phi_overridden = true;
                warnings.push(DomainWarning::PhiLockActive {
                    treatment_id,
                    plot_id,
                    planting_id: Some(harvest.planting_id.clone()),
                    safe_harvest_at,
                    safe_reentry_at,
                });
            }

            if close_planting
                && let Some(planting) = state
                    .plantings
                    .iter_mut()
                    .find(|p| p.id == harvest.planting_id)
            {
                planting.stage = GrowthStage::Harvested;
                planting.progress = 100;
                if planting
                    .stage_history
                    .last()
                    .map(|h| h.stage != GrowthStage::Harvested)
                    .unwrap_or(true)
                {
                    planting.stage_history.push(StageHistoryEntry {
                        stage: GrowthStage::Harvested,
                        at: harvest.harvested_at.clone(),
                    });
                }
                affected.push(entity_ref(GardenKind::PlantingRecord, &planting.id));
            }

            if create_lot {
                let lot_id = format!("lot_{}", harvest.id);
                let lot_code = mint_lot_code(&harvest, state.harvest_lots.len() + 1);
                let lot = HarvestLot {
                    id: lot_id.clone(),
                    lot_code,
                    harvest_id: harvest.id.clone(),
                    crop_id: harvest.crop_id.clone(),
                    plot_id: harvest.plot_id.clone(),
                    initial_qty: harvest.quantity,
                    remaining_qty: harvest.quantity,
                    packed_qty: 0.0,
                    shrinkage_qty: 0.0,
                    unit: harvest.unit,
                    quality: harvest.quality,
                    harvested_at: harvest.harvested_at.clone(),
                    expires_at: None,
                    phi_verified: !phi_overridden,
                    storage_location: None,
                    notes: override_phi_reason
                        .as_deref()
                        .filter(|r| !r.trim().is_empty())
                        .map(|r| format!("PHI override: {r}")),
                };
                affected.push(entity_ref(GardenKind::HarvestLot, &lot_id));
                upsert_by_id(&mut state.harvest_lots, lot, |l| &l.id);
            }

            affected.push(entity_ref(GardenKind::HarvestRecord, &harvest.id));
            upsert_by_id(&mut state.harvests, harvest, |h| &h.id);
        }

        GardenCommand::UpsertOrchard(orchard) => {
            affected.push(entity_ref(GardenKind::Orchard, &orchard.id));
            upsert_by_id(&mut state.orchards, orchard, |o| &o.id);
        }

        GardenCommand::UpsertOrchardTree(tree) => {
            if !state.orchards.iter().any(|o| o.id == tree.orchard_id) {
                return Err(DomainError::NotFound {
                    entity: "Orchard".into(),
                    id: tree.orchard_id.clone(),
                });
            }
            affected.push(entity_ref(GardenKind::OrchardTree, &tree.id));
            upsert_by_id(&mut state.orchard_trees, tree, |t| &t.id);
        }

        GardenCommand::LogTreeHarvest(harvest) => {
            if !state.orchard_trees.iter().any(|t| t.id == harvest.tree_id) {
                return Err(DomainError::NotFound {
                    entity: "OrchardTree".into(),
                    id: harvest.tree_id.clone(),
                });
            }
            affected.push(entity_ref(GardenKind::TreeHarvest, &harvest.id));
            upsert_by_id(&mut state.tree_harvests, harvest, |h| &h.id);
        }

        GardenCommand::UpsertTask(task) => {
            affected.push(entity_ref(GardenKind::Task, &task.id));
            upsert_by_id(&mut state.tasks, task, |t| &t.id);
        }

        GardenCommand::UpsertInventoryItem(item) => {
            if item.stock < 0.0 {
                return Err(DomainError::Validation {
                    message: "Inventory stock cannot be negative".into(),
                });
            }
            if item.stock <= item.reorder_level {
                warnings.push(DomainWarning::LowInventoryStock {
                    item_id: item.id.clone(),
                    name: item.name.clone(),
                    remaining: item.stock,
                    reorder_level: item.reorder_level,
                });
            }
            affected.push(entity_ref(GardenKind::InputInventory, &item.id));
            upsert_by_id(&mut state.inventory, item, |i| &i.id);
        }

        GardenCommand::AdjustInventoryStock { item_id, delta } => {
            let item = state
                .inventory
                .iter_mut()
                .find(|i| i.id == item_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "InventoryItem".into(),
                    id: item_id.clone(),
                })?;
            let next = item.stock + delta;
            if next < 0.0 {
                return Err(DomainError::InsufficientStock {
                    item_id: item.id.clone(),
                    requested: -delta,
                    available: item.stock,
                });
            }
            item.stock = next;
            if item.stock <= item.reorder_level {
                warnings.push(DomainWarning::LowInventoryStock {
                    item_id: item.id.clone(),
                    name: item.name.clone(),
                    remaining: item.stock,
                    reorder_level: item.reorder_level,
                });
            }
            affected.push(entity_ref(GardenKind::InputInventory, item_id));
        }

        GardenCommand::UpsertFarmAsset(asset) => {
            affected.push(entity_ref(GardenKind::FarmAsset, &asset.id));
            upsert_by_id(&mut state.assets, asset, |a| &a.id);
        }

        GardenCommand::LogMaintenance(log) => {
            if !state.assets.iter().any(|a| a.id == log.asset_id) {
                return Err(DomainError::NotFound {
                    entity: "FarmAsset".into(),
                    id: log.asset_id.clone(),
                });
            }
            affected.push(entity_ref(GardenKind::MaintenanceLog, &log.id));
            upsert_by_id(&mut state.maintenance_logs, log, |m| &m.id);
        }

        GardenCommand::RecordFinance(record) => {
            if record.amount < 0.0 {
                return Err(DomainError::Validation {
                    message: "Finance record amount must be non-negative".into(),
                });
            }
            let kind = match record.finance_type {
                FinanceType::Expense => GardenKind::ExpenseRecord,
                FinanceType::Income => GardenKind::IncomeRecord,
            };
            affected.push(entity_ref(kind, &record.id));
            upsert_by_id(&mut state.finance, record, |f| &f.id);
        }

        GardenCommand::UpsertLivestock(animal) => {
            affected.push(entity_ref(GardenKind::LivestockProfile, &animal.id));
            upsert_by_id(&mut state.livestock, animal, |l| &l.id);
        }

        GardenCommand::RecordLivestockMovement {
            mut movement,
            generate_finance,
        } => {
            let animal = state
                .livestock
                .iter_mut()
                .find(|a| a.id == movement.animal_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "LivestockProfile".into(),
                    id: movement.animal_id.clone(),
                })?;

            match movement.movement_type {
                LivestockMovementType::Purchase
                | LivestockMovementType::Birth
                | LivestockMovementType::TransferIn => {
                    animal.count = animal.count.saturating_add(movement.count);
                    animal.status = LivestockStatus::Active;
                }
                LivestockMovementType::Sale
                | LivestockMovementType::Death
                | LivestockMovementType::TransferOut => {
                    if movement.movement_type == LivestockMovementType::Sale
                        && let Some(until) = &animal.withdrawal_until
                        && is_iso_before(&movement.date, until)
                    {
                        return Err(DomainError::WithdrawalViolation {
                            animal_id: animal.id.clone(),
                            withdrawal_until: until.clone(),
                            action_date: movement.date.clone(),
                        });
                    }
                    if animal.count < movement.count {
                        return Err(DomainError::InsufficientHeadCount {
                            animal_id: animal.id.clone(),
                            requested: movement.count,
                            available: animal.count,
                        });
                    }
                    animal.count -= movement.count;
                    if animal.count == 0 {
                        animal.status = match movement.movement_type {
                            LivestockMovementType::Sale => LivestockStatus::Sold,
                            LivestockMovementType::Death => LivestockStatus::Deceased,
                            LivestockMovementType::TransferOut => LivestockStatus::Transferred,
                            _ => LivestockStatus::Active,
                        };
                        warnings.push(DomainWarning::LivestockCountDepleted {
                            animal_id: animal.id.clone(),
                            name: animal.name.clone(),
                        });
                    }
                }
                LivestockMovementType::Adjustment => {
                    animal.count = movement.count;
                }
            }

            let animal_name = animal.name.clone();
            affected.push(entity_ref(GardenKind::LivestockProfile, &animal.id));

            // Atomic linked FinanceRecord generation for sales & purchases.
            if generate_finance {
                let amount = movement
                    .total_amount
                    .or_else(|| movement.unit_price.map(|u| u * movement.count as f64));
                if let Some(amount) = amount.filter(|&a| a > 0.0) {
                    let finance_type = match movement.movement_type {
                        LivestockMovementType::Sale => Some(FinanceType::Income),
                        LivestockMovementType::Purchase => Some(FinanceType::Expense),
                        _ => None,
                    };
                    if let Some(ft) = finance_type {
                        let fin_id = movement
                            .finance_id
                            .clone()
                            .unwrap_or_else(|| format!("fin_{}", movement.id));
                        movement.finance_id = Some(fin_id.clone());
                        let record = FinanceRecord {
                            id: fin_id.clone(),
                            finance_type: ft,
                            category: "livestock".into(),
                            amount,
                            currency: movement
                                .currency
                                .clone()
                                .unwrap_or_else(|| "USD".into()),
                            date: movement.date.clone(),
                            description: Some(format!(
                                "Livestock {:?}: {} (x{})",
                                movement.movement_type, animal_name, movement.count
                            )),
                            plot_id: None,
                            crop_id: None,
                            planting_id: None,
                            source_type: Some("livestock".into()),
                            source_id: Some(movement.id.clone()),
                        };
                        let kind = match ft {
                            FinanceType::Expense => GardenKind::ExpenseRecord,
                            FinanceType::Income => GardenKind::IncomeRecord,
                        };
                        affected.push(entity_ref(kind, &fin_id));
                        upsert_by_id(&mut state.finance, record, |f| &f.id);
                    }
                }
            }

            affected.push(entity_ref(GardenKind::LivestockMovement, &movement.id));
            upsert_by_id(&mut state.livestock_movements, movement, |m| &m.id);
        }

        // --- Phase 1: Agronomy, PHI/REI Safety, Irrigation, Soil & Packhouse ---
        GardenCommand::LogPestSighting(sighting) => {
            if sighting.pest_name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Pest name cannot be empty".into(),
                });
            }
            if !state.plots.iter().any(|p| p.id == sighting.plot_id) {
                return Err(DomainError::NotFound {
                    entity: "Plot".into(),
                    id: sighting.plot_id.clone(),
                });
            }
            if let Some(pid) = &sighting.planting_id
                && !state.plantings.iter().any(|p| &p.id == pid)
            {
                return Err(DomainError::NotFound {
                    entity: "Planting".into(),
                    id: pid.clone(),
                });
            }
            if let Some(pct) = sighting.affected_pct
                && !(0.0..=100.0).contains(&pct)
            {
                return Err(DomainError::Validation {
                    message: "affectedPct must be between 0 and 100".into(),
                });
            }
            affected.push(entity_ref(GardenKind::PestSighting, &sighting.id));
            upsert_by_id(&mut state.pest_sightings, sighting, |s| &s.id);
        }

        GardenCommand::LogTreatment(mut treatment) => {
            if !state.plots.iter().any(|p| p.id == treatment.plot_id) {
                return Err(DomainError::NotFound {
                    entity: "Plot".into(),
                    id: treatment.plot_id.clone(),
                });
            }
            if let Some(pid) = &treatment.planting_id
                && !state.plantings.iter().any(|p| &p.id == pid)
            {
                return Err(DomainError::NotFound {
                    entity: "Planting".into(),
                    id: pid.clone(),
                });
            }

            // Atomic inventory deduction when input_id + dosage are provided.
            if let (Some(input_id), Some(dosage)) = (&treatment.input_id, treatment.dosage) {
                if dosage < 0.0 {
                    return Err(DomainError::Validation {
                        message: "Treatment dosage cannot be negative".into(),
                    });
                }
                let item = state
                    .inventory
                    .iter_mut()
                    .find(|i| &i.id == input_id)
                    .ok_or_else(|| DomainError::NotFound {
                        entity: "InventoryItem".into(),
                        id: input_id.clone(),
                    })?;
                if item.stock < dosage {
                    return Err(DomainError::InsufficientStock {
                        item_id: item.id.clone(),
                        requested: dosage,
                        available: item.stock,
                    });
                }
                item.stock -= dosage;
                affected.push(entity_ref(GardenKind::InputInventory, &item.id));
                if item.stock <= item.reorder_level {
                    warnings.push(DomainWarning::LowInventoryStock {
                        item_id: item.id.clone(),
                        name: item.name.clone(),
                        remaining: item.stock,
                        reorder_level: item.reorder_level,
                    });
                }
            }

            // Compute safe harvest (PHI) & safe worker re-entry (REI) timestamps if not supplied.
            if treatment.safe_harvest_at.is_none() && treatment.phi_days > 0 {
                treatment.safe_harvest_at = add_days_iso(&treatment.applied_at, treatment.phi_days);
            }
            if treatment.safe_reentry_at.is_none() && treatment.rei_hours > 0 {
                treatment.safe_reentry_at =
                    add_hours_iso(&treatment.applied_at, treatment.rei_hours);
            }

            if treatment.phi_days > 0
                || treatment.rei_hours > 0
                || treatment.safe_harvest_at.is_some()
            {
                let safe_harvest_at = treatment
                    .safe_harvest_at
                    .clone()
                    .unwrap_or_else(|| treatment.applied_at.clone());
                warnings.push(DomainWarning::PhiLockActive {
                    treatment_id: treatment.id.clone(),
                    plot_id: treatment.plot_id.clone(),
                    planting_id: treatment.planting_id.clone(),
                    safe_harvest_at,
                    safe_reentry_at: treatment.safe_reentry_at.clone(),
                });
            }

            affected.push(entity_ref(GardenKind::TreatmentRecord, &treatment.id));
            upsert_by_id(&mut state.treatments, treatment, |t| &t.id);
        }

        GardenCommand::UpsertIrrigationSchedule(schedule) => {
            if !state.plots.iter().any(|p| p.id == schedule.plot_id) {
                return Err(DomainError::NotFound {
                    entity: "Plot".into(),
                    id: schedule.plot_id.clone(),
                });
            }
            if schedule.frequency_days == 0 {
                return Err(DomainError::Validation {
                    message: "Irrigation frequencyDays must be at least 1".into(),
                });
            }
            if schedule.volume_liters < 0.0 {
                return Err(DomainError::Validation {
                    message: "Irrigation volumeLiters cannot be negative".into(),
                });
            }
            affected.push(entity_ref(GardenKind::IrrigationSchedule, &schedule.id));
            upsert_by_id(&mut state.irrigation_schedules, schedule, |s| &s.id);
        }

        GardenCommand::LogSoilTest(test) => {
            if !state.plots.iter().any(|p| p.id == test.plot_id) {
                return Err(DomainError::NotFound {
                    entity: "Plot".into(),
                    id: test.plot_id.clone(),
                });
            }
            if !(0.0..=14.0).contains(&test.ph) {
                return Err(DomainError::Validation {
                    message: "Soil pH must be between 0 and 14".into(),
                });
            }
            affected.push(entity_ref(GardenKind::SoilTest, &test.id));
            upsert_by_id(&mut state.soil_tests, test, |s| &s.id);
        }

        GardenCommand::PackHarvestLot {
            lot_id,
            sku_id,
            packed_qty,
            shrinkage_qty,
        } => {
            if packed_qty < 0.0 || shrinkage_qty < 0.0 || (packed_qty + shrinkage_qty) <= 0.0 {
                return Err(DomainError::Validation {
                    message: "packedQty and shrinkageQty must be non-negative and sum to > 0"
                        .into(),
                });
            }
            let total_deducted = packed_qty + shrinkage_qty;

            let lot_idx = state
                .harvest_lots
                .iter()
                .position(|l| l.id == lot_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "HarvestLot".into(),
                    id: lot_id.clone(),
                })?;
            let sku_idx = state
                .product_skus
                .iter()
                .position(|s| s.id == sku_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "ProductSku".into(),
                    id: sku_id.clone(),
                })?;

            if state.harvest_lots[lot_idx].remaining_qty < total_deducted {
                return Err(DomainError::InsufficientStock {
                    item_id: lot_id,
                    requested: total_deducted,
                    available: state.harvest_lots[lot_idx].remaining_qty,
                });
            }

            let lot = &mut state.harvest_lots[lot_idx];
            lot.remaining_qty -= total_deducted;
            lot.packed_qty += packed_qty;
            lot.shrinkage_qty += shrinkage_qty;

            let sku = &mut state.product_skus[sku_idx];
            sku.available_stock += packed_qty;
            if !sku.linked_lot_ids.contains(&lot_id) {
                sku.linked_lot_ids.push(lot_id.clone());
            }

            affected.push(entity_ref(GardenKind::HarvestLot, lot_id));
            affected.push(entity_ref(GardenKind::MarketListing, sku_id));
        }

        // --- Phase 2: Farmer Sales, POS, Packhouse SKUs, CRM & Market Quotes ---
        GardenCommand::UpsertCustomer(customer) => {
            if customer.name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Customer name cannot be empty".into(),
                });
            }
            affected.push(entity_ref(GardenKind::Customer, &customer.id));
            upsert_by_id(&mut state.customers, customer, |c| &c.id);
        }

        GardenCommand::UpsertProductSku(sku) => {
            if sku.name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "ProductSku name cannot be empty".into(),
                });
            }
            if sku.retail_price < 0.0 || sku.available_stock < 0.0 {
                return Err(DomainError::Validation {
                    message: "ProductSku price and stock must be non-negative".into(),
                });
            }
            affected.push(entity_ref(GardenKind::MarketListing, &sku.id));
            upsert_by_id(&mut state.product_skus, sku, |s| &s.id);
        }

        GardenCommand::CreateSaleOrder {
            mut order,
            generate_finance,
        } => {
            if order.items.is_empty() {
                return Err(DomainError::Validation {
                    message: "SaleOrder must contain at least one item".into(),
                });
            }
            if let Some(cid) = &order.customer_id
                && !state.customers.iter().any(|c| &c.id == cid)
            {
                return Err(DomainError::NotFound {
                    entity: "Customer".into(),
                    id: cid.clone(),
                });
            }

            // Pass 1: Validate all SKUs and optional linked HarvestLots before mutating state.
            let mut sku_deductions: std::collections::BTreeMap<Id, f64> =
                std::collections::BTreeMap::new();
            let mut lot_deductions: std::collections::BTreeMap<Id, f64> =
                std::collections::BTreeMap::new();

            for item in &order.items {
                let effective_qty = item.actual_weight.unwrap_or(item.qty);
                if effective_qty <= 0.0 {
                    return Err(DomainError::Validation {
                        message: "SaleOrder item quantity/weight must be positive".into(),
                    });
                }
                *sku_deductions.entry(item.sku_id.clone()).or_insert(0.0) += effective_qty;
                if let Some(lot_id) = &item.lot_id {
                    *lot_deductions.entry(lot_id.clone()).or_insert(0.0) += effective_qty;
                }
            }

            for (sku_id, req_qty) in &sku_deductions {
                let sku = state
                    .product_skus
                    .iter()
                    .find(|s| &s.id == sku_id)
                    .ok_or_else(|| DomainError::NotFound {
                        entity: "ProductSku".into(),
                        id: sku_id.clone(),
                    })?;
                if sku.available_stock < *req_qty {
                    return Err(DomainError::InsufficientStock {
                        item_id: sku.id.clone(),
                        requested: *req_qty,
                        available: sku.available_stock,
                    });
                }
            }

            for (lot_id, req_qty) in &lot_deductions {
                let lot = state
                    .harvest_lots
                    .iter()
                    .find(|l| &l.id == lot_id)
                    .ok_or_else(|| DomainError::NotFound {
                        entity: "HarvestLot".into(),
                        id: lot_id.clone(),
                    })?;
                if lot.remaining_qty < *req_qty {
                    return Err(DomainError::InsufficientStock {
                        item_id: lot.id.clone(),
                        requested: *req_qty,
                        available: lot.remaining_qty,
                    });
                }
            }

            // Pass 2: Atomically deduct SKU stock and linked HarvestLot stock.
            for (sku_id, req_qty) in &sku_deductions {
                if let Some(sku) = state.product_skus.iter_mut().find(|s| &s.id == sku_id) {
                    sku.available_stock -= *req_qty;
                    affected.push(entity_ref(GardenKind::MarketListing, &sku.id));
                }
            }
            for (lot_id, req_qty) in &lot_deductions {
                if let Some(lot) = state.harvest_lots.iter_mut().find(|l| &l.id == lot_id) {
                    lot.remaining_qty -= *req_qty;
                    affected.push(entity_ref(GardenKind::HarvestLot, &lot.id));
                }
            }

            // Generate linked Income FinanceRecord when requested and paid.
            if generate_finance && order.payment_status == PaymentStatus::Paid && order.total > 0.0
            {
                let fin_id = order
                    .finance_id
                    .clone()
                    .unwrap_or_else(|| format!("fin_{}", order.id));
                order.finance_id = Some(fin_id.clone());
                let record = FinanceRecord {
                    id: fin_id.clone(),
                    finance_type: FinanceType::Income,
                    category: "sales".into(),
                    amount: order.total,
                    currency: order.currency.clone(),
                    date: order.ordered_at.clone(),
                    description: Some(format!(
                        "Sale Order {} ({:?})",
                        order.order_number, order.channel
                    )),
                    plot_id: None,
                    crop_id: None,
                    planting_id: None,
                    source_type: Some("sale_order".into()),
                    source_id: Some(order.id.clone()),
                };
                affected.push(entity_ref(GardenKind::IncomeRecord, &fin_id));
                upsert_by_id(&mut state.finance, record, |f| &f.id);
            }

            affected.push(entity_ref(GardenKind::MarketOrder, &order.id));
            upsert_by_id(&mut state.sale_orders, order, |o| &o.id);
        }

        GardenCommand::LogPriceQuote(quote) => {
            if quote.market_name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "PriceQuote marketName cannot be empty".into(),
                });
            }
            if quote.price_per_unit < 0.0 {
                return Err(DomainError::Validation {
                    message: "PriceQuote pricePerUnit must be non-negative".into(),
                });
            }
            affected.push(entity_ref(GardenKind::PriceQuote, &quote.id));
            upsert_by_id(&mut state.price_quotes, quote, |q| &q.id);
        }

        // --- Phase 3: CSA Subscriptions & Precision Livestock (PLF) ---
        GardenCommand::UpsertCsaSubscription(sub) => {
            if sub.plan_name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "CSA subscription planName cannot be empty".into(),
                });
            }
            if sub.price_per_box < 0.0 {
                return Err(DomainError::Validation {
                    message: "CSA subscription pricePerBox must be non-negative".into(),
                });
            }
            if !state.customers.iter().any(|c| c.id == sub.customer_id) {
                return Err(DomainError::NotFound {
                    entity: "Customer".into(),
                    id: sub.customer_id.clone(),
                });
            }
            affected.push(entity_ref(GardenKind::CsaSubscription, &sub.id));
            upsert_by_id(&mut state.csa_subscriptions, sub, |s| &s.id);
        }

        GardenCommand::ToggleCsaSkipDate {
            subscription_id,
            date,
        } => {
            if date.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Skip date cannot be empty".into(),
                });
            }
            let sub = state
                .csa_subscriptions
                .iter_mut()
                .find(|s| s.id == subscription_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "CsaSubscription".into(),
                    id: subscription_id.clone(),
                })?;
            if let Some(pos) = sub.skip_dates.iter().position(|d| d == &date) {
                sub.skip_dates.remove(pos);
            } else {
                sub.skip_dates.push(date);
                sub.skip_dates.sort();
            }
            affected.push(entity_ref(GardenKind::CsaSubscription, subscription_id));
        }

        GardenCommand::LogLivestockHealth(log) => {
            let animal = state
                .livestock
                .iter_mut()
                .find(|a| a.id == log.animal_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "LivestockProfile".into(),
                    id: log.animal_id.clone(),
                })?;

            if let Some(days) = log.withdrawal_days.filter(|&d| d > 0) {
                let until = add_days_iso(&log.date, days).unwrap_or_else(|| log.date.clone());
                let should_update = animal
                    .withdrawal_until
                    .as_deref()
                    .map(|existing| is_iso_before(existing, &until))
                    .unwrap_or(true);
                if should_update {
                    animal.withdrawal_until = Some(until.clone());
                }
                warnings.push(DomainWarning::WithdrawalPeriodActive {
                    animal_id: animal.id.clone(),
                    name: animal.name.clone(),
                    withdrawal_until: animal
                        .withdrawal_until
                        .clone()
                        .unwrap_or(until),
                });
                affected.push(entity_ref(GardenKind::LivestockProfile, &animal.id));
            }

            affected.push(entity_ref(GardenKind::LivestockHealthLog, &log.id));
            upsert_by_id(&mut state.livestock_health, log, |h| &h.id);
        }

        GardenCommand::LogLivestockFeed(log) => {
            if log.quantity_kg <= 0.0 {
                return Err(DomainError::Validation {
                    message: "Livestock feed quantityKg must be positive".into(),
                });
            }
            if !state.livestock.iter().any(|a| a.id == log.animal_id) {
                return Err(DomainError::NotFound {
                    entity: "LivestockProfile".into(),
                    id: log.animal_id.clone(),
                });
            }
            if let Some(input_id) = &log.input_id {
                let item = state
                    .inventory
                    .iter_mut()
                    .find(|i| &i.id == input_id)
                    .ok_or_else(|| DomainError::NotFound {
                        entity: "InventoryItem".into(),
                        id: input_id.clone(),
                    })?;
                if item.stock < log.quantity_kg {
                    return Err(DomainError::InsufficientStock {
                        item_id: item.id.clone(),
                        requested: log.quantity_kg,
                        available: item.stock,
                    });
                }
                item.stock -= log.quantity_kg;
                affected.push(entity_ref(GardenKind::InputInventory, &item.id));
                if item.stock <= item.reorder_level {
                    warnings.push(DomainWarning::LowInventoryStock {
                        item_id: item.id.clone(),
                        name: item.name.clone(),
                        remaining: item.stock,
                        reorder_level: item.reorder_level,
                    });
                }
            }
            affected.push(entity_ref(GardenKind::LivestockFeedLog, &log.id));
            upsert_by_id(&mut state.livestock_feed, log, |f| &f.id);
        }

        // --- Phase 4: Crew/RBAC, IoT/CEA Telemetry, Cold Chain & Compliance ---
        GardenCommand::UpsertWorker(worker) => {
            if worker.name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Worker name cannot be empty".into(),
                });
            }
            if let Some(rate) = worker.hourly_rate
                && rate < 0.0
            {
                return Err(DomainError::Validation {
                    message: "Worker hourlyRate cannot be negative".into(),
                });
            }
            affected.push(entity_ref(GardenKind::WorkerProfile, &worker.id));
            upsert_by_id(&mut state.workers, worker, |w| &w.id);
        }

        GardenCommand::LogLabor {
            mut log,
            generate_finance,
        } => {
            if log.hours < 0.0 || log.total_cost < 0.0 {
                return Err(DomainError::Validation {
                    message: "Labor hours and totalCost must be non-negative".into(),
                });
            }
            let worker_name = state
                .workers
                .iter()
                .find(|w| w.id == log.worker_id)
                .map(|w| w.name.clone())
                .ok_or_else(|| DomainError::NotFound {
                    entity: "WorkerProfile".into(),
                    id: log.worker_id.clone(),
                })?;

            if generate_finance && log.total_cost > 0.0 {
                let fin_id = log
                    .finance_id
                    .clone()
                    .unwrap_or_else(|| format!("fin_{}", log.id));
                log.finance_id = Some(fin_id.clone());
                let record = FinanceRecord {
                    id: fin_id.clone(),
                    finance_type: FinanceType::Expense,
                    category: "labor".into(),
                    amount: log.total_cost,
                    currency: log.currency.clone(),
                    date: log.date.clone(),
                    description: Some(format!("Labor: {} ({:.1}h)", worker_name, log.hours)),
                    plot_id: log.plot_id.clone(),
                    crop_id: log.crop_id.clone(),
                    planting_id: None,
                    source_type: Some("labor_log".into()),
                    source_id: Some(log.id.clone()),
                };
                affected.push(entity_ref(GardenKind::ExpenseRecord, &fin_id));
                upsert_by_id(&mut state.finance, record, |f| &f.id);
            }

            affected.push(entity_ref(GardenKind::LaborLog, &log.id));
            upsert_by_id(&mut state.labor_logs, log, |l| &l.id);
        }

        GardenCommand::LogSensorReading(reading) => {
            if reading.device_id.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "SensorReading deviceId cannot be empty".into(),
                });
            }
            if let Some(pid) = &reading.plot_id
                && !state.plots.iter().any(|p| &p.id == pid)
            {
                return Err(DomainError::NotFound {
                    entity: "Plot".into(),
                    id: pid.clone(),
                });
            }
            affected.push(entity_ref(GardenKind::SensorReading, &reading.id));
            upsert_by_id(&mut state.sensor_readings, reading, |r| &r.id);
        }

        GardenCommand::LogColdChain(mut log) => {
            if log.storage_location.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "ColdChainLog storageLocation cannot be empty".into(),
                });
            }
            if let Some(lid) = &log.lot_id
                && !state.harvest_lots.iter().any(|l| &l.id == lid)
            {
                return Err(DomainError::NotFound {
                    entity: "HarvestLot".into(),
                    id: lid.clone(),
                });
            }
            log.alert_triggered = log.temp_c > log.max_temp_c;
            if log.alert_triggered {
                warnings.push(DomainWarning::ColdChainBreak {
                    log_id: log.id.clone(),
                    storage_location: log.storage_location.clone(),
                    lot_id: log.lot_id.clone(),
                    temp_c: log.temp_c,
                    max_temp_c: log.max_temp_c,
                });
            }
            affected.push(entity_ref(GardenKind::ColdChainLog, &log.id));
            upsert_by_id(&mut state.cold_chain_logs, log, |c| &c.id);
        }

        GardenCommand::UpsertCertification(cert) => {
            if cert.certificate_no.trim().is_empty() || cert.issuer.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Certification certificateNo and issuer cannot be empty".into(),
                });
            }
            affected.push(entity_ref(GardenKind::Certification, &cert.id));
            upsert_by_id(&mut state.certifications, cert, |c| &c.id);
        }

        GardenCommand::LogCompliance(log) => {
            if log.clause.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "ComplianceLog clause cannot be empty".into(),
                });
            }
            if !state
                .certifications
                .iter()
                .any(|c| c.id == log.certification_id)
            {
                return Err(DomainError::NotFound {
                    entity: "Certification".into(),
                    id: log.certification_id.clone(),
                });
            }
            affected.push(entity_ref(GardenKind::ComplianceLog, &log.id));
            upsert_by_id(&mut state.compliance_logs, log, |c| &c.id);
        }

        // --- Phase 5: Cooperative & Outgrower Settlement Hub ---
        GardenCommand::UpsertOutgrower(member) => {
            if member.name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "Outgrower member name cannot be empty".into(),
                });
            }
            if member.area < 0.0 || member.credit_balance < 0.0 {
                return Err(DomainError::Validation {
                    message: "Outgrower area and creditBalance must be non-negative".into(),
                });
            }
            affected.push(entity_ref(GardenKind::OutgrowerMember, &member.id));
            upsert_by_id(&mut state.outgrowers, member, |m| &m.id);
        }

        GardenCommand::RecordOutgrowerIntake {
            mut intake,
            generate_finance,
        } => {
            if intake.crop_name.trim().is_empty() {
                return Err(DomainError::Validation {
                    message: "OutgrowerIntake cropName cannot be empty".into(),
                });
            }
            if intake.quantity <= 0.0
                || intake.unit_price < 0.0
                || intake.input_credit_deduction < 0.0
                || intake.transport_fee < 0.0
            {
                return Err(DomainError::Validation {
                    message: "OutgrowerIntake quantity must be positive and prices/fees non-negative".into(),
                });
            }

            let member = state
                .outgrowers
                .iter_mut()
                .find(|m| m.id == intake.member_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "OutgrowerMember".into(),
                    id: intake.member_id.clone(),
                })?;

            intake.gross_amount = intake.quantity * intake.unit_price;
            intake.net_payout = (intake.gross_amount
                - intake.input_credit_deduction
                - intake.transport_fee)
                .max(0.0);

            let member_name = member.name.clone();
            if intake.input_credit_deduction > 0.0 {
                member.credit_balance =
                    (member.credit_balance - intake.input_credit_deduction).max(0.0);
                affected.push(entity_ref(GardenKind::OutgrowerMember, &member.id));
            }

            if generate_finance && intake.settled && intake.net_payout > 0.0 {
                let fin_id = intake
                    .finance_id
                    .clone()
                    .unwrap_or_else(|| format!("fin_{}", intake.id));
                intake.finance_id = Some(fin_id.clone());
                let record = FinanceRecord {
                    id: fin_id.clone(),
                    finance_type: FinanceType::Expense,
                    category: "outgrower_payout".into(),
                    amount: intake.net_payout,
                    currency: intake.currency.clone(),
                    date: intake.received_at.clone(),
                    description: Some(format!(
                        "Outgrower payout: {} ({} {:?} {})",
                        member_name, intake.quantity, intake.unit, intake.crop_name
                    )),
                    plot_id: None,
                    crop_id: intake.crop_id.clone(),
                    planting_id: None,
                    source_type: Some("outgrower_intake".into()),
                    source_id: Some(intake.id.clone()),
                };
                affected.push(entity_ref(GardenKind::ExpenseRecord, &fin_id));
                upsert_by_id(&mut state.finance, record, |f| &f.id);
            }

            affected.push(entity_ref(GardenKind::OutgrowerIntake, &intake.id));
            upsert_by_id(&mut state.outgrower_intakes, intake, |i| &i.id);
        }
    }

    Ok(CommandResult { affected, warnings })
}

/// Derived farm-wide summary metrics computed deterministically from `GardenState`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FarmMetrics {
    pub total_plot_area_m2: f64,
    pub active_plantings: usize,
    pub total_orchard_trees: usize,
    pub active_livestock_head_count: u32,
    pub low_stock_items: usize,
    pub total_income: f64,
    pub total_expense: f64,
    pub net_balance: f64,
}

impl FarmMetrics {
    pub fn compute(state: &GardenState) -> Self {
        let total_plot_area_m2 = state
            .plots
            .iter()
            .map(|p| p.area_unit.to_m2(p.area))
            .sum();
        let active_plantings = state
            .plantings
            .iter()
            .filter(|p| p.stage != GrowthStage::Harvested)
            .count();
        let total_orchard_trees = state
            .orchard_trees
            .iter()
            .filter(|t| t.status != TreeStatus::Removed)
            .count();
        let active_livestock_head_count = state
            .livestock
            .iter()
            .filter(|l| l.status == LivestockStatus::Active)
            .map(|l| l.count)
            .sum();
        let low_stock_items = state
            .inventory
            .iter()
            .filter(|i| i.stock <= i.reorder_level)
            .count();
        let mut total_income = 0.0;
        let mut total_expense = 0.0;
        for f in &state.finance {
            match f.finance_type {
                FinanceType::Income => total_income += f.amount,
                FinanceType::Expense => total_expense += f.amount,
            }
        }
        Self {
            total_plot_area_m2,
            active_plantings,
            total_orchard_trees,
            active_livestock_head_count,
            low_stock_items,
            total_income,
            total_expense,
            net_balance: total_income - total_expense,
        }
    }
}

/// Day-grouped task bucket for Weekly/Today Schedule views across all platforms.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TaskScheduleBucket {
    pub date_iso: String,
    pub tasks: Vec<Task>,
}

/// Group tasks by their `due_at` YYYY-MM-DD date (unscheduled tasks fall onto `today_iso`).
pub fn group_tasks_by_day(tasks: &[Task], today_iso: &str) -> Vec<TaskScheduleBucket> {
    let mut buckets: std::collections::BTreeMap<String, Vec<Task>> =
        std::collections::BTreeMap::new();
    for task in tasks {
        let day = task
            .due_at
            .as_deref()
            .filter(|d| d.len() >= 10)
            .map(|d| d[..10].to_string())
            .unwrap_or_else(|| today_iso.to_string());
        buckets.entry(day).or_default().push(task.clone());
    }
    buckets
        .into_iter()
        .map(|(date_iso, tasks)| TaskScheduleBucket { date_iso, tasks })
        .collect()
}

/// Compute Feed Conversion Ratio (`feed_kg / weight_gain_kg`).
/// Returns `None` when `weight_gain_kg <= 0.0` or `feed_kg < 0.0`.
pub fn compute_fcr(feed_kg: f64, weight_gain_kg: f64) -> Option<f64> {
    if feed_kg < 0.0 || weight_gain_kg <= 0.0 {
        return None;
    }
    Some(feed_kg / weight_gain_kg)
}

/// Companion planting compatibility between two botanical crop families.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum CompanionRelation {
    Beneficial,
    Neutral,
    Antagonistic,
}

/// Pure symmetric botanical family companion planting matrix.
pub fn check_companion(family_a: &str, family_b: &str) -> CompanionRelation {
    let a = family_a.trim().to_ascii_lowercase();
    let b = family_b.trim().to_ascii_lowercase();
    if a.is_empty() || b.is_empty() {
        return CompanionRelation::Neutral;
    }
    let (x, y) = if a <= b { (a.as_str(), b.as_str()) } else { (b.as_str(), a.as_str()) };

    match (x, y) {
        // Beneficial pairings
        ("alliaceae", "apiaceae")
        | ("alliaceae", "brassicaceae")
        | ("alliaceae", "solanaceae")
        | ("apiaceae", "brassicaceae")
        | ("apiaceae", "fabaceae")
        | ("apiaceae", "solanaceae")
        | ("asteraceae", "brassicaceae")
        | ("asteraceae", "fabaceae")
        | ("asteraceae", "solanaceae")
        | ("brassicaceae", "fabaceae")
        | ("cucurbitaceae", "fabaceae")
        | ("cucurbitaceae", "poaceae")
        | ("fabaceae", "poaceae")
        | ("fabaceae", "solanaceae")
        | ("lamiaceae", "solanaceae")
        | ("lamiaceae", "brassicaceae") => CompanionRelation::Beneficial,

        // Antagonistic pairings
        ("alliaceae", "fabaceae")
        | ("apiaceae", "cucurbitaceae")
        | ("brassicaceae", "cucurbitaceae")
        | ("brassicaceae", "solanaceae")
        | ("cucurbitaceae", "solanaceae") => CompanionRelation::Antagonistic,

        _ => CompanionRelation::Neutral,
    }
}

/// One staggered round in a generated succession planting plan.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SuccessionRound {
    pub round: u32,
    pub seed_date: IsoDate,
    pub expected_harvest_date: IsoDate,
}

/// Generate staggered seeding and expected harvest dates for `rounds` succession plantings.
pub fn generate_succession_plan(
    start_date: &str,
    interval_days: u32,
    rounds: u32,
    days_to_maturity: u32,
) -> Vec<SuccessionRound> {
    let date_only = start_date.len() == 10;
    let mut plan = Vec::with_capacity(rounds as usize);
    for i in 0..rounds {
        let offset_days = i.saturating_mul(interval_days);
        let Some(seed_full) = add_days_iso(start_date, offset_days) else {
            break;
        };
        let Some(harvest_full) = add_days_iso(&seed_full, days_to_maturity) else {
            break;
        };
        let seed_date = if date_only {
            seed_full[..10].to_string()
        } else {
            seed_full
        };
        let expected_harvest_date = if date_only {
            harvest_full[..10].to_string()
        } else {
            harvest_full
        };
        plan.push(SuccessionRound {
            round: i + 1,
            seed_date,
            expected_harvest_date,
        });
    }
    plan
}

/// Per-crop unit economics computed deterministically from `GardenState`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CropEconomics {
    pub crop_id: Id,
    pub crop_name: String,
    pub harvested_kg: f64,
    pub revenue: f64,
    pub cogs: f64,
    pub gross_margin: f64,
    pub margin_pct: f64,
    pub cost_per_kg: f64,
    pub profit_per_m2: f64,
}

fn qty_to_kg(qty: f64, unit: Unit) -> f64 {
    match unit {
        Unit::Gram => qty / 1_000.0,
        Unit::Kilogram => qty,
        Unit::MetricTon => qty * 1_000.0,
        _ => qty,
    }
}

/// Compute per-crop harvested mass, revenue, direct COGS, margin, cost/kg, and profit/m².
pub fn compute_crop_economics(state: &GardenState) -> Vec<CropEconomics> {
    let mut results = Vec::with_capacity(state.crops.len());

    for crop in &state.crops {
        let harvested_kg: f64 = state
            .harvests
            .iter()
            .filter(|h| h.crop_id == crop.id)
            .map(|h| qty_to_kg(h.quantity, h.unit))
            .sum();

        // Direct income recorded with crop_id
        let mut revenue: f64 = state
            .finance
            .iter()
            .filter(|f| {
                f.finance_type == FinanceType::Income
                    && f.crop_id.as_deref() == Some(crop.id.as_str())
            })
            .map(|f| f.amount)
            .sum();

        // Paid SaleOrder line totals for SKUs linked to this crop
        for order in &state.sale_orders {
            if order.payment_status != PaymentStatus::Paid {
                continue;
            }
            for item in &order.items {
                if let Some(sku) = state.product_skus.iter().find(|s| s.id == item.sku_id)
                    && sku.crop_id.as_deref() == Some(crop.id.as_str())
                {
                    revenue += item.line_total;
                }
            }
        }

        // Direct expenses recorded with crop_id
        let mut cogs: f64 = state
            .finance
            .iter()
            .filter(|f| {
                f.finance_type == FinanceType::Expense
                    && f.crop_id.as_deref() == Some(crop.id.as_str())
            })
            .map(|f| f.amount)
            .sum();

        // Input consumption costs from PlantingActivity and TreatmentRecord on this crop's plantings
        let crop_planting_ids: std::collections::BTreeSet<&str> = state
            .plantings
            .iter()
            .filter(|p| p.crop_id == crop.id)
            .map(|p| p.id.as_str())
            .collect();

        for act in &state.activities {
            if crop_planting_ids.contains(act.planting_id.as_str())
                && let (Some(input_id), Some(qty)) = (&act.input_id, act.input_qty)
                && let Some(inv) = state.inventory.iter().find(|i| &i.id == input_id)
            {
                cogs += qty * inv.cost_per_unit;
            }
        }
        for tr in &state.treatments {
            if let Some(pid) = &tr.planting_id
                && crop_planting_ids.contains(pid.as_str())
                && let (Some(input_id), Some(dosage)) = (&tr.input_id, tr.dosage)
                && let Some(inv) = state.inventory.iter().find(|i| &i.id == input_id)
            {
                cogs += dosage * inv.cost_per_unit;
            }
        }

        let plot_ids: std::collections::BTreeSet<&str> = state
            .plantings
            .iter()
            .filter(|p| p.crop_id == crop.id)
            .map(|p| p.plot_id.as_str())
            .collect();
        let area_m2: f64 = state
            .plots
            .iter()
            .filter(|p| plot_ids.contains(p.id.as_str()))
            .map(|p| p.area_unit.to_m2(p.area))
            .sum();

        let gross_margin = revenue - cogs;
        let margin_pct = if revenue > 0.0 {
            (gross_margin / revenue) * 100.0
        } else {
            0.0
        };
        let cost_per_kg = if harvested_kg > 0.0 {
            cogs / harvested_kg
        } else {
            0.0
        };
        let profit_per_m2 = if area_m2 > 0.0 {
            gross_margin / area_m2
        } else {
            0.0
        };

        results.push(CropEconomics {
            crop_id: crop.id.clone(),
            crop_name: crop.name.clone(),
            harvested_kg,
            revenue,
            cogs,
            gross_margin,
            margin_pct,
            cost_per_kg,
            profit_per_m2,
        });
    }

    results
}

/// Full 24-hour FSMA 204 / GLOBALG.A.P. / ASEAN GAP backward + forward traceability report for a `HarvestLot`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LotTraceReport {
    pub lot: HarvestLot,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plot_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crop_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub harvest: Option<Harvest>,
    pub treatments: Vec<TreatmentRecord>,
    pub phi_verified: bool,
    pub cold_chain_logs: Vec<ColdChainLog>,
    pub cold_chain_breaks: usize,
    pub linked_sku_ids: Vec<Id>,
    pub sale_order_ids: Vec<Id>,
    pub customer_names: Vec<String>,
    pub total_sold_qty: f64,
}

/// Build a deterministic backward + forward trace report for `lot_id` from `GardenState`.
pub fn trace_harvest_lot(state: &GardenState, lot_id: &str) -> Option<LotTraceReport> {
    let lot = state.harvest_lots.iter().find(|l| l.id == lot_id)?.clone();

    let plot_name = state
        .plots
        .iter()
        .find(|p| p.id == lot.plot_id)
        .map(|p| p.name.clone());
    let crop_name = state
        .crops
        .iter()
        .find(|c| c.id == lot.crop_id)
        .map(|c| c.name.clone());
    let harvest = state
        .harvests
        .iter()
        .find(|h| h.id == lot.harvest_id)
        .cloned();

    let planting_id = harvest.as_ref().map(|h| h.planting_id.as_str());
    let treatments: Vec<TreatmentRecord> = state
        .treatments
        .iter()
        .filter(|t| {
            t.plot_id == lot.plot_id
                && (t.planting_id.is_none()
                    || planting_id.is_some_and(|pid| t.planting_id.as_deref() == Some(pid)))
        })
        .cloned()
        .collect();

    let cold_chain_logs: Vec<ColdChainLog> = state
        .cold_chain_logs
        .iter()
        .filter(|c| c.lot_id.as_deref() == Some(lot.id.as_str()))
        .cloned()
        .collect();
    let cold_chain_breaks = cold_chain_logs.iter().filter(|c| c.alert_triggered).count();

    let linked_sku_ids: Vec<Id> = state
        .product_skus
        .iter()
        .filter(|s| s.linked_lot_ids.iter().any(|id| id == &lot.id))
        .map(|s| s.id.clone())
        .collect();

    let mut sale_order_ids: Vec<Id> = Vec::new();
    let mut customer_name_set: std::collections::BTreeSet<String> =
        std::collections::BTreeSet::new();
    let mut total_sold_qty = 0.0;

    for order in &state.sale_orders {
        let mut matched_order = false;
        for item in &order.items {
            let direct_lot = item.lot_id.as_deref() == Some(lot.id.as_str());
            let via_linked_sku =
                item.lot_id.is_none() && linked_sku_ids.iter().any(|sid| sid == &item.sku_id);
            if direct_lot || via_linked_sku {
                matched_order = true;
                total_sold_qty += item.actual_weight.unwrap_or(item.qty);
            }
        }
        if matched_order {
            sale_order_ids.push(order.id.clone());
            if let Some(cid) = &order.customer_id
                && let Some(cust) = state.customers.iter().find(|c| &c.id == cid)
            {
                customer_name_set.insert(cust.name.clone());
            }
        }
    }

    Some(LotTraceReport {
        phi_verified: lot.phi_verified,
        lot,
        plot_name,
        crop_name,
        harvest,
        treatments,
        cold_chain_logs,
        cold_chain_breaks,
        linked_sku_ids,
        sale_order_ids,
        customer_names: customer_name_set.into_iter().collect(),
        total_sold_qty,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn activity_atomically_decrements_inventory_and_warns_low_stock() {
        let mut state = GardenState::default();
        apply_command(
            &mut state,
            GardenCommand::UpsertPlot(Plot {
                id: "plot_1".into(),
                name: "Bed A".into(),
                space_type: SpaceType::Bed,
                area: 10.0,
                area_unit: AreaUnit::SquareMeter,
                soil_type: Some("loam".into()),
                sun_exposure: Some(SunExposure::Full),
                zone: None,
                active_crop_id: None,
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::UpsertCrop(CropVariety {
                id: "crop_1".into(),
                name: "Roma Tomato".into(),
                species: "Solanum lycopersicum".into(),
                family: "Solanaceae".into(),
                days_to_maturity: 75,
                spacing_cm: 45.0,
                season: vec![Season::Dry],
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::CreatePlanting(Planting {
                id: "pl_1".into(),
                plot_id: "plot_1".into(),
                crop_id: "crop_1".into(),
                method: PlantingMethod::Seedling,
                stage: GrowthStage::Seedling,
                quantity: 20.0,
                unit: Unit::Piece,
                planted_at: "2026-01-10T00:00:00Z".into(),
                expected_harvest: None,
                progress: 0,
                stage_history: vec![],
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::UpsertInventoryItem(InventoryItem {
                id: "inv_1".into(),
                name: "Organic Compost".into(),
                category: InputCategory::Fertilizer,
                unit: Unit::Kilogram,
                stock: 12.0,
                reorder_level: 5.0,
                cost_per_unit: 2.5,
                currency: "USD".into(),
                notes: None,
            }),
        )
        .unwrap();

        let res = apply_command(
            &mut state,
            GardenCommand::LogPlantingActivity(PlantingActivity {
                id: "act_1".into(),
                planting_id: "pl_1".into(),
                activity_type: ActivityType::Fertilizing,
                date: "2026-01-15T08:00:00Z".into(),
                note: Some("Top dress".into()),
                input_id: Some("inv_1".into()),
                input_qty: Some(8.0),
                input_unit: Some(Unit::Kilogram),
            }),
        )
        .unwrap();

        assert_eq!(state.inventory[0].stock, 4.0);
        assert!(matches!(
            res.warnings.as_slice(),
            [DomainWarning::LowInventoryStock { remaining, .. }] if (*remaining - 4.0).abs() < 1e-6
        ));
    }

    #[test]
    fn livestock_sale_updates_count_and_creates_finance_record() {
        let mut state = GardenState::default();
        apply_command(
            &mut state,
            GardenCommand::UpsertLivestock(LivestockProfile {
                id: "ani_1".into(),
                name: "Laying Flock".into(),
                species: LivestockSpecies::Chicken,
                breed: Some("Rhode Island Red".into()),
                tag_id: None,
                sex: Some(LivestockSex::Female),
                count: 50,
                birth_date: None,
                parent_animal_id: None,
                status: LivestockStatus::Active,
                withdrawal_until: None,
                notes: None,
            }),
        )
        .unwrap();

        let res = apply_command(
            &mut state,
            GardenCommand::RecordLivestockMovement {
                movement: LivestockMovement {
                    id: "mov_1".into(),
                    animal_id: "ani_1".into(),
                    parent_animal_id: None,
                    movement_type: LivestockMovementType::Sale,
                    count: 10,
                    date: "2026-02-01T10:00:00Z".into(),
                    reason: None,
                    counterparty: Some("Local Market".into()),
                    reference: None,
                    unit_price: Some(12.0),
                    total_amount: None,
                    currency: Some("USD".into()),
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();

        assert_eq!(state.livestock[0].count, 40);
        assert_eq!(state.finance.len(), 1);
        assert_eq!(state.finance[0].amount, 120.0);
        assert_eq!(state.finance[0].finance_type, FinanceType::Income);
        assert_eq!(res.affected.len(), 3);
    }

    fn seed_basic_planting(state: &mut GardenState) {
        apply_command(
            state,
            GardenCommand::UpsertPlot(Plot {
                id: "plot_1".into(),
                name: "North Field".into(),
                space_type: SpaceType::Plot,
                area: 100.0,
                area_unit: AreaUnit::SquareMeter,
                soil_type: Some("loam".into()),
                sun_exposure: Some(SunExposure::Full),
                zone: None,
                active_crop_id: None,
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            state,
            GardenCommand::UpsertCrop(CropVariety {
                id: "crop_tom".into(),
                name: "Roma Tomato".into(),
                species: "Solanum lycopersicum".into(),
                family: "Solanaceae".into(),
                days_to_maturity: 75,
                spacing_cm: 45.0,
                season: vec![Season::Dry],
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            state,
            GardenCommand::CreatePlanting(Planting {
                id: "pl_1".into(),
                plot_id: "plot_1".into(),
                crop_id: "crop_tom".into(),
                method: PlantingMethod::Seedling,
                stage: GrowthStage::Fruiting,
                quantity: 50.0,
                unit: Unit::Piece,
                planted_at: "2026-01-01T00:00:00Z".into(),
                expected_harvest: None,
                progress: 85,
                stage_history: vec![],
                notes: None,
            }),
        )
        .unwrap();
    }

    #[test]
    fn treatment_phi_blocks_harvest_until_safe_or_overridden() {
        let mut state = GardenState::default();
        seed_basic_planting(&mut state);

        apply_command(
            &mut state,
            GardenCommand::UpsertInventoryItem(InventoryItem {
                id: "inv_spray".into(),
                name: "Copper Fungicide".into(),
                category: InputCategory::Pesticide,
                unit: Unit::Milliliter,
                stock: 500.0,
                reorder_level: 100.0,
                cost_per_unit: 0.05,
                currency: "USD".into(),
                notes: None,
            }),
        )
        .unwrap();

        let treat_res = apply_command(
            &mut state,
            GardenCommand::LogTreatment(TreatmentRecord {
                id: "tr_1".into(),
                plot_id: "plot_1".into(),
                planting_id: Some("pl_1".into()),
                sighting_id: None,
                input_id: Some("inv_spray".into()),
                product_name: Some("Copper Fungicide".into()),
                dosage: Some(250.0),
                unit: Some(Unit::Milliliter),
                applied_at: "2026-03-01T08:00:00Z".into(),
                phi_days: 7,
                rei_hours: 24,
                safe_harvest_at: None,
                safe_reentry_at: None,
                applicator: Some("Somchai".into()),
                notes: None,
            }),
        )
        .unwrap();

        // Inventory deducted atomically & timestamps computed.
        assert_eq!(state.inventory[0].stock, 250.0);
        assert_eq!(
            state.treatments[0].safe_harvest_at.as_deref(),
            Some("2026-03-08T08:00:00Z")
        );
        assert_eq!(
            state.treatments[0].safe_reentry_at.as_deref(),
            Some("2026-03-02T08:00:00Z")
        );
        assert!(treat_res.warnings.iter().any(|w| matches!(
            w,
            DomainWarning::PhiLockActive { treatment_id, .. } if treatment_id == "tr_1"
        )));

        // Harvest on day 3 (2026-03-04) without override must fail with PhiViolation.
        let err = apply_command(
            &mut state,
            GardenCommand::RecordHarvest {
                harvest: Harvest {
                    id: "harv_early".into(),
                    planting_id: "pl_1".into(),
                    crop_id: "crop_tom".into(),
                    plot_id: "plot_1".into(),
                    quantity: 20.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::A,
                    harvested_at: "2026-03-04T09:00:00Z".into(),
                    notes: None,
                },
                close_planting: false,
                create_lot: true,
                override_phi_reason: None,
            },
        )
        .unwrap_err();
        assert!(matches!(
            err,
            DomainError::PhiViolation { ref treatment_id, .. } if treatment_id == "tr_1"
        ));
        assert!(state.harvests.is_empty());
        assert!(state.harvest_lots.is_empty());

        // Same early harvest WITH explicit override succeeds, emits warning, and marks phi_verified = false.
        let override_res = apply_command(
            &mut state,
            GardenCommand::RecordHarvest {
                harvest: Harvest {
                    id: "harv_override".into(),
                    planting_id: "pl_1".into(),
                    crop_id: "crop_tom".into(),
                    plot_id: "plot_1".into(),
                    quantity: 10.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::B,
                    harvested_at: "2026-03-04T09:00:00Z".into(),
                    notes: None,
                },
                close_planting: false,
                create_lot: true,
                override_phi_reason: Some("Lab residue test cleared".into()),
            },
        )
        .unwrap();
        assert!(override_res.warnings.iter().any(|w| matches!(
            w,
            DomainWarning::PhiLockActive { treatment_id, .. } if treatment_id == "tr_1"
        )));
        assert_eq!(state.harvest_lots.len(), 1);
        assert!(!state.harvest_lots[0].phi_verified);

        // Harvest AFTER safe_harvest_at (2026-03-09) succeeds cleanly with phi_verified = true.
        let clean_res = apply_command(
            &mut state,
            GardenCommand::RecordHarvest {
                harvest: Harvest {
                    id: "harv_clean".into(),
                    planting_id: "pl_1".into(),
                    crop_id: "crop_tom".into(),
                    plot_id: "plot_1".into(),
                    quantity: 40.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::A,
                    harvested_at: "2026-03-09T09:00:00Z".into(),
                    notes: None,
                },
                close_planting: true,
                create_lot: true,
                override_phi_reason: None,
            },
        )
        .unwrap();
        assert!(clean_res.warnings.is_empty());
        assert_eq!(state.harvest_lots.len(), 2);
        assert!(state.harvest_lots[1].phi_verified);
        assert_eq!(state.plantings[0].stage, GrowthStage::Harvested);
    }

    #[test]
    fn harvest_lot_packing_shrinkage_and_atomic_sale_order() {
        let mut state = GardenState::default();
        seed_basic_planting(&mut state);

        // Mint a 100 kg HarvestLot
        apply_command(
            &mut state,
            GardenCommand::RecordHarvest {
                harvest: Harvest {
                    id: "h_100".into(),
                    planting_id: "pl_1".into(),
                    crop_id: "crop_tom".into(),
                    plot_id: "plot_1".into(),
                    quantity: 100.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::A,
                    harvested_at: "2026-04-01T07:00:00Z".into(),
                    notes: None,
                },
                close_planting: false,
                create_lot: true,
                override_phi_reason: None,
            },
        )
        .unwrap();
        let lot_id = state.harvest_lots[0].id.clone();

        // Create Customer & ProductSku
        apply_command(
            &mut state,
            GardenCommand::UpsertCustomer(Customer {
                id: "cust_1".into(),
                name: "Vientiane Organic Market".into(),
                customer_type: CustomerType::Wholesale,
                phone: Some("+8562012345678".into()),
                email: None,
                address: Some("Vientiane".into()),
                delivery_zone: Some("Central".into()),
                price_tier: PriceTier::Wholesale,
                payment_terms_days: 0,
                credit_limit: None,
                notes: None,
            }),
        )
        .unwrap();

        apply_command(
            &mut state,
            GardenCommand::UpsertProductSku(ProductSku {
                id: "sku_tom".into(),
                name: "Organic Roma Tomatoes (Bulk)".into(),
                crop_id: Some("crop_tom".into()),
                livestock_product: None,
                unit: Unit::Kilogram,
                sell_by_weight: true,
                retail_price: 25_000.0,
                wholesale_price: Some(20_000.0),
                currency: "LAK".into(),
                available_stock: 0.0,
                linked_lot_ids: vec![],
                published: true,
                notes: None,
            }),
        )
        .unwrap();

        // Pack 80 kg + 5 kg shrinkage -> 15 kg remaining in lot, 80 kg available in SKU
        apply_command(
            &mut state,
            GardenCommand::PackHarvestLot {
                lot_id: lot_id.clone(),
                sku_id: "sku_tom".into(),
                packed_qty: 80.0,
                shrinkage_qty: 5.0,
            },
        )
        .unwrap();

        assert!((state.harvest_lots[0].remaining_qty - 15.0).abs() < 1e-6);
        assert!((state.harvest_lots[0].packed_qty - 80.0).abs() < 1e-6);
        assert!((state.harvest_lots[0].shrinkage_qty - 5.0).abs() < 1e-6);
        assert!((state.product_skus[0].available_stock - 80.0).abs() < 1e-6);
        assert_eq!(state.product_skus[0].linked_lot_ids, vec![lot_id.clone()]);

        // Over-packing fails atomically
        let over_err = apply_command(
            &mut state,
            GardenCommand::PackHarvestLot {
                lot_id: lot_id.clone(),
                sku_id: "sku_tom".into(),
                packed_qty: 20.0,
                shrinkage_qty: 0.0,
            },
        )
        .unwrap_err();
        assert!(matches!(over_err, DomainError::InsufficientStock { .. }));

        // Sale order exceeding SKU stock fails atomically without mutating stock or finance
        let sale_err = apply_command(
            &mut state,
            GardenCommand::CreateSaleOrder {
                order: SaleOrder {
                    id: "ord_fail".into(),
                    order_number: "SO-0001".into(),
                    channel: SalesChannel::Pos,
                    customer_id: Some("cust_1".into()),
                    items: vec![SaleOrderItem {
                        sku_id: "sku_tom".into(),
                        lot_id: None,
                        qty: 90.0,
                        actual_weight: None,
                        unit_price: 20_000.0,
                        line_total: 1_800_000.0,
                    }],
                    subtotal: 1_800_000.0,
                    discount: 0.0,
                    tax: 0.0,
                    total: 1_800_000.0,
                    currency: "LAK".into(),
                    payment_method: PaymentMethod::LaoQr,
                    payment_status: PaymentStatus::Paid,
                    fulfillment_status: FulfillmentStatus::Delivered,
                    ordered_at: "2026-04-02T10:00:00Z".into(),
                    delivery_date: None,
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap_err();
        assert!(matches!(sale_err, DomainError::InsufficientStock { .. }));
        assert!((state.product_skus[0].available_stock - 80.0).abs() < 1e-6);
        assert!(state.finance.is_empty());

        // Valid catch-weight SaleOrder (actual_weight = 10.5 kg) deducts SKU + linked lot + creates Income FinanceRecord
        let sale_res = apply_command(
            &mut state,
            GardenCommand::CreateSaleOrder {
                order: SaleOrder {
                    id: "ord_1".into(),
                    order_number: "SO-0002".into(),
                    channel: SalesChannel::Pos,
                    customer_id: Some("cust_1".into()),
                    items: vec![SaleOrderItem {
                        sku_id: "sku_tom".into(),
                        lot_id: Some(lot_id.clone()),
                        qty: 10.0,
                        actual_weight: Some(10.5),
                        unit_price: 20_000.0,
                        line_total: 210_000.0,
                    }],
                    subtotal: 210_000.0,
                    discount: 0.0,
                    tax: 0.0,
                    total: 210_000.0,
                    currency: "LAK".into(),
                    payment_method: PaymentMethod::LaoQr,
                    payment_status: PaymentStatus::Paid,
                    fulfillment_status: FulfillmentStatus::Delivered,
                    ordered_at: "2026-04-02T11:00:00Z".into(),
                    delivery_date: None,
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();

        assert!((state.product_skus[0].available_stock - 69.5).abs() < 1e-6);
        assert!((state.harvest_lots[0].remaining_qty - 4.5).abs() < 1e-6);
        assert_eq!(state.sale_orders.len(), 1);
        assert_eq!(state.sale_orders[0].finance_id.as_deref(), Some("fin_ord_1"));
        assert_eq!(state.finance.len(), 1);
        assert_eq!(state.finance[0].finance_type, FinanceType::Income);
        assert!((state.finance[0].amount - 210_000.0).abs() < 1e-6);
        assert_eq!(state.finance[0].source_type.as_deref(), Some("sale_order"));
        assert!(sale_res.affected.len() >= 4);
    }

    #[test]
    fn legacy_state_and_record_harvest_deserialize_cleanly() {
        let legacy_state_json = r#"{
            "farm": {
                "id": "f1",
                "name": "Legacy Farm",
                "location": "Vientiane",
                "totalArea": 100.0,
                "areaUnit": "m²",
                "owner": "Alice",
                "mode": "garden"
            }
        }"#;
        let state: GardenState = serde_json::from_str(legacy_state_json).unwrap();
        assert!(state.pest_sightings.is_empty());
        assert!(state.treatments.is_empty());
        assert!(state.harvest_lots.is_empty());
        assert!(state.sale_orders.is_empty());

        let legacy_cmd_json = r#"{
            "type": "record_harvest",
            "payload": {
                "harvest": {
                    "id": "h1",
                    "plantingId": "p1",
                    "cropId": "c1",
                    "plotId": "pl1",
                    "quantity": 5.0,
                    "unit": "kg",
                    "quality": "A",
                    "harvestedAt": "2026-01-01T00:00:00Z"
                },
                "close_planting": true
            }
        }"#;
        let cmd: GardenCommand = serde_json::from_str(legacy_cmd_json).unwrap();
        assert!(matches!(
            cmd,
            GardenCommand::RecordHarvest {
                create_lot: false,
                override_phi_reason: None,
                ..
            }
        ));
    }

    #[test]
    fn csa_subscription_and_skip_date_toggle() {
        let mut state = GardenState::default();
        apply_command(
            &mut state,
            GardenCommand::UpsertCustomer(Customer {
                id: "cust_csa".into(),
                name: "Noy Vongsa".into(),
                customer_type: CustomerType::Csa,
                phone: None,
                email: None,
                address: None,
                delivery_zone: Some("Sisattanak".into()),
                price_tier: PriceTier::Retail,
                payment_terms_days: 0,
                credit_limit: None,
                notes: None,
            }),
        )
        .unwrap();

        apply_command(
            &mut state,
            GardenCommand::UpsertCsaSubscription(CsaSubscription {
                id: "csa_1".into(),
                customer_id: "cust_csa".into(),
                plan_name: "Weekly Family Box".into(),
                frequency: CsaFrequency::Weekly,
                price_per_box: 150_000.0,
                currency: "LAK".into(),
                next_delivery_at: "2026-05-01".into(),
                status: CsaStatus::Active,
                skip_dates: vec![],
                notes: None,
            }),
        )
        .unwrap();

        // Add two skip dates out of order -> stored sorted
        apply_command(
            &mut state,
            GardenCommand::ToggleCsaSkipDate {
                subscription_id: "csa_1".into(),
                date: "2026-05-15".into(),
            },
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::ToggleCsaSkipDate {
                subscription_id: "csa_1".into(),
                date: "2026-05-08".into(),
            },
        )
        .unwrap();
        assert_eq!(
            state.csa_subscriptions[0].skip_dates,
            vec!["2026-05-08".to_string(), "2026-05-15".to_string()]
        );

        // Toggle existing date removes it
        apply_command(
            &mut state,
            GardenCommand::ToggleCsaSkipDate {
                subscription_id: "csa_1".into(),
                date: "2026-05-08".into(),
            },
        )
        .unwrap();
        assert_eq!(
            state.csa_subscriptions[0].skip_dates,
            vec!["2026-05-15".to_string()]
        );
    }

    #[test]
    fn livestock_withdrawal_blocks_sale_and_feed_deducts_inventory() {
        let mut state = GardenState::default();
        apply_command(
            &mut state,
            GardenCommand::UpsertLivestock(LivestockProfile {
                id: "cow_1".into(),
                name: "Brahman Herd".into(),
                species: LivestockSpecies::Cow,
                breed: Some("Brahman".into()),
                tag_id: Some("BR-01".into()),
                sex: Some(LivestockSex::Mixed),
                count: 10,
                birth_date: None,
                parent_animal_id: None,
                status: LivestockStatus::Active,
                withdrawal_until: None,
                notes: None,
            }),
        )
        .unwrap();

        // Health treatment with 14-day withdrawal
        let health_res = apply_command(
            &mut state,
            GardenCommand::LogLivestockHealth(LivestockHealthLog {
                id: "hl_1".into(),
                animal_id: "cow_1".into(),
                health_type: HealthType::Treatment,
                description: "Oxytetracycline injection".into(),
                severity: Severity::Medium,
                date: "2026-06-01T08:00:00Z".into(),
                cost: Some(25.0),
                vet_name: Some("Dr. Kham".into()),
                withdrawal_days: Some(14),
            }),
        )
        .unwrap();

        assert_eq!(
            state.livestock[0].withdrawal_until.as_deref(),
            Some("2026-06-15T08:00:00Z")
        );
        assert!(health_res.warnings.iter().any(|w| matches!(
            w,
            DomainWarning::WithdrawalPeriodActive { animal_id, .. } if animal_id == "cow_1"
        )));

        // Sale during withdrawal period must fail with WithdrawalViolation
        let err = apply_command(
            &mut state,
            GardenCommand::RecordLivestockMovement {
                movement: LivestockMovement {
                    id: "mov_blocked".into(),
                    animal_id: "cow_1".into(),
                    parent_animal_id: None,
                    movement_type: LivestockMovementType::Sale,
                    count: 2,
                    date: "2026-06-10T10:00:00Z".into(),
                    reason: None,
                    counterparty: None,
                    reference: None,
                    unit_price: Some(800.0),
                    total_amount: None,
                    currency: Some("USD".into()),
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap_err();
        assert!(matches!(
            err,
            DomainError::WithdrawalViolation { ref animal_id, .. } if animal_id == "cow_1"
        ));
        assert_eq!(state.livestock[0].count, 10);

        // Sale AFTER withdrawal_until succeeds
        apply_command(
            &mut state,
            GardenCommand::RecordLivestockMovement {
                movement: LivestockMovement {
                    id: "mov_ok".into(),
                    animal_id: "cow_1".into(),
                    parent_animal_id: None,
                    movement_type: LivestockMovementType::Sale,
                    count: 2,
                    date: "2026-06-16T10:00:00Z".into(),
                    reason: None,
                    counterparty: None,
                    reference: None,
                    unit_price: Some(800.0),
                    total_amount: None,
                    currency: Some("USD".into()),
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();
        assert_eq!(state.livestock[0].count, 8);

        // Feed log atomically deducts inventory
        apply_command(
            &mut state,
            GardenCommand::UpsertInventoryItem(InventoryItem {
                id: "inv_feed".into(),
                name: "Cattle Pellets".into(),
                category: InputCategory::Seed,
                unit: Unit::Kilogram,
                stock: 200.0,
                reorder_level: 50.0,
                cost_per_unit: 0.6,
                currency: "USD".into(),
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::LogLivestockFeed(LivestockFeedLog {
                id: "feed_1".into(),
                animal_id: "cow_1".into(),
                input_id: Some("inv_feed".into()),
                feed_name: "Cattle Pellets".into(),
                quantity_kg: 45.0,
                date: "2026-06-16T12:00:00Z".into(),
                avg_weight_kg: Some(320.0),
                cost: Some(27.0),
                currency: Some("USD".into()),
                notes: None,
            }),
        )
        .unwrap();
        assert!((state.inventory[0].stock - 155.0).abs() < 1e-6);
        assert_eq!(state.livestock_feed.len(), 1);
    }

    #[test]
    fn fcr_companion_matrix_and_succession_helpers() {
        assert!((compute_fcr(36.0, 12.0).unwrap() - 3.0).abs() < 1e-9);
        assert_eq!(compute_fcr(10.0, 0.0), None);
        assert_eq!(compute_fcr(-5.0, 2.0), None);

        assert_eq!(
            check_companion("Solanaceae", "Lamiaceae"),
            CompanionRelation::Beneficial
        );
        assert_eq!(
            check_companion("lamiaceae", "solanaceae"),
            CompanionRelation::Beneficial
        );
        assert_eq!(
            check_companion("Fabaceae", "Alliaceae"),
            CompanionRelation::Antagonistic
        );
        assert_eq!(
            check_companion("UnknownA", "UnknownB"),
            CompanionRelation::Neutral
        );

        let rounds = generate_succession_plan("2026-04-01", 14, 3, 45);
        assert_eq!(rounds.len(), 3);
        assert_eq!(rounds[0].seed_date, "2026-04-01");
        assert_eq!(rounds[0].expected_harvest_date, "2026-05-16");
        assert_eq!(rounds[1].seed_date, "2026-04-15");
        assert_eq!(rounds[2].seed_date, "2026-04-29");
    }

    #[test]
    fn crop_economics_computes_revenue_cogs_margin_and_profit_per_m2() {
        let mut state = GardenState::default();
        seed_basic_planting(&mut state);

        // 100 m² plot, 50 kg harvested
        apply_command(
            &mut state,
            GardenCommand::RecordHarvest {
                harvest: Harvest {
                    id: "h_ec".into(),
                    planting_id: "pl_1".into(),
                    crop_id: "crop_tom".into(),
                    plot_id: "plot_1".into(),
                    quantity: 50.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::A,
                    harvested_at: "2026-03-20T08:00:00Z".into(),
                    notes: None,
                },
                close_planting: false,
                create_lot: false,
                override_phi_reason: None,
            },
        )
        .unwrap();

        // Direct crop expense ($40) + fertilizer activity ($10 * 2 = $20) -> COGS = $60
        apply_command(
            &mut state,
            GardenCommand::RecordFinance(FinanceRecord {
                id: "fin_exp_1".into(),
                finance_type: FinanceType::Expense,
                category: "seeds".into(),
                amount: 40.0,
                currency: "USD".into(),
                date: "2026-01-01".into(),
                description: None,
                plot_id: Some("plot_1".into()),
                crop_id: Some("crop_tom".into()),
                planting_id: Some("pl_1".into()),
                source_type: None,
                source_id: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::UpsertInventoryItem(InventoryItem {
                id: "inv_fert".into(),
                name: "NPK".into(),
                category: InputCategory::Fertilizer,
                unit: Unit::Kilogram,
                stock: 10.0,
                reorder_level: 2.0,
                cost_per_unit: 10.0,
                currency: "USD".into(),
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::LogPlantingActivity(PlantingActivity {
                id: "act_ec".into(),
                planting_id: "pl_1".into(),
                activity_type: ActivityType::Fertilizing,
                date: "2026-02-01".into(),
                note: None,
                input_id: Some("inv_fert".into()),
                input_qty: Some(2.0),
                input_unit: Some(Unit::Kilogram),
            }),
        )
        .unwrap();

        // Paid SaleOrder for SKU linked to crop_tom: 50 kg * $4 = $200 revenue
        apply_command(
            &mut state,
            GardenCommand::UpsertProductSku(ProductSku {
                id: "sku_ec".into(),
                name: "Roma Tomatoes".into(),
                crop_id: Some("crop_tom".into()),
                livestock_product: None,
                unit: Unit::Kilogram,
                sell_by_weight: true,
                retail_price: 4.0,
                wholesale_price: None,
                currency: "USD".into(),
                available_stock: 50.0,
                linked_lot_ids: vec![],
                published: true,
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::CreateSaleOrder {
                order: SaleOrder {
                    id: "ord_ec".into(),
                    order_number: "SO-EC-1".into(),
                    channel: SalesChannel::Pos,
                    customer_id: None,
                    items: vec![SaleOrderItem {
                        sku_id: "sku_ec".into(),
                        lot_id: None,
                        qty: 50.0,
                        actual_weight: None,
                        unit_price: 4.0,
                        line_total: 200.0,
                    }],
                    subtotal: 200.0,
                    discount: 0.0,
                    tax: 0.0,
                    total: 200.0,
                    currency: "USD".into(),
                    payment_method: PaymentMethod::Cash,
                    payment_status: PaymentStatus::Paid,
                    fulfillment_status: FulfillmentStatus::Delivered,
                    ordered_at: "2026-03-21T10:00:00Z".into(),
                    delivery_date: None,
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();

        let econ = compute_crop_economics(&state);
        assert_eq!(econ.len(), 1);
        let row = &econ[0];
        assert!((row.harvested_kg - 50.0).abs() < 1e-6);
        assert!((row.revenue - 200.0).abs() < 1e-6);
        assert!((row.cogs - 60.0).abs() < 1e-6);
        assert!((row.gross_margin - 140.0).abs() < 1e-6);
        assert!((row.margin_pct - 70.0).abs() < 1e-6);
        assert!((row.cost_per_kg - 1.2).abs() < 1e-6);
        assert!((row.profit_per_m2 - 1.4).abs() < 1e-6);
    }

    #[test]
    fn labor_log_creates_linked_expense_finance_record() {
        let mut state = GardenState::default();
        seed_basic_planting(&mut state);

        apply_command(
            &mut state,
            GardenCommand::UpsertWorker(WorkerProfile {
                id: "wrk_1".into(),
                name: "Khamla".into(),
                pubkey: None,
                role: WorkerRole::FieldCrew,
                hourly_rate: Some(15.0),
                currency: "USD".into(),
                active: true,
                phone: None,
                notes: None,
            }),
        )
        .unwrap();

        let res = apply_command(
            &mut state,
            GardenCommand::LogLabor {
                log: LaborLog {
                    id: "lab_1".into(),
                    worker_id: "wrk_1".into(),
                    task_id: None,
                    plot_id: Some("plot_1".into()),
                    crop_id: Some("crop_tom".into()),
                    date: "2026-07-01T16:00:00Z".into(),
                    hours: 6.0,
                    piece_qty: Some(45.0),
                    total_cost: 90.0,
                    currency: "USD".into(),
                    finance_id: None,
                    notes: Some("Morning harvest".into()),
                },
                generate_finance: true,
            },
        )
        .unwrap();

        assert_eq!(state.labor_logs.len(), 1);
        assert_eq!(state.labor_logs[0].finance_id.as_deref(), Some("fin_lab_1"));
        assert_eq!(state.finance.len(), 1);
        assert_eq!(state.finance[0].finance_type, FinanceType::Expense);
        assert_eq!(state.finance[0].category, "labor");
        assert!((state.finance[0].amount - 90.0).abs() < 1e-6);
        assert_eq!(state.finance[0].source_type.as_deref(), Some("labor_log"));
        assert_eq!(res.affected.len(), 2);
    }

    #[test]
    fn cold_chain_break_compliance_and_lot_trace_report() {
        let mut state = GardenState::default();
        seed_basic_planting(&mut state);

        // Log a safe treatment (PHI 3 days -> safe 2026-03-04)
        apply_command(
            &mut state,
            GardenCommand::LogTreatment(TreatmentRecord {
                id: "tr_trace".into(),
                plot_id: "plot_1".into(),
                planting_id: Some("pl_1".into()),
                sighting_id: None,
                input_id: None,
                product_name: Some("Neem Oil".into()),
                dosage: None,
                unit: None,
                applied_at: "2026-03-01T08:00:00Z".into(),
                phi_days: 3,
                rei_hours: 4,
                safe_harvest_at: None,
                safe_reentry_at: None,
                applicator: None,
                notes: None,
            }),
        )
        .unwrap();

        // Harvest after PHI clears and mint lot
        apply_command(
            &mut state,
            GardenCommand::RecordHarvest {
                harvest: Harvest {
                    id: "h_trace".into(),
                    planting_id: "pl_1".into(),
                    crop_id: "crop_tom".into(),
                    plot_id: "plot_1".into(),
                    quantity: 50.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::A,
                    harvested_at: "2026-03-06T07:00:00Z".into(),
                    notes: None,
                },
                close_planting: false,
                create_lot: true,
                override_phi_reason: None,
            },
        )
        .unwrap();
        let lot_id = state.harvest_lots[0].id.clone();

        // Normal cold chain log (3.5°C <= 4.0°C) -> no alert
        let ok_cc = apply_command(
            &mut state,
            GardenCommand::LogColdChain(ColdChainLog {
                id: "cc_1".into(),
                storage_location: "Cooler A".into(),
                lot_id: Some(lot_id.clone()),
                temp_c: 3.5,
                humidity_pct: Some(88.0),
                max_temp_c: 4.0,
                recorded_at: "2026-03-06T09:00:00Z".into(),
                alert_triggered: false,
                notes: None,
            }),
        )
        .unwrap();
        assert!(ok_cc.warnings.is_empty());
        assert!(!state.cold_chain_logs[0].alert_triggered);

        // Cold chain break (7.2°C > 4.0°C) -> sets alert_triggered + emits ColdChainBreak
        let break_cc = apply_command(
            &mut state,
            GardenCommand::LogColdChain(ColdChainLog {
                id: "cc_2".into(),
                storage_location: "Cooler A".into(),
                lot_id: Some(lot_id.clone()),
                temp_c: 7.2,
                humidity_pct: Some(85.0),
                max_temp_c: 4.0,
                recorded_at: "2026-03-06T14:00:00Z".into(),
                alert_triggered: false,
                notes: Some("Door left ajar".into()),
            }),
        )
        .unwrap();
        assert!(state.cold_chain_logs[1].alert_triggered);
        assert!(break_cc.warnings.iter().any(|w| matches!(
            w,
            DomainWarning::ColdChainBreak { log_id, .. } if log_id == "cc_2"
        )));

        // Sensor reading + Certification + Compliance log
        apply_command(
            &mut state,
            GardenCommand::LogSensorReading(SensorReading {
                id: "sen_1".into(),
                device_id: "gh-node-01".into(),
                plot_id: Some("plot_1".into()),
                metric: SensorMetric::VpdKpa,
                value: 1.1,
                recorded_at: "2026-03-06T12:00:00Z".into(),
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::UpsertCertification(Certification {
                id: "cert_1".into(),
                standard: CertificationStandard::AseanGap,
                certificate_no: "LA-GAP-2026-009".into(),
                issuer: "MAF Laos".into(),
                valid_from: "2026-01-01".into(),
                valid_until: "2027-01-01".into(),
                plot_ids: vec!["plot_1".into()],
                status: CertificationStatus::Active,
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::LogCompliance(ComplianceLog {
                id: "comp_1".into(),
                certification_id: "cert_1".into(),
                clause: "PHI-01 Pre-Harvest Interval Verification".into(),
                status: ComplianceStatus::Pass,
                checked_at: "2026-03-06T15:00:00Z".into(),
                notes: None,
                evidence_ref: None,
            }),
        )
        .unwrap();
        assert_eq!(state.sensor_readings.len(), 1);
        assert_eq!(state.certifications.len(), 1);
        assert_eq!(state.compliance_logs.len(), 1);

        // Pack into SKU and sell to customer
        apply_command(
            &mut state,
            GardenCommand::UpsertCustomer(Customer {
                id: "cust_trace".into(),
                name: "Mekong Fresh Bistro".into(),
                customer_type: CustomerType::Restaurant,
                phone: None,
                email: None,
                address: None,
                delivery_zone: None,
                price_tier: PriceTier::Wholesale,
                payment_terms_days: 7,
                credit_limit: None,
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::UpsertProductSku(ProductSku {
                id: "sku_trace".into(),
                name: "Roma Tomatoes 5kg Crate".into(),
                crop_id: Some("crop_tom".into()),
                livestock_product: None,
                unit: Unit::Kilogram,
                sell_by_weight: false,
                retail_price: 5.0,
                wholesale_price: Some(4.0),
                currency: "USD".into(),
                available_stock: 0.0,
                linked_lot_ids: vec![],
                published: true,
                notes: None,
            }),
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::PackHarvestLot {
                lot_id: lot_id.clone(),
                sku_id: "sku_trace".into(),
                packed_qty: 30.0,
                shrinkage_qty: 2.0,
            },
        )
        .unwrap();
        apply_command(
            &mut state,
            GardenCommand::CreateSaleOrder {
                order: SaleOrder {
                    id: "ord_trace".into(),
                    order_number: "SO-TR-01".into(),
                    channel: SalesChannel::Wholesale,
                    customer_id: Some("cust_trace".into()),
                    items: vec![SaleOrderItem {
                        sku_id: "sku_trace".into(),
                        lot_id: Some(lot_id.clone()),
                        qty: 15.0,
                        actual_weight: None,
                        unit_price: 4.0,
                        line_total: 60.0,
                    }],
                    subtotal: 60.0,
                    discount: 0.0,
                    tax: 0.0,
                    total: 60.0,
                    currency: "USD".into(),
                    payment_method: PaymentMethod::BankTransfer,
                    payment_status: PaymentStatus::Paid,
                    fulfillment_status: FulfillmentStatus::Delivered,
                    ordered_at: "2026-03-07T08:00:00Z".into(),
                    delivery_date: None,
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();

        // Run 24-hour trace report
        let report = trace_harvest_lot(&state, &lot_id).expect("trace report should exist");
        assert_eq!(report.plot_name.as_deref(), Some("North Field"));
        assert_eq!(report.crop_name.as_deref(), Some("Roma Tomato"));
        assert!(report.phi_verified);
        assert_eq!(report.treatments.len(), 1);
        assert_eq!(report.cold_chain_logs.len(), 2);
        assert_eq!(report.cold_chain_breaks, 1);
        assert_eq!(report.linked_sku_ids, vec!["sku_trace".to_string()]);
        assert_eq!(report.sale_order_ids, vec!["ord_trace".to_string()]);
        assert_eq!(
            report.customer_names,
            vec!["Mekong Fresh Bistro".to_string()]
        );
        assert!((report.total_sold_qty - 15.0).abs() < 1e-6);
    }

    #[test]
    fn phase4_legacy_state_and_feature_flags_deserialize_cleanly() {
        let legacy_flags_json = r#"{
            "simulator": true, "land": true, "crops": true, "plantings": true,
            "harvest": true, "irrigation": true, "pests": true, "knowledge": true,
            "orchards": false, "tasks": false, "inventory": false, "livestock": false,
            "assets": false, "finance": false, "reports": false, "marketplace": false
        }"#;
        let flags: FeatureFlags = serde_json::from_str(legacy_flags_json).unwrap();
        assert!(!flags.crew_labor);
        assert!(!flags.iot_cea);
        assert!(!flags.coop_outgrower);
        assert!(!flags.csa_subscriptions);
    }

    #[test]
    fn outgrower_intake_computes_net_payout_deducts_credit_and_creates_finance() {
        let mut state = GardenState::default();

        apply_command(
            &mut state,
            GardenCommand::UpsertOutgrower(OutgrowerMember {
                id: "og_1".into(),
                name: "Bounmy Xayavong".into(),
                village: Some("Ban Nakham".into()),
                phone: Some("+8562099988877".into()),
                area: 2.5,
                area_unit: AreaUnit::Rai,
                primary_crops: vec!["Chili".into(), "Sweet Corn".into()],
                credit_balance: 500_000.0,
                currency: "LAK".into(),
                active: true,
                notes: None,
            }),
        )
        .unwrap();

        // Settled intake: 200 kg * 10,000 = 2,000,000 gross - 400,000 credit - 100,000 transport = 1,500,000 net
        let res = apply_command(
            &mut state,
            GardenCommand::RecordOutgrowerIntake {
                intake: OutgrowerIntake {
                    id: "int_1".into(),
                    member_id: "og_1".into(),
                    crop_id: Some("crop_chili".into()),
                    crop_name: "Bird's Eye Chili".into(),
                    quantity: 200.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::A,
                    unit_price: 10_000.0,
                    gross_amount: 0.0,
                    input_credit_deduction: 400_000.0,
                    transport_fee: 100_000.0,
                    net_payout: 0.0,
                    currency: "LAK".into(),
                    received_at: "2026-08-10T09:00:00Z".into(),
                    settled: true,
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();

        assert!((state.outgrower_intakes[0].gross_amount - 2_000_000.0).abs() < 1e-6);
        assert!((state.outgrower_intakes[0].net_payout - 1_500_000.0).abs() < 1e-6);
        assert!((state.outgrowers[0].credit_balance - 100_000.0).abs() < 1e-6);
        assert_eq!(
            state.outgrower_intakes[0].finance_id.as_deref(),
            Some("fin_int_1")
        );
        assert_eq!(state.finance.len(), 1);
        assert_eq!(state.finance[0].finance_type, FinanceType::Expense);
        assert_eq!(state.finance[0].category, "outgrower_payout");
        assert!((state.finance[0].amount - 1_500_000.0).abs() < 1e-6);
        assert_eq!(res.affected.len(), 3);

        // Unsettled intake with credit deduction > remaining balance floors credit_balance at 0.0 and creates no finance
        apply_command(
            &mut state,
            GardenCommand::RecordOutgrowerIntake {
                intake: OutgrowerIntake {
                    id: "int_2".into(),
                    member_id: "og_1".into(),
                    crop_id: None,
                    crop_name: "Sweet Corn".into(),
                    quantity: 50.0,
                    unit: Unit::Kilogram,
                    quality: HarvestQuality::B,
                    unit_price: 5_000.0,
                    gross_amount: 0.0,
                    input_credit_deduction: 200_000.0,
                    transport_fee: 100_000.0,
                    net_payout: 0.0,
                    currency: "LAK".into(),
                    received_at: "2026-08-11T09:00:00Z".into(),
                    settled: false,
                    finance_id: None,
                    notes: None,
                },
                generate_finance: true,
            },
        )
        .unwrap();

        assert!((state.outgrower_intakes[1].net_payout - 0.0).abs() < 1e-6);
        assert!((state.outgrowers[0].credit_balance - 0.0).abs() < 1e-6);
        assert_eq!(state.finance.len(), 1);
    }

    #[test]
    fn phase5_legacy_state_deserializes_empty_outgrowers() {
        let legacy_json = r#"{
            "farm": {
                "id": "f_p5",
                "name": "Co-op Test Farm",
                "location": "Champasak",
                "totalArea": 5.0,
                "areaUnit": "ha",
                "owner": "Owner",
                "mode": "farm"
            }
        }"#;
        let state: GardenState = serde_json::from_str(legacy_json).unwrap();
        assert!(state.outgrowers.is_empty());
        assert!(state.outgrower_intakes.is_empty());
    }
}
