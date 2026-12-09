//! GardenOS Contract — Single Source of Truth for all platforms.
//!
//! Wire-compatible with existing Nostr NIP-33 events (kinds 32000–32099)
//! and `garden-os-svelte` TypeScript models.

pub mod auth;
pub mod commands;
pub mod entities;
pub mod kinds;
pub mod simulator;
pub mod units;
pub mod weather;

pub use auth::*;
pub use commands::*;
pub use entities::*;
pub use kinds::*;
pub use simulator::*;
pub use units::*;
pub use weather::*;
