#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/rust-core"

echo "Building garden-ffi static libraries for iOS (device + simulator) and macOS..."
cargo build --release -p garden-ffi --target aarch64-apple-ios
cargo build --release -p garden-ffi --target aarch64-apple-ios-sim
cargo build --release -p garden-ffi --target aarch64-apple-darwin

OUT="$ROOT/apps/ios/Artifacts/GardenCoreFFI.xcframework"
rm -rf "$OUT"
mkdir -p "$(dirname "$OUT")"

xcodebuild -create-xcframework \
  -library target/aarch64-apple-ios/release/libgarden_ffi.a \
  -library target/aarch64-apple-ios-sim/release/libgarden_ffi.a \
  -library target/aarch64-apple-darwin/release/libgarden_ffi.a \
  -output "$OUT"

echo "Created $OUT"
