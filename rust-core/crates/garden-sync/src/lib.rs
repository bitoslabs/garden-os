//! Outbox coalescing & offline-first Nostr sync engine for GardenOS.

use garden_contract::{EntityRef, GardenKind};
use garden_nostr::{
    build_d_tag, extract_d_tag, is_nip44_encrypted, CryptoError, NostrSigner, PullFilter,
    RelayFailure, RelayPool,
};
use garden_storage::{StorageError, StoreRepository};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum SyncError {
    #[error("storage error: {0}")]
    Storage(#[from] StorageError),
    #[error("crypto error: {0}")]
    Crypto(#[from] CryptoError),
    #[error("no relays configured")]
    NoRelays,
    #[error("unknown garden nostr kind: {0}")]
    UnknownKind(u16),
}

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

/// Summary returned after flushing the persisted outbox to a `RelayPool`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPushReport {
    pub attempted: usize,
    pub pushed: usize,
    pub failed: usize,
    pub remaining_outbox: usize,
    pub errors: Vec<String>,
}

/// Decrypted and verified GardenOS NIP-33 event pulled from relays.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PulledGardenEvent {
    pub event_id: String,
    pub nostr_kind: u16,
    pub d_tag: Option<String>,
    pub created_at: u64,
    pub encrypted: bool,
    pub payload: Value,
}

/// Summary returned after pulling GardenOS events from a `RelayPool`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPullReport {
    pub relays_queried: usize,
    pub events: Vec<PulledGardenEvent>,
    pub failed_relays: Vec<RelayFailure>,
    pub decrypt_errors: Vec<String>,
}

/// Offline-first sync engine coordinating `StoreRepository`, `NostrSigner`, and `RelayPool`.
pub struct SyncEngine;

impl SyncEngine {
    /// Sign and publish every pending outbox entry for `owner` across `pool`.
    /// Entries accepted by at least one relay are removed from the outbox; failed entries
    /// stay queued with an incremented `attempts` counter for retry on next sync.
    pub fn push_outbox(
        store: &dyn StoreRepository,
        owner: &str,
        signer: &NostrSigner,
        pool: &RelayPool,
        encrypt_private: bool,
    ) -> Result<SyncPushReport, SyncError> {
        if pool.urls().is_empty() {
            return Err(SyncError::NoRelays);
        }

        let items = store.list_pending_outbox(owner)?;
        let mut report = SyncPushReport {
            attempted: items.len(),
            ..Default::default()
        };

        for mut item in items {
            let Some(kind) = GardenKind::from_u16(item.nostr_kind) else {
                report.failed += 1;
                report
                    .errors
                    .push(format!("unknown nostr kind {} for {}", item.nostr_kind, item.d_tag));
                continue;
            };

            let entity = EntityRef {
                kind,
                nostr_kind: item.nostr_kind,
                id: item.entity_id.clone(),
            };
            let payload: Value =
                serde_json::from_str(&item.payload_json).unwrap_or_else(|_| Value::Object(Default::default()));

            let event = signer.sign_garden_event(&entity, &payload, encrypt_private)?;
            let pub_res = pool.publish_event(&event);

            if !pub_res.accepted_relays.is_empty() {
                store.delete_outbox(&item.d_tag)?;
                report.pushed += 1;
            } else {
                item.attempts = item.attempts.saturating_add(1);
                store.upsert_outbox(&item)?;
                report.failed += 1;
                for fail in pub_res.failed_relays {
                    report
                        .errors
                        .push(format!("{} ({}): {}", item.d_tag, fail.relay, fail.reason));
                }
            }
        }

        report.remaining_outbox = store.list_pending_outbox(owner)?.len();
        Ok(report)
    }

    /// Pull all GardenOS NIP-33 events (`32000–32099`) authored by `signer`, verifying signatures
    /// and decrypting any NIP-44 self-encrypted payloads.
    pub fn pull_events(
        signer: &NostrSigner,
        pool: &RelayPool,
        since: Option<u64>,
    ) -> Result<SyncPullReport, SyncError> {
        if pool.urls().is_empty() {
            return Err(SyncError::NoRelays);
        }

        let filter = PullFilter::for_garden_author(signer.pubkey_hex(), since);
        let pull_res = pool.pull_events(&filter);

        let mut events = Vec::with_capacity(pull_res.events.len());
        let mut decrypt_errors = Vec::new();

        for ev in pull_res.events {
            let encrypted = is_nip44_encrypted(&ev);
            let plaintext = if encrypted {
                match signer.decrypt_from_self(&ev.content) {
                    Ok(pt) => pt,
                    Err(e) => {
                        decrypt_errors.push(format!("{}: {e}", ev.id.to_hex()));
                        continue;
                    }
                }
            } else {
                ev.content.clone()
            };

            let payload: Value = match serde_json::from_str(&plaintext) {
                Ok(v) => v,
                Err(e) => {
                    decrypt_errors.push(format!("{}: invalid JSON payload: {e}", ev.id.to_hex()));
                    continue;
                }
            };

            events.push(PulledGardenEvent {
                event_id: ev.id.to_hex(),
                nostr_kind: ev.kind.as_u16(),
                d_tag: extract_d_tag(&ev),
                created_at: ev.created_at.as_secs(),
                encrypted,
                payload,
            });
        }

        Ok(SyncPullReport {
            relays_queried: pull_res.relays_queried,
            events,
            failed_relays: pull_res.failed_relays,
            decrypt_errors,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use garden_contract::garden_kinds;
    use garden_nostr::RelayConfig;
    use garden_storage::{InMemoryStoreRepository, StoredOutboxItem};
    use nostr::event::Event;
    use serde_json::json;
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};
    use std::thread;
    use tungstenite::Message;

    fn spawn_mock_relay(expected_conns: usize) -> (String, thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("ws://{}", listener.local_addr().unwrap());
        let stored: Arc<Mutex<Vec<Event>>> = Arc::new(Mutex::new(Vec::new()));
        let stored_clone = Arc::clone(&stored);

        let handle = thread::spawn(move || {
            for _ in 0..expected_conns {
                let (stream, _) = listener.accept().unwrap();
                let mut ws = tungstenite::accept(stream).unwrap();
                while let Ok(msg) = ws.read() {
                    let Message::Text(text) = msg else {
                        if matches!(msg, Message::Close(_)) {
                            break;
                        }
                        continue;
                    };
                    let val: Value = serde_json::from_str(&text).unwrap();
                    let arr = val.as_array().unwrap();
                    match arr[0].as_str().unwrap() {
                        "EVENT" => {
                            let ev: Event = serde_json::from_value(arr[1].clone()).unwrap();
                            let id = ev.id.to_hex();
                            stored_clone.lock().unwrap().push(ev);
                            ws.send(Message::Text(json!(["OK", id, true, ""]).to_string().into()))
                                .unwrap();
                            break;
                        }
                        "REQ" => {
                            let sub_id = arr[1].as_str().unwrap().to_string();
                            let snapshot = stored_clone.lock().unwrap().clone();
                            for ev in snapshot {
                                ws.send(Message::Text(
                                    json!(["EVENT", &sub_id, ev]).to_string().into(),
                                ))
                                .unwrap();
                            }
                            ws.send(Message::Text(json!(["EOSE", &sub_id]).to_string().into()))
                                .unwrap();
                        }
                        "CLOSE" => break,
                        _ => {}
                    }
                }
            }
        });
        (url, handle)
    }

    #[test]
    fn push_encrypted_outbox_and_pull_roundtrip() {
        let (url, handle) = spawn_mock_relay(2);
        let store = InMemoryStoreRepository::new();
        let signer = NostrSigner::generate();
        let pool = RelayPool::new(RelayConfig::new(vec![url]).with_timeout(2_000));

        store
            .upsert_outbox(&StoredOutboxItem {
                d_tag: build_d_tag(GardenKind::ExpenseRecord, "exp_1"),
                owner: "local".into(),
                nostr_kind: garden_kinds::EXPENSE_RECORD,
                entity_id: "exp_1".into(),
                payload_json: json!({"amount": 42.5, "currency": "USD"}).to_string(),
                attempts: 0,
                updated_at: 1_700_000_000,
            })
            .unwrap();

        let push = SyncEngine::push_outbox(&store, "local", &signer, &pool, true).unwrap();
        assert_eq!(push.attempted, 1);
        assert_eq!(push.pushed, 1);
        assert_eq!(push.failed, 0);
        assert_eq!(push.remaining_outbox, 0);

        let pull = SyncEngine::pull_events(&signer, &pool, None).unwrap();
        assert_eq!(pull.events.len(), 1);
        assert!(pull.events[0].encrypted);
        assert_eq!(pull.events[0].payload["amount"], 42.5);
        assert!(pull.decrypt_errors.is_empty());

        handle.join().unwrap();
    }
}
