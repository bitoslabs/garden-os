//! Shared native `eframe` / `egui` desktop UI for GardenOS (Windows & Linux).

mod presets;
mod theme;

use eframe::egui::{self, RichText};
use egui_plot::{Line, Plot as EguiPlot, PlotPoints};
use garden_contract::*;
use garden_domain::FarmMetrics;
use garden_ffi::{CoreConfig, CoreRequest, DispatchOutput, FfiResponse, GardenCore};
use garden_sim::{run_monte_carlo, simulate_crop};

use crate::presets::{crop_presets, generate_weather_timeline};
use crate::theme::{ACCENT_LIME, TEXT_MUTED, apply_garden_theme};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ActiveTab {
    Dashboard,
    Simulator,
    Weather,
    ScaleProfile,
}

pub struct GardenDesktopApp {
    platform: String,
    core: GardenCore,
    state: GardenState,
    metrics: FarmMetrics,
    tab: ActiveTab,
    // Quick-add plot fields
    new_plot_name: String,
    new_plot_area: f64,
    new_plot_unit: AreaUnit,
    // Simulator controls
    presets: Vec<CropSimProfile>,
    selected_preset: usize,
    sim_area: f64,
    sim_area_unit: AreaUnit,
    sim_days: u32,
    sim_irrigation_mm: f64,
    sim_sun: SunExposure,
    sim_companion: bool,
    sim_same_family_prev: bool,
    sim_result: Option<SimulationResult>,
    mc_result: Option<MonteCarloResult>,
    // Weather & IoT configuration (device-local)
    weather: WeatherSettings,
    weather_url: String,
    weather_status: String,
    status_msg: String,
}

impl GardenDesktopApp {
    pub fn new(platform: String, db_path: Option<String>) -> Self {
        let core =
            GardenCore::open(CoreConfig { db_path }).unwrap_or_else(|_| GardenCore::in_memory());
        let state = GardenState::default();
        let metrics = FarmMetrics::compute(&state);
        let presets = crop_presets();
        let mut app = Self {
            platform,
            core,
            state,
            metrics,
            tab: ActiveTab::Simulator,
            new_plot_name: "North Raised Bed".into(),
            new_plot_area: 25.0,
            new_plot_unit: AreaUnit::SquareMeter,
            presets,
            selected_preset: 0,
            sim_area: 1.0,
            sim_area_unit: AreaUnit::Rai,
            sim_days: 95,
            sim_irrigation_mm: 3.5,
            sim_sun: SunExposure::Full,
            sim_companion: true,
            sim_same_family_prev: false,
            sim_result: None,
            mc_result: None,
            weather: WeatherSettings::default(),
            weather_url: String::new(),
            weather_status: "Configure a source, then build the request URL.".into(),
            status_msg: "Ready (Rust Core linked)".into(),
        };
        app.run_simulation();
        app
    }

    fn build_sim_request(&self) -> SimulationRequest {
        let crop = self.presets[self.selected_preset].clone();
        let previous_family = if self.sim_same_family_prev {
            Some(crop.family.clone())
        } else {
            Some("Leguminosae".into())
        };
        let companion_families_present = if self.sim_companion {
            crop.companion_families.clone()
        } else {
            vec![]
        };
        SimulationRequest {
            scenario_name: format!("{} Scenario", crop.name),
            area: self.sim_area,
            area_unit: self.sim_area_unit,
            sun_exposure: self.sim_sun,
            soil: SoilProfile {
                field_capacity_mm: 120.0,
                initial_moisture_mm: 95.0,
                fertility_index: 0.9,
                previous_family,
            },
            crop,
            companion_families_present,
            labor_cost_per_hour: 4.0,
            currency: "USD".into(),
            weather: generate_weather_timeline(self.sim_days, self.sim_irrigation_mm, 5),
            interventions: vec![],
        }
    }

    fn run_simulation(&mut self) {
        let req = self.build_sim_request();
        self.sim_result = Some(simulate_crop(&req));
        self.mc_result = Some(run_monte_carlo(&req, 150, 42));
    }

    fn dispatch(&mut self, command: GardenCommand) {
        let req = CoreRequest::Dispatch {
            owner: "local".into(),
            command,
        };
        if let Ok(raw_req) = serde_json::to_string(&req) {
            let raw_resp = self.core.invoke_json(&raw_req);
            if let Ok(FfiResponse::Ok { data }) =
                serde_json::from_str::<FfiResponse<DispatchOutput>>(&raw_resp)
            {
                self.state = data.state;
                self.metrics = FarmMetrics::compute(&self.state);
                self.status_msg = format!(
                    "Saved ({} entities, {} warnings)",
                    data.result.affected.len(),
                    data.result.warnings.len()
                );
            }
        }
    }

    fn ui_dashboard(&mut self, ui: &mut egui::Ui) {
        ui.heading(RichText::new("Farm & Garden Dashboard").color(ACCENT_LIME));
        ui.add_space(8.0);

        ui.horizontal_wrapped(|ui| {
            metric_card(
                ui,
                "Total Area",
                &format!("{:.1} m²", self.metrics.total_plot_area_m2),
            );
            metric_card(ui, "Plots", &self.state.plots.len().to_string());
            metric_card(
                ui,
                "Active Plantings",
                &self.metrics.active_plantings.to_string(),
            );
            metric_card(
                ui,
                "Net Balance",
                &format!("${:.2}", self.metrics.net_balance),
            );
        });

        ui.add_space(14.0);
        ui.group(|ui| {
            ui.label(RichText::new("Quick Add Plot / Bed").strong());
            ui.horizontal(|ui| {
                ui.text_edit_singleline(&mut self.new_plot_name);
                ui.add(egui::DragValue::new(&mut self.new_plot_area).range(0.5..=10_000.0));
                egui::ComboBox::from_id_salt("plot_unit")
                    .selected_text(format!("{:?}", self.new_plot_unit))
                    .show_ui(ui, |ui| {
                        ui.selectable_value(&mut self.new_plot_unit, AreaUnit::SquareMeter, "m²");
                        ui.selectable_value(
                            &mut self.new_plot_unit,
                            AreaUnit::Rai,
                            "Rai (1,600 m²)",
                        );
                        ui.selectable_value(&mut self.new_plot_unit, AreaUnit::Hectare, "Hectare");
                        ui.selectable_value(&mut self.new_plot_unit, AreaUnit::Acre, "Acre");
                    });
                if ui.button("Add Plot").clicked() && !self.new_plot_name.trim().is_empty() {
                    let id = format!("plot_{}", self.state.plots.len() + 1);
                    let plot = Plot {
                        id,
                        name: self.new_plot_name.clone(),
                        space_type: SpaceType::Plot,
                        area: self.new_plot_area,
                        area_unit: self.new_plot_unit,
                        soil_type: Some("loam".into()),
                        sun_exposure: Some(SunExposure::Full),
                        zone: None,
                        active_crop_id: None,
                        notes: None,
                    };
                    self.dispatch(GardenCommand::UpsertPlot(plot));
                }
            });
        });

        ui.add_space(10.0);
        for plot in &self.state.plots {
            ui.label(format!(
                "• {} — {:.1} {:?} ({:.0} m²)",
                plot.name,
                plot.area,
                plot.area_unit,
                plot.area_unit.to_m2(plot.area)
            ));
        }
    }

    fn ui_simulator(&mut self, ui: &mut egui::Ui) {
        ui.heading(RichText::new("Farm & Garden Simulator (garden-sim)").color(ACCENT_LIME));
        ui.label(
            RichText::new("Deterministic GDD growth, soil water balance, companion/rotation rules, and 150-run Monte Carlo risk analysis.")
                .color(TEXT_MUTED),
        );
        ui.add_space(8.0);

        let mut changed = false;
        ui.group(|ui| {
            ui.horizontal_wrapped(|ui| {
                ui.label("Crop:");
                egui::ComboBox::from_id_salt("sim_crop")
                    .selected_text(&self.presets[self.selected_preset].name)
                    .show_ui(ui, |ui| {
                        for (idx, preset) in self.presets.iter().enumerate() {
                            if ui
                                .selectable_value(&mut self.selected_preset, idx, &preset.name)
                                .changed()
                            {
                                changed = true;
                            }
                        }
                    });

                ui.label("Area:");
                if ui
                    .add(
                        egui::DragValue::new(&mut self.sim_area)
                            .speed(0.1)
                            .range(0.1..=5000.0),
                    )
                    .changed()
                {
                    changed = true;
                }
                egui::ComboBox::from_id_salt("sim_unit")
                    .selected_text(format!("{:?}", self.sim_area_unit))
                    .show_ui(ui, |ui| {
                        for (unit, label) in [
                            (AreaUnit::SquareMeter, "m²"),
                            (AreaUnit::Rai, "Rai"),
                            (AreaUnit::Hectare, "Hectare"),
                            (AreaUnit::Acre, "Acre"),
                        ] {
                            if ui
                                .selectable_value(&mut self.sim_area_unit, unit, label)
                                .changed()
                            {
                                changed = true;
                            }
                        }
                    });

                ui.label("Irrigation (mm/day):");
                if ui
                    .add(egui::Slider::new(&mut self.sim_irrigation_mm, 0.0..=10.0))
                    .changed()
                {
                    changed = true;
                }
            });

            ui.horizontal_wrapped(|ui| {
                if ui
                    .checkbox(&mut self.sim_companion, "Companion Planting (+5%)")
                    .changed()
                {
                    changed = true;
                }
                if ui
                    .checkbox(
                        &mut self.sim_same_family_prev,
                        "Same Family Last Season (-15% risk)",
                    )
                    .changed()
                {
                    changed = true;
                }
                if ui.button("Re-run Simulator").clicked() {
                    changed = true;
                }
            });
        });

        if changed {
            self.run_simulation();
        }

        if let Some(res) = &self.sim_result {
            ui.add_space(8.0);
            ui.horizontal_wrapped(|ui| {
                metric_card(ui, "Area", &format!("{:.0} m²", res.area_m2));
                metric_card(
                    ui,
                    "Est. Yield",
                    &format!("{:.1} kg", res.estimated_yield_kg),
                );
                metric_card(
                    ui,
                    "Net Profit",
                    &format!("${:.2}", res.estimated_net_profit),
                );
                metric_card(
                    ui,
                    "Days to Ready",
                    &res.days_to_ready
                        .map(|d| format!("Day {d}"))
                        .unwrap_or_else(|| "Incomplete".into()),
                );
                metric_card(
                    ui,
                    "Avg Stress",
                    &format!("{:.0}%", res.average_stress_index * 100.0),
                );
            });

            if let Some(mc) = &self.mc_result {
                ui.add_space(6.0);
                ui.label(
                    RichText::new(format!(
                        "Monte Carlo ({} runs): Profit P10 ${:.0} | P50 ${:.0} | P90 ${:.0} — Profit Probability: {:.1}%",
                        mc.iterations,
                        mc.profit_p10,
                        mc.profit_p50,
                        mc.profit_p90,
                        mc.probability_of_profit * 100.0
                    ))
                    .color(ACCENT_LIME),
                );
            }

            for alert in &res.alerts {
                ui.label(RichText::new(format!("⚠ {alert}")).color(egui::Color32::YELLOW));
            }

            ui.add_space(8.0);
            let progress_points: PlotPoints = res
                .timeline
                .iter()
                .map(|t| [t.day_index as f64, t.progress_pct as f64])
                .collect();
            let moisture_points: PlotPoints = res
                .timeline
                .iter()
                .map(|t| [t.day_index as f64, t.soil_moisture_mm])
                .collect();

            EguiPlot::new("sim_timeline_plot")
                .height(260.0)
                .legend(egui_plot::Legend::default())
                .show(ui, |plot_ui| {
                    plot_ui.line(
                        Line::new(progress_points)
                            .name("Growth Progress (%)")
                            .color(ACCENT_LIME),
                    );
                    plot_ui.line(
                        Line::new(moisture_points)
                            .name("Soil Moisture (mm)")
                            .color(egui::Color32::from_rgb(56, 189, 248)),
                    );
                });
        }
    }

    fn ui_weather(&mut self, ui: &mut egui::Ui) {
        ui.heading(RichText::new("Weather & IoT").color(ACCENT_LIME));
        ui.label(
            RichText::new(
                "Pick the live weather source and optionally override it with a local IoT sensor gateway.",
            )
            .color(TEXT_MUTED),
        );
        ui.add_space(8.0);

        ui.group(|ui| {
            ui.label(RichText::new("Weather data source").strong());
            egui::ComboBox::from_id_salt("weather_provider")
                .selected_text(format!("{:?}", self.weather.provider))
                .show_ui(ui, |ui| {
                    ui.selectable_value(
                        &mut self.weather.provider,
                        WeatherProviderKind::OpenMeteo,
                        "Open-Meteo (built-in)",
                    );
                    ui.selectable_value(
                        &mut self.weather.provider,
                        WeatherProviderKind::Custom,
                        "Custom API endpoint",
                    );
                });

            if self.weather.provider == WeatherProviderKind::Custom {
                ui.horizontal(|ui| {
                    ui.label("URL:");
                    ui.add(
                        egui::TextEdit::singleline(&mut self.weather.custom_url)
                            .desired_width(f32::INFINITY)
                            .hint_text(
                                "https://api.example.com/weather?lat={lat}&lon={lng}&key={key}",
                            ),
                    );
                });
                ui.horizontal(|ui| {
                    ui.label("API key:");
                    ui.add(egui::TextEdit::singleline(&mut self.weather.api_key).password(true));
                });
            }

            ui.horizontal(|ui| {
                ui.label("Auto-refresh (min):");
                ui.add(egui::DragValue::new(&mut self.weather.refresh_minutes).range(1..=1440));
                ui.checkbox(&mut self.weather.show_on_dashboard, "Show on dashboard");
            });
        });

        ui.add_space(8.0);
        ui.group(|ui| {
            ui.checkbox(&mut self.weather.iot_enabled, "Connect IoT sensors");
            if self.weather.iot_enabled {
                ui.horizontal(|ui| {
                    ui.label("Gateway URL:");
                    ui.add(
                        egui::TextEdit::singleline(&mut self.weather.iot_url)
                            .desired_width(f32::INFINITY)
                            .hint_text("http://192.168.1.50/api/sensors"),
                    );
                });
                ui.horizontal(|ui| {
                    ui.label("Token:");
                    ui.add(egui::TextEdit::singleline(&mut self.weather.iot_token).password(true));
                });
            }
            ui.label(
                RichText::new("Keys and tokens stay on this device.")
                    .small()
                    .color(TEXT_MUTED),
            );
        });

        ui.add_space(8.0);
        ui.horizontal(|ui| {
            if ui.button("Build request URL").clicked() {
                let request = CoreRequest::WeatherBuildUrl {
                    settings: self.weather.clone(),
                    lat: 17.9757,
                    lng: 102.6331,
                };
                let raw = serde_json::to_string(&request).unwrap_or_default();
                let response = self.core.invoke_json(&raw);
                match serde_json::from_str::<FfiResponse<String>>(&response) {
                    Ok(FfiResponse::Ok { data }) => {
                        self.weather_url = data;
                        self.weather_status = "URL resolved by garden-contract.".into();
                    }
                    Ok(FfiResponse::Err { error }) => {
                        self.weather_url.clear();
                        self.weather_status = error;
                    }
                    Err(e) => self.weather_status = format!("decode error: {e}"),
                }
            }
            if !self.weather_url.is_empty() {
                ui.hyperlink_to("Open in browser", &self.weather_url);
            }
        });
        if !self.weather_url.is_empty() {
            ui.label(RichText::new(&self.weather_url).monospace().small());
        }
        ui.label(RichText::new(&self.weather_status).color(TEXT_MUTED));
    }

    fn ui_scale_profile(&mut self, ui: &mut egui::Ui) {
        ui.heading(RichText::new("Progressive Scale Capabilities").color(ACCENT_LIME));
        ui.add_space(8.0);
        for tier in [
            ScaleTier::Personal,
            ScaleTier::Smallholder,
            ScaleTier::Commercial,
            ScaleTier::Enterprise,
        ] {
            let caps = tier.default_capabilities();
            ui.group(|ui| {
                ui.horizontal(|ui| {
                    if ui
                        .selectable_label(self.state.farm.scale_tier == tier, format!("{tier:?}"))
                        .clicked()
                    {
                        let mut profile = self.state.farm.clone();
                        profile.scale_tier = tier;
                        self.dispatch(GardenCommand::UpdateFarmProfile(profile));
                    }
                    ui.label(format!(
                        "2D Planner: {} | Orchard QR: {} | Livestock: {} | RBAC: {} | GIS: {} | IoT: {} | Monte Carlo: {} | GAP: {}",
                        yes_no(caps.bed_planner_2d),
                        yes_no(caps.orchard_qr_tracking),
                        yes_no(caps.livestock_module),
                        yes_no(caps.multi_worker_rbac),
                        yes_no(caps.gis_geojson_maps),
                        yes_no(caps.iot_telemetry),
                        yes_no(caps.monte_carlo_simulator),
                        yes_no(caps.compliance_certifications),
                    ));
                });
            });
        }
    }
}

impl eframe::App for GardenDesktopApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        egui::SidePanel::left("garden_nav")
            .resizable(false)
            .default_width(180.0)
            .show(ctx, |ui| {
                ui.add_space(8.0);
                ui.heading(RichText::new("GardenOS").color(ACCENT_LIME));
                ui.label(RichText::new(format!("Native {}", self.platform)).color(TEXT_MUTED));
                ui.separator();
                ui.selectable_value(&mut self.tab, ActiveTab::Dashboard, "Dashboard");
                ui.selectable_value(&mut self.tab, ActiveTab::Simulator, "Farm Simulator");
                ui.selectable_value(&mut self.tab, ActiveTab::Weather, "Weather & IoT");
                ui.selectable_value(&mut self.tab, ActiveTab::ScaleProfile, "Scale Tiers");
                ui.with_layout(egui::Layout::bottom_up(egui::Align::LEFT), |ui| {
                    ui.label(RichText::new(&self.status_msg).small().color(TEXT_MUTED));
                });
            });

        egui::CentralPanel::default().show(ctx, |ui| {
            egui::ScrollArea::vertical().show(ui, |ui| match self.tab {
                ActiveTab::Dashboard => self.ui_dashboard(ui),
                ActiveTab::Simulator => self.ui_simulator(ui),
                ActiveTab::Weather => self.ui_weather(ui),
                ActiveTab::ScaleProfile => self.ui_scale_profile(ui),
            });
        });
    }
}

fn metric_card(ui: &mut egui::Ui, label: &str, value: &str) {
    ui.group(|ui| {
        ui.vertical(|ui| {
            ui.label(RichText::new(label).small().color(TEXT_MUTED));
            ui.label(RichText::new(value).strong().size(18.0));
        });
    });
}

fn yes_no(b: bool) -> &'static str {
    if b { "✓" } else { "–" }
}

/// Launch the native Rust `eframe` desktop window (called by `apps/windows` & `apps/linux`).
pub fn boot_desktop_shell(platform: &str) {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1120.0, 720.0])
            .with_title(format!("GardenOS ({platform})")),
        ..Default::default()
    };
    let platform_owned = platform.to_string();
    let _ = eframe::run_native(
        "GardenOS",
        options,
        Box::new(move |cc| {
            apply_garden_theme(&cc.egui_ctx);
            Ok(Box::new(GardenDesktopApp::new(platform_owned, None)))
        }),
    );
}
