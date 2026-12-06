//! GardenOS Nostr NIP-33 (`32000–32099`) event codec and template builder.

use garden_contract::{EntityRef, GardenKind};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const GARDEN_APP_TAG: &str = "garden-os";
pub const SCHEMA_VERSION: &str = "1";

/// Unsigned NIP-33 event template ready for signing (local key, NIP-07, or NIP-46).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NostrEventTemplate {
    pub kind: u16,
    pub created_at: u64,
    pub tags: Vec<Vec<String>>,
    pub content: String,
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
}
