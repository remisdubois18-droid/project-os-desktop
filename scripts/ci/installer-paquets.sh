#!/usr/bin/env bash
# Installe des paquets Ubuntu sur un runner GitHub : scripts/ci/installer-paquets.sh [--actualiser] <paquet>…
# `--actualiser` : relit d'abord la liste des paquets disponibles.
# Un téléchargement d'apt-get peut rester figé sans fin (LibreOffice, puis la liste des paquets : suite Vitest annulée au bout de
# 45 minutes, plusieurs fois les 21 et 22/12/2026). Il est donc fait à part, borné et repris là où il s'était arrêté ;
# l'installation elle-même, qui ne télécharge plus rien, n'est jamais interrompue. Le miroir d'Azure, essayé d'abord par les runners,
# peut aussi être très lent (117 Mo non reçus en 12 minutes le 22/12/2026) : après un échec, il est laissé de côté pour les suivants.
set -euo pipefail

miroirs="${FICHIER_MIROIRS:-/etc/apt/apt-mirrors.txt}"
laisser_azure() {
  # Seulement s'il reste un autre miroir dans la liste.
  if grep -q 'azure\.archive\.ubuntu\.com' "$miroirs" 2>/dev/null && grep -vE '^[[:space:]]*(#|$)' "$miroirs" | grep -qv 'azure\.archive\.ubuntu\.com'; then
    sudo sed -i '/azure\.archive\.ubuntu\.com/d' "$miroirs"
    echo 'Miroir Azure laissé de côté pour les essais suivants.'
  fi
}

bornes=(-o Acquire::Retries=3 -o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30)

if [ "${1:-}" = '--actualiser' ]; then
  shift
  for essai in 1 2 3; do
    if sudo timeout 120 apt-get update -qq "${bornes[@]}"; then break; fi
    # Liste non relue : celle de l'image du runner sert encore ; un paquet introuvable échoue plus bas.
    echo "Liste des paquets non relue (essai $essai sur 3)."
    laisser_azure
  done
fi

for essai in 1 2 3; do
  if sudo timeout 240 apt-get install -y -q --download-only "${bornes[@]}" "$@"; then
    sudo apt-get install -y -qq --no-download "$@"
    exit 0
  fi
  echo "Téléchargement des paquets interrompu ou en échec (essai $essai sur 3)."
  laisser_azure
done
echo "Paquets non téléchargés après trois essais : $*" >&2
exit 1
