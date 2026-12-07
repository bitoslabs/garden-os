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
        } => {
            if harvest.quantity <= 0.0 {
                return Err(DomainError::Validation {
                    message: "Harvest quantity must be positive".into(),
                });
            }
            let planting = state
                .plantings
                .iter_mut()
                .find(|p| p.id == harvest.planting_id)
                .ok_or_else(|| DomainError::NotFound {
                    entity: "Planting".into(),
                    id: harvest.planting_id.clone(),
                })?;

            if close_planting {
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
}
