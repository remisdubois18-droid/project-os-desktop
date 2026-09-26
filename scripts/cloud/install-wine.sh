#!/usr/bin/env bash
# Installe Wine (64 et 32 bits) dans une session Cloud Ubuntu 24.04 pour construire l'installateur
# Windows depuis Linux (`npm run dist:win`). Wine sert uniquement à générer le désinstalleur NSIS.
# Particularité de l'image Cloud : libgd3 provient d'un dépôt PHP tiers sans version i386 ; on revient
# à la version Ubuntu officielle pour permettre l'installation de wine32.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
dpkg --add-architecture i386
apt-get update || true   # des dépôts tiers peuvent être refusés par le proxy : sans conséquence
UBUNTU_GD=$(apt-cache madison libgd3 | awk -F'|' '/archive.ubuntu.com/ {gsub(/ /, "", $2); print $2; exit}')
if [ -n "${UBUNTU_GD:-}" ]; then
  apt-get install -y --no-install-recommends --allow-downgrades "libgd3=${UBUNTU_GD}" "libgd3:i386=${UBUNTU_GD}"
fi
apt-get install -y --no-install-recommends wine64 wine32:i386 wine
wine --version
