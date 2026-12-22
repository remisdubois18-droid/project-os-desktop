#!/usr/bin/env bash
# Installe des paquets Ubuntu sur un runner GitHub : scripts/ci/installer-paquets.sh <paquet>…
# Un téléchargement d'apt-get peut rester figé sans fin (LibreOffice : suite Vitest annulée au bout de 45 minutes, plusieurs
# fois les 21 et 22/12/2026). Il est donc fait à part, borné et repris là où il s'était arrêté ; l'installation elle-même, qui
# ne télécharge plus rien, n'est jamais interrompue.
set -euo pipefail

for essai in 1 2 3; do
  if sudo timeout 240 apt-get install -y -q --download-only -o Acquire::Retries=3 -o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30 "$@"; then
    sudo apt-get install -y -qq --no-download "$@"
    exit 0
  fi
  echo "Téléchargement des paquets interrompu ou en échec (essai $essai sur 3)."
done
echo "Paquets non téléchargés après trois essais : $*" >&2
exit 1
