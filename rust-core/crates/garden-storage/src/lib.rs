//! Local-first storage abstraction (`StoreRepository`) + InMemory implementation.
//! SQLite WAL adapter plugs into this exact trait for iOS, macOS, Android, Windows, Linux.

use std::collections::HashMap;
use std::sync::RwLock;

use garden_contract::GardenState;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("storage lock poisoned")]
    LockPoisoned,
    #[error("serialization error: {0}")]
    Serde(#[from] serde_json::Error),
    #[error("io error: {0}")]
    Io(String),
}

pub trait StoreRepository: Send + Sync {
    fn load_state(&self, owner: &str) -> Result<GardenState, StorageError>;
    fn save_state(&self, owner: &str, state: &GardenState) -> Result<(), StorageError>;
}

/// Thread-safe in-memory store for tests, previews, and ephemeral simulator sessions.
#[derive(Default)]
pub struct InMemoryStoreRepository {
    snapshots: RwLock<HashMap<String, GardenState>>,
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
}
