#!/usr/bin/env bash
# Essais de la passerelle ODB (bases LibreOffice) sur leur profil qualifié (EFC-04, audit du 21/12/2026).
#
# Le lecteur n'accepte que Debian 13 avec LibreOffice Base 25.2 et Bubblewrap 0.12.0 : l'ouvrier GitHub (Ubuntu 24.04) ne convient
# pas, et ces 24 essais y étaient ignorés. scripts/odb/preuve-debian13.sh fabrique cette racine depuis des archives Debian à
# versions et empreintes figées ; les essais y tournent sous un compte ordinaire. L'écran d'import y est joué aussi, dans
# l'application (tests/e2e/imports-odb.spec.ts) : aucune autre machine ne le peut.
#
#   scripts/ci/essais-odb.sh ARCHIVE.tar.zst
#     ARCHIVE présente (cache GitHub) : racine reprise puis revérifiée ; absente : racine fabriquée, puis ARCHIVE écrite.
set -euo pipefail

archive=$(realpath -m "$1")
travail=/opt/essais-odb
projet="$travail/racine/home/odbessai/projet"
node_dir=$(dirname "$(dirname "$(readlink -f "$(command -v node)")")")
preuve() { sudo env "PATH=$PATH" "NODE_DIR=$node_dir" "ESSAI_ENV=${ESSAI_ENV:-}" scripts/odb/preuve-debian13.sh "$travail" "$@"; }

# Bubblewrap du lecteur, lancé sans droits à l'intérieur de la racine : Ubuntu 24.04 l'interdit par défaut (AppArmor).
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
# Copie du dépôt faite en root (git refuse sinon un dossier d'un autre compte).
sudo git config --global --add safe.directory "$PWD"
sudo mkdir -p "$travail"
# L'ouvrier GitHub pose sur /opt des droits par défaut ouverts à tous : les dossiers que Python crée en s'installant dans la
# racine en héritaient (__pycache__ en 0777), et le lecteur refuse, à raison, un composant que n'importe quel compte peut modifier.
getfacl -p "$travail"
sudo setfacl -b "$travail"

if [ -s "$archive" ]; then
  echo "Racine Debian 13 reprise du cache."
  zstd -dc "$archive" | sudo tar --numeric-owner -xpf - -C "$travail"
else
  for essai in 1 2; do
    if preuve confiance && preuve racine; then break; fi
    if [ "$essai" = 2 ]; then echo "Racine Debian 13 non fabriquée après deux essais (snapshot.debian.org ?)."; exit 1; fi
    sudo rm -rf --one-file-system "$travail/racine"
    sleep 30
  done
  preuve verifier
  mkdir -p "$(dirname "$archive")"
  sudo tar --numeric-owner -cpf - -C "$travail" confiance debs racine | zstd -q -T0 -3 -o "$archive"
fi

# Binaire d'Electron téléchargé avant la copie du dépôt dans la racine (`npm ci --ignore-scripts` ne le prend pas).
node scripts/ensure-electron.mjs
preuve preparer
preuve droits
# Jamais ignorés ici : PROJECT_OS_ODB_TEST_RUNTIME les ouvre, le plafond du fichier est 0, et l'absence de rapport échoue.
code=0
ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/" preuve dans node_modules/.bin/vitest run tests/integration/imports-odb.test.ts \
  --reporter=default --reporter=json --outputFile.json=vitest-rapport.json || code=$?
ESSAI_ENV="GITHUB_STEP_SUMMARY=resume.md" preuve dans node scripts/ci/essais-ignores.mjs vitest-rapport.json || code=1

# L'écran, dans l'application : deux parcours, aucun ignoré (un parcours ignoré ne compte pas parmi les réussis).
ecran=$(mktemp)
preuve dans node scripts/build.mjs || code=1
ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/" preuve dans node scripts/run-e2e.mjs tests/e2e/imports-odb.spec.ts --trace off 2>&1 | tee "$ecran" || code=1
grep -Eq '^ *2 passed' "$ecran" || {
  echo "Écran d'import ODB : deux parcours réussis attendus. État de l'écran à l'échec :"
  sudo find "$projet/test-results/artifacts" -name error-context.md -exec sed '/^# Test source/,$d' {} + || true
  code=1
}
if [ -n "${GITHUB_STEP_SUMMARY:-}" ] && [ -s "$projet/resume.md" ]; then cat "$projet/resume.md" >> "$GITHUB_STEP_SUMMARY"; fi
exit "$code"
