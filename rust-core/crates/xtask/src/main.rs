//! Workspace architecture guard (`make check-layers`).
//! Verifies that low-level crates (`garden-contract`, `garden-domain`, `garden-sim`)
//! never depend on higher-level crates (`garden-ffi`, `garden-storage`, `garden-nostr`).

use std::fs;
use std::path::Path;
use std::process;

fn check_forbidden(crate_name: &str, forbidden: &[&str]) -> Result<(), String> {
    let manifest = Path::new("crates").join(crate_name).join("Cargo.toml");
    let content = fs::read_to_string(&manifest)
        .map_err(|e| format!("failed to read {}: {e}", manifest.display()))?;
    for dep in forbidden {
        if content.contains(dep) {
            return Err(format!(
                "layer violation: `{crate_name}` must not depend on `{dep}`"
            ));
        }
    }
    Ok(())
}

fn main() {
    let checks: &[(&str, &[&str])] = &[
        (
            "garden-contract",
            &[
                "garden-domain",
                "garden-sim",
                "garden-storage",
                "garden-nostr",
                "garden-sync",
                "garden-ffi",
            ],
        ),
        (
            "garden-domain",
            &["garden-storage", "garden-nostr", "garden-sync", "garden-ffi"],
        ),
        (
            "garden-sim",
            &["garden-storage", "garden-nostr", "garden-sync", "garden-ffi"],
        ),
    ];

    let mut failed = false;
    for (crate_name, forbidden) in checks {
        if let Err(err) = check_forbidden(crate_name, forbidden) {
            eprintln!("ERROR: {err}");
            failed = true;
        }
    }

    if failed {
        process::exit(1);
    }
    println!("Layer boundaries OK (garden-contract -> domain/sim -> storage/nostr/sync -> ffi)");
}
