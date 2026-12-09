//! GardenOS Nostr NIP-33 (`32000–32099`) event codec, BIP-340 signing, NIP-44 v2 encryption,
//! and live WebSocket relay pool (`publish` / `pull` / `EOSE`).

pub mod relay;

pub use relay::{
    extract_d_tag, is_nip44_encrypted, PublishResult, PullFilter, PullResult, RelayConfig,
    RelayFailure, RelayPool, DEFAULT_RELAY_TIMEOUT_MS,
};

use garden_contract::{AuthSnapshot, EntityRef, GardenKind, LoginMethod};
use nostr::event::{Event, EventBuilder, FinalizeEvent, Kind, Tag};
use nostr::key::{Keys, PublicKey};
use nostr::nips::nip19::ToBech32;
use nostr::nips::nip44::{self, Version as Nip44Version};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

pub const GARDEN_APP_TAG: &str = "garden-os";
pub const SCHEMA_VERSION: &str = "1";

#[derive(Debug, Error)]
pub enum CryptoError {
    #[error("invalid nostr key: {0}")]
    InvalidKey(String),
    #[error("nip-44 encryption error: {0}")]
    Nip44(String),
    #[error("event signing error: {0}")]
    Sign(String),
    #[error("serialization error: {0}")]
    Serde(#[from] serde_json::Error),
}

/// Public identity metadata safe to return across FFI / UI boundaries.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdentityInfo {
    pub pubkey_hex: String,
    pub npub: String,
}

/// Normalize an `npub`/hex public key to its canonical lowercase hex form.
pub fn normalize_public_key(input: &str) -> Result<String, CryptoError> {
    let pubkey = PublicKey::parse(input.trim())
        .map_err(|e| CryptoError::InvalidKey(e.to_string()))?;
    Ok(pubkey.to_hex())
}

/// Encode an `npub` (or accept an already-encoded one) from a hex public key.
pub fn public_key_to_npub(pubkey_hex_or_npub: &str) -> Result<String, CryptoError> {
    let pubkey = PublicKey::parse(pubkey_hex_or_npub.trim())
        .map_err(|e| CryptoError::InvalidKey(e.to_string()))?;
    Ok(pubkey.to_bech32().unwrap_or_else(|e| match e {}))
}

/// Build a public-key-only (read-only) auth snapshot from `npub` or hex.
pub fn auth_snapshot_read_only(pubkey_hex_or_npub: &str) -> Result<AuthSnapshot, CryptoError> {
    let pubkey_hex = normalize_public_key(pubkey_hex_or_npub)?;
    let npub = public_key_to_npub(&pubkey_hex)?;
    Ok(AuthSnapshot::read_only(pubkey_hex, npub))
}

/// Build a signing auth snapshot from a secret key (`nsec` or hex), without retaining it.
pub fn auth_snapshot_from_secret(secret: &str) -> Result<AuthSnapshot, CryptoError> {
    let signer = NostrSigner::from_secret(secret)?;
    signer.auth_snapshot()
}

/// Build a signing auth snapshot for a remote signer (NIP-07/NIP-46) that only
/// exposed its public key, without any local secret.
pub fn auth_snapshot_remote(
    login_method: LoginMethod,
    pubkey_hex_or_npub: &str,
) -> Result<AuthSnapshot, CryptoError> {
    if !matches!(login_method, LoginMethod::Nip07 | LoginMethod::Nip46) {
        return Err(CryptoError::InvalidKey(
            "remote auth snapshot requires nip07 or nip46".into(),
        ));
    }
    let pubkey_hex = normalize_public_key(pubkey_hex_or_npub)?;
    let npub = public_key_to_npub(&pubkey_hex)?;
    Ok(AuthSnapshot::signing(login_method, pubkey_hex, npub))
}

/// Unsigned NIP-33 event template ready for remote (NIP-07/NIP-46) or local signing.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NostrEventTemplate {
    pub kind: u16,
    pub created_at: u64,
    pub tags: Vec<Vec<String>>,
    pub content: String,
}

/// Local Nostr signer backed by `nostr::Keys` (BIP-340 Schnorr + NIP-44 v2).
/// Private keys should be stored in OS Keychain/Keystore and loaded into memory at runtime.
#[derive(Clone)]
pub struct NostrSigner {
    keys: Keys,
}

impl NostrSigner {
    pub fn generate() -> Self {
        Self {
            keys: Keys::generate(),
        }
    }

    pub fn from_secret(secret_hex_or_nsec: &str) -> Result<Self, CryptoError> {
        let keys = Keys::parse(secret_hex_or_nsec)
            .map_err(|e| CryptoError::InvalidKey(e.to_string()))?;
        Ok(Self { keys })
    }

    pub fn pubkey_hex(&self) -> String {
        self.keys.public_key().to_hex()
    }

    pub fn npub(&self) -> Result<String, CryptoError> {
        Ok(self
            .keys
            .public_key()
            .to_bech32()
            .unwrap_or_else(|e| match e {}))
    }

    pub fn nsec(&self) -> Result<String, CryptoError> {
        Ok(self
            .keys
            .secret_key()
            .to_bech32()
            .unwrap_or_else(|e| match e {}))
    }

    pub fn identity_info(&self) -> Result<IdentityInfo, CryptoError> {
        Ok(IdentityInfo {
            pubkey_hex: self.pubkey_hex(),
            npub: self.npub()?,
        })
    }

    /// Public auth snapshot for a locally-loaded secret (`nsec` login method).
    pub fn auth_snapshot(&self) -> Result<AuthSnapshot, CryptoError> {
        Ok(AuthSnapshot::signing(
            LoginMethod::Nsec,
            self.pubkey_hex(),
            self.npub()?,
        ))
    }

    /// Encrypt private farm data (finances, yields, payroll) to self using NIP-44 v2.
    pub fn encrypt_to_self(&self, plaintext: &str) -> Result<String, CryptoError> {
        nip44::encrypt(
            self.keys.secret_key(),
            &self.keys.public_key(),
            plaintext,
            Nip44Version::V2,
        )
        .map_err(|e| CryptoError::Nip44(e.to_string()))
    }

    /// Decrypt a self-encrypted NIP-44 v2 payload.
    pub fn decrypt_from_self(&self, ciphertext: &str) -> Result<String, CryptoError> {
        nip44::decrypt(self.keys.secret_key(), &self.keys.public_key(), ciphertext)
            .map_err(|e| CryptoError::Nip44(e.to_string()))
    }

    /// Build and sign a NIP-33 GardenOS event (`32000–32099`), optionally NIP-44 self-encrypted.
    pub fn sign_garden_event(
        &self,
        entity: &EntityRef,
        payload: &Value,
        encrypt_private: bool,
    ) -> Result<Event, CryptoError> {
        let raw_content = serde_json::to_string(payload)?;
        let content = if encrypt_private {
            self.encrypt_to_self(&raw_content)?
        } else {
            raw_content
        };

        let mut raw_tags = vec![
            vec!["d".to_string(), build_d_tag(entity.kind, &entity.id)],
            vec!["app".to_string(), GARDEN_APP_TAG.to_string()],
            vec!["v".to_string(), SCHEMA_VERSION.to_string()],
        ];
        if encrypt_private {
            raw_tags.push(vec!["enc".to_string(), "nip44".to_string()]);
        }

        let tags = raw_tags
            .into_iter()
            .map(|t| Tag::parse(t).map_err(|e| CryptoError::Sign(e.to_string())))
            .collect::<Result<Vec<Tag>, CryptoError>>()?;

        EventBuilder::new(Kind::from_u16(entity.nostr_kind), content)
            .tags(tags)
            .finalize(&self.keys)
            .map_err(|e| CryptoError::Sign(e.to_string()))
    }

    /// Serialize a signed event directly to standard Nostr JSON wire format.
    pub fn sign_garden_event_json(
        &self,
        entity: &EntityRef,
        payload: &Value,
        encrypt_private: bool,
    ) -> Result<String, CryptoError> {
        let event = self.sign_garden_event(entity, payload, encrypt_private)?;
        Ok(serde_json::to_string(&event)?)
    }
}

/// Build a canonical NIP-33 `d` tag for any GardenOS entity (`garden:<kind>:<id>`).
pub fn build_d_tag(kind: GardenKind, id: &str) -> String {
    format!("garden:{}:{}", kind.as_u16(), id)
}

/// Build an unsigned NIP-33 event template from an entity reference and JSON payload.
pub fn build_event_template(
    entity: &EntityRef,
    payload: &Value,
    created_at: u64,
) -> Result<NostrEventTemplate, serde_json::Error> {
    let content = serde_json::to_string(payload)?;
    Ok(NostrEventTemplate {
        kind: entity.nostr_kind,
        created_at,
        tags: vec![
            vec!["d".into(), build_d_tag(entity.kind, &entity.id)],
            vec!["app".into(), GARDEN_APP_TAG.into()],
            vec!["v".into(), SCHEMA_VERSION.into()],
        ],
        content,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use garden_contract::garden_kinds;

    #[test]
    fn builds_nip33_template_with_d_tag() {
        let entity = EntityRef {
            kind: GardenKind::FieldPlot,
            nostr_kind: garden_kinds::FIELD_PLOT,
            id: "plot_1".into(),
        };
        let tpl = build_event_template(&entity, &serde_json::json!({"name": "Bed A"}), 1700000000)
            .unwrap();
        assert_eq!(tpl.kind, 32001);
        assert_eq!(tpl.tags[0], vec!["d", "garden:32001:plot_1"]);
    }

    #[test]
    fn normalizes_keys_and_builds_auth_snapshots() {
        let signer = NostrSigner::generate();
        let npub = signer.npub().unwrap();
        let pubkey_hex = signer.pubkey_hex();

        assert_eq!(normalize_public_key(&npub).unwrap(), pubkey_hex);
        assert_eq!(public_key_to_npub(&pubkey_hex).unwrap(), npub);

        let read_only = auth_snapshot_read_only(&npub).unwrap();
        assert_eq!(read_only.login_method, LoginMethod::Npub);
        assert!(!read_only.can_sign);
        assert_eq!(read_only.pubkey_hex.as_deref(), Some(pubkey_hex.as_str()));

        let local = auth_snapshot_from_secret(&signer.nsec().unwrap()).unwrap();
        assert_eq!(local.login_method, LoginMethod::Nsec);
        assert!(local.can_sign);

        let remote = auth_snapshot_remote(LoginMethod::Nip46, &npub).unwrap();
        assert_eq!(remote.login_method, LoginMethod::Nip46);
        assert!(remote.can_sign);
        assert!(auth_snapshot_remote(LoginMethod::Nsec, &npub).is_err());
    }

    #[test]
    fn signs_and_nip44_roundtrips_private_garden_event() {
        let signer = NostrSigner::generate();
        let nsec = signer.nsec().unwrap();
        let restored = NostrSigner::from_secret(&nsec).unwrap();
        assert_eq!(signer.pubkey_hex(), restored.pubkey_hex());

        let entity = EntityRef {
            kind: GardenKind::ExpenseRecord,
            nostr_kind: garden_kinds::EXPENSE_RECORD,
            id: "fin_42".into(),
        };
        let payload = serde_json::json!({"amount": 150.0, "currency": "USD"});
        let event = signer.sign_garden_event(&entity, &payload, true).unwrap();
        assert!(event.verify().is_ok());
        assert_eq!(event.kind.as_u16(), 32090);

        let decrypted = restored.decrypt_from_self(&event.content).unwrap();
        let parsed: Value = serde_json::from_str(&decrypted).unwrap();
        assert_eq!(parsed["amount"], 150.0);
    }
}
