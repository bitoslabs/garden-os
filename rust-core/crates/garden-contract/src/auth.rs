//! Canonical cross-platform auth snapshot (single source of truth for login state).
//!
//! The web app, native shells, and the Rust core must all agree on *how* the user
//! is signed in. Private key material never crosses this DTO: `nsec` values live
//! in OS Keychain/Keystore (native) or the device-local settings store (web).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// How the current identity was authenticated.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum LoginMethod {
    /// No identity loaded.
    #[default]
    None,
    /// Local `nsec` / hex secret loaded into memory (web local-first or OS keystore).
    Nsec,
    /// NIP-07 browser extension signer (`window.nostr`).
    Nip07,
    /// NIP-46 remote signer (bunker URL or `nostrconnect://` QR).
    Nip46,
    /// Public key only — read-only profile browsing, no signing.
    Npub,
}

impl LoginMethod {
    /// Whether this method can produce signatures.
    pub fn can_sign(self) -> bool {
        matches!(self, Self::Nsec | Self::Nip07 | Self::Nip46)
    }
}

/// Public, serializable snapshot of the active login session.
///
/// `pubkeyHex`/`npub` are `None` when signed out. Secrets are intentionally absent.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AuthSnapshot {
    pub login_method: LoginMethod,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pubkey_hex: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub npub: Option<String>,
    /// True when the identity is public-key-only and cannot author events.
    pub read_only: bool,
    /// True when the active method can sign events.
    pub can_sign: bool,
}

impl Default for AuthSnapshot {
    fn default() -> Self {
        Self::none()
    }
}

impl AuthSnapshot {
    /// Signed-out snapshot.
    pub fn none() -> Self {
        Self {
            login_method: LoginMethod::None,
            pubkey_hex: None,
            npub: None,
            read_only: true,
            can_sign: false,
        }
    }

    /// Snapshot for a public-key-only (read-only) session.
    pub fn read_only(pubkey_hex: impl Into<String>, npub: impl Into<String>) -> Self {
        Self {
            login_method: LoginMethod::Npub,
            pubkey_hex: Some(pubkey_hex.into()),
            npub: Some(npub.into()),
            read_only: true,
            can_sign: false,
        }
    }

    /// Snapshot for a signing session (`nsec`, NIP-07, or NIP-46).
    pub fn signing(
        login_method: LoginMethod,
        pubkey_hex: impl Into<String>,
        npub: impl Into<String>,
    ) -> Self {
        Self {
            login_method,
            pubkey_hex: Some(pubkey_hex.into()),
            npub: Some(npub.into()),
            read_only: false,
            can_sign: login_method.can_sign(),
        }
    }

    pub fn is_authenticated(&self) -> bool {
        self.pubkey_hex.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signed_out_snapshot_is_not_authenticated() {
        let snap = AuthSnapshot::none();
        assert!(!snap.is_authenticated());
        assert!(!snap.can_sign);
        assert_eq!(snap.login_method, LoginMethod::None);
    }

    #[test]
    fn read_only_snapshot_cannot_sign() {
        let snap = AuthSnapshot::read_only("ab".repeat(32), "npub1example");
        assert!(snap.is_authenticated());
        assert!(!snap.can_sign);
        assert!(snap.read_only);
        assert_eq!(snap.login_method, LoginMethod::Npub);
    }

    #[test]
    fn signing_snapshot_reports_capability() {
        let snap = AuthSnapshot::signing(LoginMethod::Nip46, "ab".repeat(32), "npub1example");
        assert!(snap.is_authenticated());
        assert!(snap.can_sign);
        assert!(!snap.read_only);
    }
}
