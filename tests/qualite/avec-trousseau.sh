#!/bin/sh
# Chantier Q — lance les parcours Q avec un trousseau réel (gnome-keyring, session D-Bus propre au passage), pour que
# le coffre du poste soit disponible sous Linux (sans trousseau, Electron refuse tout secret : jeton du point compris).
# Prérequis (poste de test seulement, jamais une dépendance du produit) : gnome-keyring, dbus (dbus-run-session).
# Usage : sh tests/qualite/avec-trousseau.sh [arguments de Playwright]
#   ex. : sh tests/qualite/avec-trousseau.sh equipe-deux-instances
set -e
if [ -z "$POS_QA_TROUSSEAU" ]; then
  export POS_QA_TROUSSEAU=1
  exec dbus-run-session -- sh "$0" "$@"
fi
# Mot de passe d'un trousseau jetable, propre à cette session D-Bus (aucun secret réel).
eval "$(printf 'trousseau-de-test-jetable\n' | gnome-keyring-daemon --unlock --components=secrets)"
export GNOME_KEYRING_CONTROL
# Chromium choisit libsecret d'après le bureau déclaré.
export XDG_CURRENT_DESKTOP=GNOME
exec node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts "$@"
