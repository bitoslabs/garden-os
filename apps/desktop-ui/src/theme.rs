//! GardenOS dark-first lime visual theme & Chanthavong font registration
//! (mirrors `shared-resources/design-tokens.json`).

use std::sync::Arc;

use eframe::egui::{Color32, Context, CornerRadius, FontData, FontDefinitions, FontFamily, Stroke, Visuals};

pub const BG_DARK: Color32 = Color32::from_rgb(9, 13, 11);
pub const SURFACE_DARK: Color32 = Color32::from_rgb(17, 24, 20);
pub const ACCENT_LIME: Color32 = Color32::from_rgb(132, 204, 22);
pub const TEXT_MUTED: Color32 = Color32::from_rgb(148, 163, 154);

const CHANTHAVONG_FONT: &[u8] = include_bytes!("../../../shared-resources/fonts/chanthavong.ttf");

pub fn apply_garden_theme(ctx: &Context) {
    let mut fonts = FontDefinitions::default();
    fonts.font_data.insert(
        "chanthavong".to_owned(),
        Arc::new(FontData::from_static(CHANTHAVONG_FONT)),
    );
    if let Some(family) = fonts.families.get_mut(&FontFamily::Proportional) {
        family.push("chanthavong".to_owned());
    }
    if let Some(family) = fonts.families.get_mut(&FontFamily::Monospace) {
        family.push("chanthavong".to_owned());
    }
    ctx.set_fonts(fonts);

    let mut visuals = Visuals::dark();
    visuals.panel_fill = BG_DARK;
    visuals.window_fill = SURFACE_DARK;
    visuals.faint_bg_color = SURFACE_DARK;
    visuals.extreme_bg_color = Color32::from_rgb(6, 9, 7);
    visuals.selection.bg_fill = Color32::from_rgba_unmultiplied(132, 204, 22, 60);
    visuals.selection.stroke = Stroke::new(1.2_f32, ACCENT_LIME);
    visuals.hyperlink_color = ACCENT_LIME;
    visuals.widgets.noninteractive.bg_fill = SURFACE_DARK;
    visuals.widgets.noninteractive.corner_radius = CornerRadius::same(8);
    visuals.widgets.inactive.corner_radius = CornerRadius::same(8);
    visuals.widgets.hovered.corner_radius = CornerRadius::same(8);
    visuals.widgets.active.corner_radius = CornerRadius::same(8);
    ctx.set_visuals(visuals);
}
