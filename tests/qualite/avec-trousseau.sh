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
# Trousseau jetable : dossier neuf à chaque passage (un trousseau existant au mot de passe différent demanderait une
# saisie), mot de passe fixe propre à cette session D-Bus (aucun secret réel).
XDG_DATA_HOME=$(mktemp -d)
export XDG_DATA_HOME
# Dossier du trousseau retiré à la sortie, réussite ou échec (MC10-Q-3).
trap 'rm -rf "$XDG_DATA_HOME"' EXIT
eval "$(printf 'trousseau-de-test-jetable\n' | gnome-keyring-daemon --unlock --components=secrets)"
export GNOME_KEYRING_CONTROL
# Collection par défaut créée avant le lancement (sinon le trousseau demande une confirmation graphique).
printf 'init' | secret-tool store --label=project-os-essai-q application pos-qualite
# Chromium choisit libsecret d'après le bureau déclaré.
export XDG_CURRENT_DESKTOP=GNOME
node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts "$@"
