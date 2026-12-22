#!/usr/bin/env bash
# Préparation d'un runner GitHub Ubuntu 24.04 pour les essais (workflow « Vérifications automatiques », D-325).
# Même préparation que celle des sessions Cloud (docs/formats/COMPOSANTS_FACULTATIFS.md) : Electron, Bubblewrap,
# lecteur OneNote natif et module WebAssembly construits hors ligne depuis les sources épinglées du dépôt.
set -euo pipefail

# Ubuntu 24.04 interdit par AppArmor les espaces de noms utilisateur non privilégiés : Bubblewrap (lecteur ONE)
# et le bac à sable de Chromium (Electron, compte non root) en ont besoin.
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
"$(dirname "$0")/installer-paquets.sh" --actualiser bubblewrap xvfb

node scripts/ensure-electron.mjs

toolchain="${RUST_TOOLCHAIN:-1.90.0}"
# Téléchargement borné et repris, comme celui des paquets.
for essai in 1 2 3; do
  if timeout 300 rustup toolchain install "$toolchain" --profile minimal; then break; fi
  if [ "$essai" = 3 ]; then echo "Chaîne Rust non téléchargée après trois essais."; exit 1; fi
done
rustc_bin="$(rustup which --toolchain "$toolchain" rustc)"
cargo_bin="$(rustup which --toolchain "$toolchain" cargo)"
# Dossier de construction gardé : le binaire d'essai du même lecteur, à plafonds réduits, en est tiré quand la tâche le demande
# (PREPARER_ONE_ESSAI=1, EFC-04). Jamais livré ; ses essais le trouvent par PROJECT_OS_ONE_TEST_BINARY.
one_travail="$(mktemp -d)"
node scripts/one/build.mjs --work "$one_travail" --cargo "$cargo_bin" --rustc "$rustc_bin"
if [ "${PREPARER_ONE_ESSAI:-}" = 1 ]; then
  node scripts/one/test-native.mjs --work "$one_travail" --stage build --cargo "$cargo_bin" --rustc "$rustc_bin"
  if [ -n "${GITHUB_ENV:-}" ]; then echo "PROJECT_OS_ONE_TEST_BINARY=$one_travail/target-test/release/project-os-one" >> "$GITHUB_ENV"; fi
fi
node scripts/one/prepare-wasm.mjs --rustc "$rustc_bin"
node scripts/one/build.mjs --target wasm --cargo "$cargo_bin" --rustc "$rustc_bin"

# Lecteur Access (D-341 : exigé dans le paquet Windows) : compilé avec le JDK 21 de l'image du runner. Un lecteur Access non
# préparé dépasse le plafond des essais ignorés (scripts/ci/plafond-essais-ignores.json) et échoue.
if [ -n "${JAVA_HOME_21_X64:-}" ]; then
  PROJECT_OS_BUILD_JAVA="$JAVA_HOME_21_X64/bin/java" node scripts/prepare-access.mjs \
    || echo "Lecteur Access non préparé (Maven Central indisponible ?) : ses essais s'ignorent, et le plafond des essais ignorés échouera."
  # Le lecteur exige Java 21 à l'exécution ; le Java par défaut du runner est plus ancien : les étapes suivantes (essais)
  # trouvent celui-ci par JAVA_HOME, comme un poste où Java 21 est installé.
  if [ -n "${GITHUB_ENV:-}" ]; then echo "JAVA_HOME=$JAVA_HOME_21_X64" >> "$GITHUB_ENV"; fi
  # Une application installée ignore JAVA_HOME et le PATH (SEC-N12) : elle prend le Java du système (/usr/bin/java). Les
  # essais « application installée » des lecteurs l'exigent en Java 21 ; sur l'image du runner, ce lien désigne une
  # version qui varie d'une image à l'autre (essai .mpp rouge au hasard, demande 152) : fixé sur Java 21, puis vérifié.
  sudo update-alternatives --install /usr/bin/java java "$JAVA_HOME_21_X64/bin/java" 3000
  sudo update-alternatives --set java "$JAVA_HOME_21_X64/bin/java"
  /usr/bin/java -version 2>&1 | head -1 | grep -E 'version "21[."]' || { echo "Java du système autre que Java 21 :"; /usr/bin/java -version; exit 1; }
fi

# Lecteur .mpp (EFC-04, audit du 21/12/2026) : livré dans l'installateur, exigé par les essais (PROJECT_OS_REQUIRE_MPP=1 dans
# verifications.yml). Compilé avec le JDK 21 du runner, plus les fichiers d'essai .mpp de MPXJ (révision épinglée, jamais
# livrés).
# Trois essais espacés : Maven Central refuse parfois en rafale (HTTP 429, demande 152 du 21/12/2026). Toujours en échec :
# la préparation continue, et ce sont les essais exigés (PROJECT_OS_REQUIRE_MPP=1) qui échouent, avec leur motif.
for essai in 1 2 3; do
  if PROJECT_OS_BUILD_JAVA="${JAVA_HOME_21_X64:+$JAVA_HOME_21_X64/bin/}java" node scripts/prepare-mpp.mjs --echantillons; then break; fi
  if [ "$essai" = 3 ]; then echo "Lecteur .mpp non préparé après trois essais : ses essais exigés échoueront."; break; fi
  sleep $((30 * essai))
done

# Java livré (EFC-04) : le vrai runtime réduit, fabriqué comme pour l'installateur (JDK épinglé, environ 200 Mo). Seule la suite
# complète a ses essais : préparé à sa demande (PREPARER_JAVA_LIVRE=1) et exigé par elle (PROJECT_OS_REQUIRE_JAVA=1).
if [ "${PREPARER_JAVA_LIVRE:-}" = 1 ]; then
  for essai in 1 2 3; do
    if timeout 300 node scripts/prepare-java.mjs --target linux-x64; then break; fi
    if [ "$essai" = 3 ]; then echo "Java livré non préparé après trois essais : ses essais exigés échoueront."; break; fi
    sleep $((10 * essai))
  done
fi
