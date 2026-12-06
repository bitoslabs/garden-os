.PHONY: help dev check-web build-web deploy-web check-rust test-rust clippy-rust check-layers gen-ts-types check-desktop check-macos build-desktop build-apple build-android test-all

CARGO_BIN := $(shell command -v cargo 2>/dev/null || echo /opt/homebrew/opt/rustup/bin/cargo)
TS_EXPORT_DIR := $(CURDIR)/apps/web/src/lib/core/generated

help:
	@echo "GardenOS Multi-Platform Monorepo — Developer Commands"
	@echo "  make dev            Run SvelteKit web app locally (apps/web)"
	@echo "  make check-web      Run svelte-check in apps/web"
	@echo "  make build-web      Production build of apps/web"
	@echo "  make deploy-web     Build and deploy apps/web to garden.bitos.space"
	@echo "  make check-rust     Compile-check all crates in rust-core/"
	@echo "  make test-rust      Run all unit & contract tests in rust-core/"
	@echo "  make clippy-rust    Run strict Rust clippy lints (-D warnings)"
	@echo "  make check-layers   Verify rust-core crate layer boundaries (xtask)"
	@echo "  make gen-ts-types   Regenerate TypeScript contract types in apps/web/src/lib/core/generated"
	@echo "  make check-desktop  Compile-check Windows & Linux desktop shells"
	@echo "  make check-macos    Compile-check macOS Swift package (apps/macos)"
	@echo "  make test-all       Run web check, Rust tests, clippy, and layer boundary check"

dev:
	pnpm --dir apps/web dev

check-web:
	pnpm --dir apps/web check

build-web:
	pnpm --dir apps/web build

deploy-web:
	./deploy/deploy.sh

check-rust:
	cd rust-core && $(CARGO_BIN) check --workspace

test-rust:
	cd rust-core && $(CARGO_BIN) test --workspace

clippy-rust:
	cd rust-core && $(CARGO_BIN) clippy --workspace --all-targets -- -D warnings

check-layers:
	cd rust-core && $(CARGO_BIN) run --quiet -p xtask -- layers

gen-ts-types:
	cd rust-core && TS_RS_EXPORT_DIR="$(TS_EXPORT_DIR)" $(CARGO_BIN) test --workspace

check-desktop:
	CARGO_TARGET_DIR=$(CURDIR)/.desktop-target $(CARGO_BIN) check --manifest-path apps/windows/Cargo.toml
	CARGO_TARGET_DIR=$(CURDIR)/.desktop-target $(CARGO_BIN) check --manifest-path apps/linux/Cargo.toml

check-macos:
	cd apps/macos && swift build

build-desktop:
	./scripts/build-rust-desktop.sh

build-apple:
	./scripts/build-rust-apple.sh

build-android:
	./scripts/build-rust-android.sh

test-all: check-web test-rust clippy-rust check-layers
