//! Local-first storage abstraction (`StoreRepository`) with:
//! - `SqliteStoreRepository` (SQLite WAL mode, bundled, zero external DB setup)
//! - `InMemoryStoreRepository` (for fast tests, previews, and ephemeral simulator sessions)

use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};

use garden_contract::GardenState;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("storage lock poisoned")]
    LockPoisoned,
    #[error("sqlite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("serialization error: {0}")]
    Serde(#[from] serde_json::Error),
    #[error("io error: {0}")]
    Io(String),
}

/// Persisted outbox item waiting for Nostr relay publication.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredOutboxItem {
    pub d_tag: String,
    pub owner: String,
    pub nostr_kind: u16,
    pub entity_id: String,
    pub payload_json: String,
    pub attempts: u32,
    pub updated_at: i64,
}

pub trait StoreRepository: Send + Sync {
    fn load_state(&self, owner: &str) -> Result<GardenState, StorageError>;
    fn save_state(&self, owner: &str, state: &GardenState) -> Result<(), StorageError>;
    fn upsert_outbox(&self, item: &StoredOutboxItem) -> Result<(), StorageError>;
    fn list_pending_outbox(&self, owner: &str) -> Result<Vec<StoredOutboxItem>, StorageError>;
    fn delete_outbox(&self, d_tag: &str) -> Result<(), StorageError>;
}

fn now_unix_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Thread-safe in-memory store for unit tests and ephemeral sessions.
#[derive(Default)]
pub struct InMemoryStoreRepository {
    snapshots: RwLock<HashMap<String, GardenState>>,
    outbox: RwLock<HashMap<String, StoredOutboxItem>>,
}

impl InMemoryStoreRepository {
    pub fn new() -> Self {
        Self::default()
    }
}

impl StoreRepository for InMemoryStoreRepository {
    fn load_state(&self, owner: &str) -> Result<GardenState, StorageError> {
        let map = self.snapshots.read().map_err(|_| StorageError::LockPoisoned)?;
        Ok(map.get(owner).cloned().unwrap_or_default())
    }

    fn save_state(&self, owner: &str, state: &GardenState) -> Result<(), StorageError> {
        let mut map = self.snapshots.write().map_err(|_| StorageError::LockPoisoned)?;
        map.insert(owner.to_string(), state.clone());
        Ok(())
    }

    fn upsert_outbox(&self, item: &StoredOutboxItem) -> Result<(), StorageError> {
        let mut map = self.outbox.write().map_err(|_| StorageError::LockPoisoned)?;
        map.insert(item.d_tag.clone(), item.clone());
        Ok(())
    }

    fn list_pending_outbox(&self, owner: &str) -> Result<Vec<StoredOutboxItem>, StorageError> {
        let map = self.outbox.read().map_err(|_| StorageError::LockPoisoned)?;
        Ok(map
            .values()
            .filter(|i| i.owner == owner)
            .cloned()
            .collect())
    }

    fn delete_outbox(&self, d_tag: &str) -> Result<(), StorageError> {
        let mut map = self.outbox.write().map_err(|_| StorageError::LockPoisoned)?;
        map.remove(d_tag);
        Ok(())
    }
}

/// Production SQLite WAL repository shared by iOS, macOS, Android, Windows, Linux, and CLI.
pub struct SqliteStoreRepository {
    conn: Mutex<Connection>,
}

impl SqliteStoreRepository {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, StorageError> {
        if let Some(parent) = path.as_ref().parent()
            && !parent.as_os_str().is_empty()
        {
            std::fs::create_dir_all(parent).map_err(|e| StorageError::Io(e.to_string()))?;
        }
        let conn = Connection::open(path)?;
        Self::init_connection(conn)
    }

    pub fn open_in_memory() -> Result<Self, StorageError> {
        let conn = Connection::open_in_memory()?;
        Self::init_connection(conn)
    }

    fn init_connection(conn: Connection) -> Result<Self, StorageError> {
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS garden_snapshots (
                owner TEXT PRIMARY KEY NOT NULL,
                state_json TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS garden_outbox (
                d_tag TEXT PRIMARY KEY NOT NULL,
                owner TEXT NOT NULL,
                nostr_kind INTEGER NOT NULL,
                entity_id TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                updated_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_garden_outbox_owner
                ON garden_outbox (owner, updated_at);
            ",
        )?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }
}

impl StoreRepository for SqliteStoreRepository {
    fn load_state(&self, owner: &str) -> Result<GardenState, StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        let raw: Option<String> = conn
            .query_row(
                "SELECT state_json FROM garden_snapshots WHERE owner = ?1",
                params![owner],
                |row| row.get(0),
            )
            .optional()?;
        match raw {
            Some(json) => Ok(serde_json::from_str(&json)?),
            None => Ok(GardenState::default()),
        }
    }

    fn save_state(&self, owner: &str, state: &GardenState) -> Result<(), StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        let json = serde_json::to_string(state)?;
        let now = now_unix_ms();
        conn.execute(
            "INSERT INTO garden_snapshots (owner, state_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(owner) DO UPDATE SET
                state_json = excluded.state_json,
                updated_at = excluded.updated_at",
            params![owner, json, now],
        )?;
        Ok(())
    }

    fn upsert_outbox(&self, item: &StoredOutboxItem) -> Result<(), StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        conn.execute(
            "INSERT INTO garden_outbox (d_tag, owner, nostr_kind, entity_id, payload_json, attempts, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(d_tag) DO UPDATE SET
                payload_json = excluded.payload_json,
                attempts = excluded.attempts,
                updated_at = excluded.updated_at",
            params![
                item.d_tag,
                item.owner,
                item.nostr_kind as i64,
                item.entity_id,
                item.payload_json,
                item.attempts as i64,
                item.updated_at,
            ],
        )?;
        Ok(())
    }

    fn list_pending_outbox(&self, owner: &str) -> Result<Vec<StoredOutboxItem>, StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT d_tag, owner, nostr_kind, entity_id, payload_json, attempts, updated_at
             FROM garden_outbox
             WHERE owner = ?1
             ORDER BY updated_at ASC",
        )?;
        let rows = stmt.query_map(params![owner], |row| {
            Ok(StoredOutboxItem {
                d_tag: row.get(0)?,
                owner: row.get(1)?,
                nostr_kind: row.get::<_, i64>(2)? as u16,
                entity_id: row.get(3)?,
                payload_json: row.get(4)?,
                attempts: row.get::<_, i64>(5)? as u32,
                updated_at: row.get(6)?,
            })
        })?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row?);
        }
        Ok(items)
    }

    fn delete_outbox(&self, d_tag: &str) -> Result<(), StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        conn.execute("DELETE FROM garden_outbox WHERE d_tag = ?1", params![d_tag])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use garden_contract::{AreaUnit, Plot, SpaceType};

    #[test]
    fn sqlite_persists_state_and_coalesces_outbox() {
        let repo = SqliteStoreRepository::open_in_memory().unwrap();
        let mut state = GardenState::default();
        state.plots.push(Plot {
            id: "plot_1".into(),
            name: "South Field".into(),
            space_type: SpaceType::Field,
            area: 2.0,
            area_unit: AreaUnit::Rai,
            soil_type: Some("clay_loam".into()),
            sun_exposure: None,
            zone: None,
            active_crop_id: None,
            notes: None,
        });

        repo.save_state("npub_test", &state).unwrap();
        let loaded = repo.load_state("npub_test").unwrap();
        assert_eq!(loaded.plots.len(), 1);
        assert_eq!(loaded.plots[0].name, "South Field");

        let item = StoredOutboxItem {
            d_tag: "garden:32001:plot_1".into(),
            owner: "npub_test".into(),
            nostr_kind: 32001,
            entity_id: "plot_1".into(),
            payload_json: "{\"name\":\"South Field\"}".into(),
            attempts: 0,
            updated_at: 1_700_000_000_000,
        };
        repo.upsert_outbox(&item).unwrap();
        repo.upsert_outbox(&item).unwrap(); // coalesced by PRIMARY KEY d_tag
        assert_eq!(repo.list_pending_outbox("npub_test").unwrap().len(), 1);

        repo.delete_outbox("garden:32001:plot_1").unwrap();
        assert!(repo.list_pending_outbox("npub_test").unwrap().is_empty());
    }
}
