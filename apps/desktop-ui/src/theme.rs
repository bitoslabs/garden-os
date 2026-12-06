//! GardenOS dark-first lime visual theme (mirrors `shared-resources/design-tokens.json`).

use eframe::egui::{Color32, Context, CornerRadius, Stroke, Visuals};

pub const BG_DARK: Color32 = Color32::from_rgb(9, 13, 11);
pub const SURFACE_DARK: Color32 = Color32::from_rgb(17, 24, 20);
pub const ACCENT_LIME: Color32 = Color32::from_rgb(132, 204, 22);
pub const TEXT_MUTED: Color32 = Color32::from_rgb(148, 163, 154);

pub fn apply_garden_theme(ctx: &Context) {
    let mut visuals = Visuals::dark();
    visuals.panel_fill = BG_DARK;
    visuals.window_fill = SURFACE_DARK;
    visuals.faint_bg_color = SURFACE_DARK;
    visuals.extreme_bg_color = Color32::from_rgb(6, 9, 7);
    visuals.selection.bg_fill = Color32::from_rgba_unmultiplied(132, 204, 22, 60);
    visuals.selection.stroke = Stroke::new(1.2, ACCENT_LIME);
    visuals.hyperlink_color = ACCENT_LIME;
    visuals.widgets.noninteractive.bg_fill = SURFACE_DARK;
    visuals.widgets.noninteractive.corner_radius = CornerRadius::same(8);
    visuals.widgets.inactive.corner_radius = CornerRadius::same(8);
    visuals.widgets.hovered.corner_radius = CornerRadius::same(8);
    visuals.widgets.active.corner_radius = CornerRadius::same(8);
    ctx.set_visuals(visuals);
}
