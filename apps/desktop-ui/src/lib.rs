//! Shared native desktop UI coordinator for Windows (`apps/windows`) and Linux (`apps/linux`).

use garden_contract::ScaleTier;
use garden_ffi::{CoreRequest, GardenCore};

pub fn boot_desktop_shell(platform: &str) {
    let core = GardenCore::in_memory();
    let req = CoreRequest::ScaleCapabilities {
        tier: ScaleTier::Smallholder,
    };
    let payload = serde_json::to_string(&req).unwrap_or_default();
    let resp = core.invoke_json(&payload);
    println!("[GardenOS Desktop:{platform}] Core ready -> {resp}");
}
