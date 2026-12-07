//! Live WebSocket Nostr Relay Pool (`EVENT`/`OK` publish and `REQ`/`EVENT`/`EOSE`/`CLOSE` pull).
//!
//! Uses synchronous `tungstenite` with `rustls-tls-webpki-roots` (pure Rust TLS, zero `unsafe`)
//! so every native shell (macOS, iOS, Android, Windows, Linux, CLI) can sync offline-first
//! without requiring an async runtime across the C-ABI boundary.

use std::collections::HashMap;
use std::net::TcpStream;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use nostr::event::Event;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tungstenite::stream::MaybeTlsStream;
use tungstenite::{connect, Message, WebSocket};

/// Default per-relay read/write timeout in milliseconds.
pub const DEFAULT_RELAY_TIMEOUT_MS: u64 = 6_000;

/// Configuration for a Nostr relay pool.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayConfig {
    pub urls: Vec<String>,
    #[serde(default = "default_timeout_ms")]
    pub timeout_ms: u64,
}

fn default_timeout_ms() -> u64 {
    DEFAULT_RELAY_TIMEOUT_MS
}

impl RelayConfig {
    pub fn new(urls: Vec<String>) -> Self {
        Self {
            urls,
            timeout_ms: DEFAULT_RELAY_TIMEOUT_MS,
        }
    }

    pub fn with_timeout(mut self, timeout_ms: u64) -> Self {
        self.timeout_ms = timeout_ms.max(250);
        self
    }
}

/// Failure details for a single relay during publish or pull.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayFailure {
    pub relay: String,
    pub reason: String,
}

/// Result of publishing a single signed event across the relay pool.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublishResult {
    pub event_id: String,
    pub accepted_relays: Vec<String>,
    pub failed_relays: Vec<RelayFailure>,
}

/// NIP-01 subscription filter used by `RelayPool::pull_events`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullFilter {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub authors: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub kinds: Vec<u16>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub since: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<usize>,
}

impl PullFilter {
    /// Build a filter for all GardenOS NIP-33 kinds (`32000–32099`) authored by `pubkey_hex`.
    pub fn for_garden_author(pubkey_hex: String, since: Option<u64>) -> Self {
        Self {
            authors: vec![pubkey_hex],
            kinds: (32000..=32099).collect(),
            since,
            limit: None,
        }
    }

    fn to_nostr_filter_json(&self) -> Value {
        let mut obj = serde_json::Map::new();
        if !self.authors.is_empty() {
            obj.insert("authors".into(), json!(self.authors));
        }
        if !self.kinds.is_empty() {
            obj.insert("kinds".into(), json!(self.kinds));
        }
        if let Some(since) = self.since {
            obj.insert("since".into(), json!(since));
        }
        if let Some(limit) = self.limit {
            obj.insert("limit".into(), json!(limit));
        }
        Value::Object(obj)
    }
}

/// Result of pulling events from the relay pool (verified & deduplicated by NIP-33 `d` tag).
#[derive(Debug, Clone)]
pub struct PullResult {
    pub events: Vec<Event>,
    pub relays_queried: usize,
    pub failed_relays: Vec<RelayFailure>,
}

/// Synchronous Nostr WebSocket relay pool.
#[derive(Debug, Clone)]
pub struct RelayPool {
    config: RelayConfig,
}

impl RelayPool {
    pub fn new(config: RelayConfig) -> Self {
        Self { config }
    }

    pub fn from_urls(urls: Vec<String>) -> Self {
        Self::new(RelayConfig::new(urls))
    }

    pub fn urls(&self) -> &[String] {
        &self.config.urls
    }

    /// Publish a signed NIP-33 event to all configured relays and collect `OK` acknowledgements.
    pub fn publish_event(&self, event: &Event) -> PublishResult {
        let event_id = event.id.to_hex();
        let mut accepted_relays = Vec::new();
        let mut failed_relays = Vec::new();

        let wire = match serde_json::to_string(&json!(["EVENT", event])) {
            Ok(s) => s,
            Err(e) => {
                for url in &self.config.urls {
                    failed_relays.push(RelayFailure {
                        relay: url.clone(),
                        reason: format!("serialize error: {e}"),
                    });
                }
                return PublishResult {
                    event_id,
                    accepted_relays,
                    failed_relays,
                };
            }
        };

        let timeout = Duration::from_millis(self.config.timeout_ms);
        for url in &self.config.urls {
            match publish_to_single_relay(url, &event_id, &wire, timeout) {
                Ok(()) => accepted_relays.push(url.clone()),
                Err(reason) => failed_relays.push(RelayFailure {
                    relay: url.clone(),
                    reason,
                }),
            }
        }

        PublishResult {
            event_id,
            accepted_relays,
            failed_relays,
        }
    }

    /// Query all configured relays using NIP-01 `REQ` until `EOSE`, verify BIP-340 signatures,
    /// and deduplicate NIP-33 parameterized replaceable events keeping the newest `created_at`.
    pub fn pull_events(&self, filter: &PullFilter) -> PullResult {
        let mut failed_relays = Vec::new();
        let mut relays_queried = 0usize;
        // Key: NIP-33 `(kind, pubkey, d_tag)` if `d` tag present, else event id hex.
        let mut latest_by_key: HashMap<String, Event> = HashMap::new();

        let timeout = Duration::from_millis(self.config.timeout_ms);
        let sub_id = format!(
            "garden-pull-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        );
        let req_wire = json!(["REQ", &sub_id, filter.to_nostr_filter_json()]).to_string();
        let close_wire = json!(["CLOSE", &sub_id]).to_string();

        for url in &self.config.urls {
            relays_queried += 1;
            match pull_from_single_relay(url, &sub_id, &req_wire, &close_wire, timeout) {
                Ok(events) => {
                    for ev in events {
                        if ev.verify().is_err() {
                            continue;
                        }
                        let dedupe_key = nip33_dedupe_key(&ev);
                        match latest_by_key.get(&dedupe_key) {
                            Some(existing) if existing.created_at >= ev.created_at => {}
                            _ => {
                                latest_by_key.insert(dedupe_key, ev);
                            }
                        }
                    }
                }
                Err(reason) => failed_relays.push(RelayFailure {
                    relay: url.clone(),
                    reason,
                }),
            }
        }

        let mut events: Vec<Event> = latest_by_key.into_values().collect();
        events.sort_by_key(|e| e.created_at);

        PullResult {
            events,
            relays_queried,
            failed_relays,
        }
    }
}

fn configure_socket_timeout(socket: &mut WebSocket<MaybeTlsStream<TcpStream>>, timeout: Duration) {
    let tcp: &TcpStream = match socket.get_ref() {
        MaybeTlsStream::Plain(s) => s,
        MaybeTlsStream::Rustls(s) => s.get_ref(),
        _ => return,
    };
    let _ = tcp.set_read_timeout(Some(timeout));
    let _ = tcp.set_write_timeout(Some(timeout));
}

fn publish_to_single_relay(
    url: &str,
    event_id: &str,
    wire_json: &str,
    timeout: Duration,
) -> Result<(), String> {
    let (mut socket, _resp) = connect(url).map_err(|e| format!("connect failed: {e}"))?;
    configure_socket_timeout(&mut socket, timeout);

    socket
        .send(Message::Text(wire_json.into()))
        .map_err(|e| format!("send failed: {e}"))?;

    // Wait for `["OK", <event_id>, <bool>, <message>]` (ignoring unrelated NOTICE/PING frames).
    for _ in 0..32 {
        match socket.read() {
            Ok(Message::Text(text)) => {
                let parsed: Value = match serde_json::from_str(&text) {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                if let Some(arr) = parsed.as_array()
                    && arr.first().and_then(Value::as_str) == Some("OK")
                    && arr.get(1).and_then(Value::as_str) == Some(event_id)
                {
                    let accepted = arr.get(2).and_then(Value::as_bool).unwrap_or(false);
                    let msg = arr.get(3).and_then(Value::as_str).unwrap_or("");
                    let _ = socket.close(None);
                    return if accepted {
                        Ok(())
                    } else {
                        Err(if msg.is_empty() {
                            "relay rejected event".into()
                        } else {
                            msg.to_string()
                        })
                    };
                }
            }
            Ok(Message::Ping(payload)) => {
                let _ = socket.send(Message::Pong(payload));
            }
            Ok(Message::Close(_)) => {
                return Err("relay closed connection before OK".into());
            }
            Ok(_) => {}
            Err(e) => return Err(format!("read failed: {e}")),
        }
    }

    let _ = socket.close(None);
    Err("timed out waiting for OK".into())
}

fn pull_from_single_relay(
    url: &str,
    sub_id: &str,
    req_wire: &str,
    close_wire: &str,
    timeout: Duration,
) -> Result<Vec<Event>, String> {
    let (mut socket, _resp) = connect(url).map_err(|e| format!("connect failed: {e}"))?;
    configure_socket_timeout(&mut socket, timeout);

    socket
        .send(Message::Text(req_wire.into()))
        .map_err(|e| format!("send REQ failed: {e}"))?;

    let mut events = Vec::new();
    loop {
        match socket.read() {
            Ok(Message::Text(text)) => {
                let parsed: Value = match serde_json::from_str(&text) {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                let Some(arr) = parsed.as_array() else {
                    continue;
                };
                match arr.first().and_then(Value::as_str) {
                    Some("EVENT")
                        if arr.get(1).and_then(Value::as_str) == Some(sub_id) =>
                    {
                        if let Some(ev_val) = arr.get(2)
                            && let Ok(ev) = serde_json::from_value::<Event>(ev_val.clone())
                        {
                            events.push(ev);
                        }
                    }
                    Some("EOSE")
                        if arr.get(1).and_then(Value::as_str) == Some(sub_id) =>
                    {
                        let _ = socket.send(Message::Text(close_wire.into()));
                        let _ = socket.close(None);
                        return Ok(events);
                    }
                    Some("CLOSED")
                        if arr.get(1).and_then(Value::as_str) == Some(sub_id) =>
                    {
                        let reason = arr
                            .get(2)
                            .and_then(Value::as_str)
                            .unwrap_or("subscription closed by relay");
                        let _ = socket.close(None);
                        return Err(reason.to_string());
                    }
                    _ => {}
                }
            }
            Ok(Message::Ping(payload)) => {
                let _ = socket.send(Message::Pong(payload));
            }
            Ok(Message::Close(_)) => {
                return Ok(events);
            }
            Ok(_) => {}
            Err(e) => return Err(format!("read failed: {e}")),
        }
    }
}

/// Extract NIP-33 `d` tag value if present.
pub fn extract_d_tag(event: &Event) -> Option<String> {
    event.tags.iter().find_map(|tag| {
        let slice = tag.as_slice();
        if slice.first().map(String::as_str) == Some("d") {
            slice.get(1).cloned()
        } else {
            None
        }
    })
}

/// Check if an event has `["enc", "nip44"]` tag.
pub fn is_nip44_encrypted(event: &Event) -> bool {
    event.tags.iter().any(|tag| {
        let slice = tag.as_slice();
        slice.first().map(String::as_str) == Some("enc")
            && slice.get(1).map(String::as_str) == Some("nip44")
    })
}

fn nip33_dedupe_key(event: &Event) -> String {
    if let Some(d_tag) = extract_d_tag(event) {
        format!(
            "{}:{}:{}",
            event.kind.as_u16(),
            event.pubkey.to_hex(),
            d_tag
        )
    } else {
        event.id.to_hex()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::NostrSigner;
    use garden_contract::{garden_kinds, EntityRef, GardenKind};
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};
    use std::thread;

    /// Spawn a tiny in-process NIP-01 mock WebSocket relay for offline unit tests.
    fn spawn_mock_relay(
        expected_connections: usize,
    ) -> (String, Arc<Mutex<Vec<Event>>>, thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind ephemeral port");
        let addr = listener.local_addr().unwrap();
        let url = format!("ws://{addr}");
        let stored: Arc<Mutex<Vec<Event>>> = Arc::new(Mutex::new(Vec::new()));
        let stored_clone = Arc::clone(&stored);

        let handle = thread::spawn(move || {
            for _ in 0..expected_connections {
                let (stream, _) = listener.accept().expect("accept tcp");
                let mut ws = tungstenite::accept(stream).expect("ws handshake");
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
                            let ok = json!(["OK", id, true, ""]).to_string();
                            ws.send(Message::Text(ok.into())).unwrap();
                            break;
                        }
                        "REQ" => {
                            let sub_id = arr[1].as_str().unwrap().to_string();
                            let snapshot = stored_clone.lock().unwrap().clone();
                            for ev in snapshot {
                                let ev_msg = json!(["EVENT", &sub_id, ev]).to_string();
                                ws.send(Message::Text(ev_msg.into())).unwrap();
                            }
                            let eose = json!(["EOSE", &sub_id]).to_string();
                            ws.send(Message::Text(eose.into())).unwrap();
                        }
                        "CLOSE" => break,
                        _ => {}
                    }
                }
            }
        });

        (url, stored, handle)
    }

    #[test]
    fn publish_and_pull_roundtrip_over_websocket() {
        let (url, stored, handle) = spawn_mock_relay(2);
        let signer = NostrSigner::generate();
        let entity = EntityRef {
            kind: GardenKind::FieldPlot,
            nostr_kind: garden_kinds::FIELD_PLOT,
            id: "plot_ws_1".into(),
        };
        let event = signer
            .sign_garden_event(&entity, &json!({"name": "North Bed"}), false)
            .unwrap();

        let pool = RelayPool::new(RelayConfig::new(vec![url]).with_timeout(2_000));

        let pub_res = pool.publish_event(&event);
        assert_eq!(pub_res.accepted_relays.len(), 1);
        assert!(pub_res.failed_relays.is_empty());
        assert_eq!(stored.lock().unwrap().len(), 1);

        let pull_res = pool.pull_events(&PullFilter::for_garden_author(signer.pubkey_hex(), None));
        assert_eq!(pull_res.relays_queried, 1);
        assert!(pull_res.failed_relays.is_empty());
        assert_eq!(pull_res.events.len(), 1);
        assert_eq!(
            extract_d_tag(&pull_res.events[0]).as_deref(),
            Some("garden:32001:plot_ws_1")
        );

        handle.join().unwrap();
    }
}
