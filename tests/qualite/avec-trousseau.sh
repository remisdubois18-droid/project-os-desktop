#!/bin/sh
# Chantier Q — lance les parcours Q avec un trousseau réel (gnome-keyring, session D-Bus propre au passage), pour que
# le coffre du poste soit disponible sous Linux (sans trousseau, Electron refuse tout secret : jeton du point compris).
# Prérequis (poste de test seulement, jamais une dépendance du produit) : gnome-keyring, libsecret-tools, dbus.
# Usage : sh tests/qualite/avec-trousseau.sh [arguments de Playwright]
#   ex. : sh tests/qualite/avec-trousseau.sh equipe-deux-instances
# Rien n'est écrit hors d'un dossier temporaire : HOME et XDG_* y sont redirigés pour tout le passage (trousseau,
# Electron, Chromium, cache de npx, TMPDIR), puis le dossier est retiré, réussite ou échec, et aussi si le passage est interrompu (Ctrl+C, arrêt du
# lanceur : tout le groupe du passage est arrêté et attendu avant, MC26-Q-1) ; le code de sortie de Playwright est conservé.
# Limite (MC27-Q-2) : un arrêt forcé du lanceur (`kill -9`, non interceptable) laisse le passage, dans sa propre session,
# continuer sans lui, dossier compris : arrêter alors le groupe du passage par son numéro, puis retirer le dossier (le
# numéro et le dossier sont écrits au départ sur la sortie d'erreur, MC28-Q-2).
set -e
if [ -z "$POS_QA_TROUSSEAU" ]; then
  export POS_QA_TROUSSEAU=1
  # Chemin court (MC24-Q-1) : le démon du trousseau coupe le chemin de son socket de contrôle à 107 caractères.
  POS_QA_HOME=$(mktemp -d /tmp/pos-q-XXXXXX)
  export POS_QA_HOME HOME="$POS_QA_HOME" XDG_CONFIG_HOME="$POS_QA_HOME/.config" XDG_CACHE_HOME="$POS_QA_HOME/.cache" \
    XDG_DATA_HOME="$POS_QA_HOME/.local/share" XDG_STATE_HOME="$POS_QA_HOME/.local/state" XDG_RUNTIME_DIR="$POS_QA_HOME/run" \
    npm_config_cache="$POS_QA_HOME/.npm" TMPDIR="$POS_QA_HOME/tmp"
  mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$XDG_RUNTIME_DIR" "$TMPDIR"
  chmod 700 "$XDG_RUNTIME_DIR"
  set +e
  # Partie interne dans son propre groupe et sa propre session (MC26-Q-1) : `setsid` remplace le processus lancé avec
  # `&` (qui n'est pas chef de groupe), donc son numéro est aussi celui du groupe ; Ctrl+C n'atteint que ce lanceur, qui
  # arrête lui-même le groupe.
  setsid dbus-run-session -- sh "$0" "$@" &
  enfant=$!
  echo "Passage : groupe $enfant, dossier $POS_QA_HOME (après un arrêt forcé du lanceur : kill -TERM -$enfant, puis rm -rf $POS_QA_HOME)" >&2
  # Passage interrompu (Ctrl+C, arrêt du lanceur) : on arrête tout le groupe du passage, par son numéro (jamais par un
  # nom de processus), on attend qu'aucun de ses processus ne vive encore (KILL après 15 s), puis le dossier est retiré.
  # Numéro de groupe négatif sans « -- » : le `kill` de dash refuse « -- » (essai MC26).
  arreter() {
    kill -TERM "-$enfant" 2>/dev/null
    attente=0
    while kill -0 "-$enfant" 2>/dev/null; do
      attente=$((attente + 1))
      if [ "$attente" -eq 75 ]; then kill -KILL "-$enfant" 2>/dev/null; fi
      sleep 0.2
    done
    wait "$enfant" 2>/dev/null
    rm -rf "$POS_QA_HOME"
    exit 130
  }
  trap arreter INT TERM HUP
  wait "$enfant"
  code=$?
  rm -rf "$POS_QA_HOME"
  exit $code
fi
# Partie interne : seulement après la partie externe (dossier temporaire du lanceur), jamais appelée seule (MC24-Q-2).
: "${POS_QA_HOME:?lancer sans POS_QA_TROUSSEAU : la partie interne suppose le dossier temporaire du lanceur}"
if [ ${#XDG_RUNTIME_DIR} -gt 90 ]; then echo "Chemin du dossier temporaire trop long pour le socket du trousseau : $XDG_RUNTIME_DIR" >&2; exit 1; fi
# Mot de passe fixe d'un trousseau jetable, propre à cette session D-Bus et au dossier temporaire (aucun secret réel).
eval "$(printf 'trousseau-de-test-jetable\n' | gnome-keyring-daemon --unlock --components=secrets)"
export GNOME_KEYRING_CONTROL
# Collection par défaut créée avant le lancement (sinon le trousseau demande une confirmation graphique). Le démon peut
# ne pas encore répondre sur D-Bus : jusqu'à 10 essais à 1 s d'intervalle (MC21-Q-3).
# La sortie d'erreur du dernier essai est gardée et affichée en cas d'abandon (MC23-Q-1).
essai=0
erreur="$POS_QA_HOME/secret-tool.err"
until printf 'init' | secret-tool store --label=project-os-essai-q application pos-qualite 2>"$erreur"; do
  essai=$((essai + 1))
  if [ "$essai" -ge 10 ]; then
    echo "Trousseau injoignable après 10 essais. Dernière erreur de secret-tool :" >&2
    cat "$erreur" >&2
    exit 1
  fi
  sleep 1
done
# Chromium choisit libsecret d'après le bureau déclaré.
export XDG_CURRENT_DESKTOP=GNOME
node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts "$@"
