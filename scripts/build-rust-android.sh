#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/rust-core"

# Requires `cargo-ndk`: cargo install cargo-ndk
OUT_DIR="$ROOT/apps/android/core/ffi/src/main/jniLibs"
mkdir -p "$OUT_DIR"

cargo ndk \
  -t arm64-v8a \
  -t armeabi-v7a \
  -t x86_64 \
  -o "$OUT_DIR" \
  build --release -p garden-ffi

echo "Built Android jniLibs in $OUT_DIR"
