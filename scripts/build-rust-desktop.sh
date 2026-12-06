#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/rust-core"
cargo build --release -p garden-ffi
echo "Built host desktop library in rust-core/target/release/"
