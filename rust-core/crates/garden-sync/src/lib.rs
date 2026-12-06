//! Outbox coalescing & offline-first sync queue for GardenOS.

use garden_contract::{EntityRef, GardenKind};
use garden_nostr::build_d_tag;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OutboxState {
    Pending,
    Done,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutboxEntry {
    pub d_tag: String,
    pub kind: GardenKind,
    pub nostr_kind: u16,
    pub entity_id: String,
    pub state: OutboxState,
    pub attempts: u32,
}

/// Coalescing in-memory outbox (dedupes rapid mutations to the same NIP-33 `d` tag).
#[derive(Debug, Default, Clone)]
pub struct OutboxQueue {
    entries: Vec<OutboxEntry>,
}

impl OutboxQueue {
    pub fn enqueue(&mut self, entity: &EntityRef) {
        let d_tag = build_d_tag(entity.kind, &entity.id);
        if let Some(existing) = self.entries.iter_mut().find(|e| e.d_tag == d_tag) {
            existing.state = OutboxState::Pending;
            return;
        }
        self.entries.push(OutboxEntry {
            d_tag,
            kind: entity.kind,
            nostr_kind: entity.nostr_kind,
            entity_id: entity.id.clone(),
            state: OutboxState::Pending,
            attempts: 0,
        });
    }

    pub fn pending(&self) -> Vec<&OutboxEntry> {
        self.entries
            .iter()
            .filter(|e| e.state == OutboxState::Pending)
            .collect()
    }

    pub fn mark_done(&mut self, d_tag: &str) {
        if let Some(entry) = self.entries.iter_mut().find(|e| e.d_tag == d_tag) {
            entry.state = OutboxState::Done;
        }
    }
}
