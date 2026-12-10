//! GardenOS Headless CLI & Edge IoT Gateway entrypoint.

use garden_contract::ScaleTier;
use garden_ffi::{CoreRequest, GardenCore};

fn main() {
    let core = GardenCore::in_memory();
    let req = CoreRequest::ScaleCapabilities {
        tier: ScaleTier::Commercial,
    };
    let resp = core.invoke_json(&serde_json::to_string(&req).unwrap());
    println!("{resp}");
}
