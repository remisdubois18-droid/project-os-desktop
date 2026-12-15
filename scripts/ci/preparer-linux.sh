#!/usr/bin/env bash
# Préparation d'un runner GitHub Ubuntu 24.04 pour les essais (workflow « Vérifications automatiques », D-325).
# Même préparation que celle des sessions Cloud (docs/formats/COMPOSANTS_FACULTATIFS.md) : Electron, Bubblewrap,
# lecteur OneNote natif et module WebAssembly construits hors ligne depuis les sources épinglées du dépôt.
set -euo pipefail

# Ubuntu 24.04 interdit par AppArmor les espaces de noms utilisateur non privilégiés : Bubblewrap (lecteur ONE)
# et le bac à sable de Chromium (Electron, compte non root) en ont besoin.
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
sudo apt-get update -qq
sudo apt-get install -y -qq bubblewrap xvfb

node scripts/ensure-electron.mjs

toolchain="${RUST_TOOLCHAIN:-1.90.0}"
rustup toolchain install "$toolchain" --profile minimal
rustc_bin="$(rustup which --toolchain "$toolchain" rustc)"
cargo_bin="$(rustup which --toolchain "$toolchain" cargo)"
node scripts/one/build.mjs --cargo "$cargo_bin" --rustc "$rustc_bin"
node scripts/one/prepare-wasm.mjs --rustc "$rustc_bin"
node scripts/one/build.mjs --target wasm --cargo "$cargo_bin" --rustc "$rustc_bin"
