#!/usr/bin/env bash
# Recette Windows (D-227, point 3) : prépare, sur une tâche Ubuntu (moins chère qu'un ouvrier Windows), le composant
# OneNote WebAssembly attendu par les essais unitaires dans build/one/win32-x64. Le module est le même pour toutes les
# plates-formes (wasm32-unknown-unknown, aucun import) : il n'est pas lié à la machine qui le construit.
#
# Outils du dépôt utilisés tels quels (lecture seule) :
#   1. chaîne Rust 1.90.0 officielle de Linux x64 (rustc, cargo, rust-std), SANS rustup : node
#      scripts/windows/installer-chaine-rust.mjs, archives contrôlées par taille et SHA-256 avant toute extraction ou
#      exécution, contre scripts/windows/chaine-rust-linux-x64.json : SHA-256 relevés dans le manifeste du canal (lui-même
#      épinglé par channelSha256 de scripts/one/wasm-toolchain.json) ; tailles écrites dans ce seul fichier (le manifeste
#      du canal n'en donne pas) ; versions exactes de rustc et cargo contrôlées ensuite ;
#   2. node scripts/one/prepare-wasm.mjs --rustc <rustc> : composant rust-std de wasm32-unknown-unknown, épinglé par taille
#      et SHA-256 (scripts/one/wasm-toolchain.json), seul accès au réseau de la voie WebAssembly ;
#   3. node scripts/one/build.mjs --target wasm --cargo <cargo> --rustc <rustc> : construction hors ligne, sonde réelle ;
#   4. node scripts/windows/verifier-composant-one.mjs : empreintes attendues (construction reproductible, D-227).
#
# Le composant n'est PAS ajouté à l'installateur (étape W3d, non faite) : le lecteur reste inactif dans le produit sous
# Windows ; il sert seulement aux essais unitaires de la recette.
#
# Usage : bash scripts/windows/preparer-composant-one.sh <sha256 de manifest.json> <sha256 de project-os-one.wasm>
# Sortie : build/one/win32-x64 (doit être absent ou vide, comme l'exige build.mjs). Toute anomalie arrête le script
# avec un code non nul ; un composant dont l'empreinte diffère de l'attendue est refusé, jamais transmis.
set -euo pipefail

RUST_VERSION='1.90.0'
RUSTC_ATTENDU='rustc 1.90.0 (1159e78c4 2025-09-14)'
CARGO_ATTENDU='cargo 1.90.0 (840b83a10 2025-07-30)'

if [ "$#" -ne 2 ]; then echo '[composant-one] usage : preparer-composant-one.sh <sha256 manifest.json> <sha256 project-os-one.wasm>' >&2; exit 2; fi
for empreinte in "$1" "$2"; do
  if ! printf '%s' "$empreinte" | grep -Eq '^[0-9a-f]{64}$'; then echo '[composant-one] empreinte attendue invalide (64 caractères hexadécimaux minuscules)' >&2; exit 2; fi
done

racine=$(cd "$(dirname "$0")/../.." && pwd)
cd "$racine"
sortie='build/one/win32-x64'
if [ -e "$sortie" ] && [ -n "$(ls -A "$sortie")" ]; then echo "[composant-one] $sortie existe déjà et n'est pas vide : refusé" >&2; exit 1; fi

# Chaîne Rust dans un dossier temporaire créé ici et retiré à la fin, réussite ou échec (≈ 700 Mo une fois installée).
prefixe=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/project-os-rust-$RUST_VERSION-XXXXXX")
trap 'rm -rf "$prefixe"' EXIT
# Archives officielles (≈ 190 Mo), chacune contrôlée avant extraction ; trois essais par archive en cas d'incident réseau.
node scripts/windows/installer-chaine-rust.mjs --prefix "$prefixe"
rustc="$prefixe/bin/rustc"
cargo="$prefixe/bin/cargo"
version_rustc=$("$rustc" --version)
version_cargo=$("$cargo" --version)
echo "[composant-one] $version_rustc ($rustc)"
echo "[composant-one] $version_cargo ($cargo)"
[ "$version_rustc" = "$RUSTC_ATTENDU" ] || { echo "[composant-one] rustc inattendu (attendu : $RUSTC_ATTENDU)" >&2; exit 1; }
[ "$version_cargo" = "$CARGO_ATTENDU" ] || { echo "[composant-one] cargo inattendu (attendu : $CARGO_ATTENDU)" >&2; exit 1; }

# Composant rust-std wasm32 (31 Mo, épinglé) : trois essais en cas d'incident réseau ; refus immédiat d'une archive altérée.
for essai in 1 2 3; do
  if node scripts/one/prepare-wasm.mjs --rustc "$rustc"; then break; fi
  if [ "$essai" -eq 3 ]; then echo '[composant-one] prepare-wasm en échec' >&2; exit 1; fi
  sleep $((10 * essai))
done

node scripts/one/build.mjs --target wasm --cargo "$cargo" --rustc "$rustc"
node scripts/windows/verifier-composant-one.mjs "$sortie" "$1" "$2"
