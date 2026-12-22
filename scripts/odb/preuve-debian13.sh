#!/usr/bin/env bash
# Preuve réelle et reproductible de l'import .odb sur Debian 13 amd64 figé (chantier ODB-FINALISATION, tranche T-D, D-284).
# Outil d'essai seulement : jamais livré, jamais appelé par le produit. Tout est écrit dans DOSSIER (hors du dépôt).
#
#   scripts/odb/preuve-debian13.sh DOSSIER confiance   # chaîne de signatures jusqu'au trousseau de trixie
#   scripts/odb/preuve-debian13.sh DOSSIER racine      # fabrique DOSSIER/racine par mmdebstrap (long : en arrière-plan)
#   scripts/odb/preuve-debian13.sh DOSSIER figer       # écrit sur la sortie les lignes « paquet » de la racine
#   scripts/odb/preuve-debian13.sh DOSSIER verifier    # racine == fichier de versions, bwrap 0.12.0, Debian 13 ; sinon arrêt
#   scripts/odb/preuve-debian13.sh DOSSIER preparer    # compte d'essai non root + copie du dépôt et de node_modules
#   scripts/odb/preuve-debian13.sh DOSSIER bornes      # mesure entrées et octets du runtime vu par l'empreinte (2 Gio, 30 000)
#   scripts/odb/preuve-debian13.sh DOSSIER droits      # nomme tout composant du runtime que l'empreinte refuserait (propriétaire, modes)
#   scripts/odb/preuve-debian13.sh DOSSIER essais      # joue les essais dans la racine, journaux dans DOSSIER/journaux
#   scripts/odb/preuve-debian13.sh DOSSIER dans CMD…   # lance CMD dans la racine sous le compte d'essai
#
# Règles (relecture du moment A de T-D) : seules adresses https://snapshot.debian.org/archive/{debian,debian-security}/<date>/
# (redirections acceptées sur le même hôte seulement) ; signatures toujours vérifiées (ni --no-check-gpg, ni trusted=yes, ni
# --allow-insecure-repositories) ; entrée dans la racine par le bwrap de l'hôte (root, sans --unshare-user) puis setpriv vers un
# vrai compte non root ; jamais de chroot pour les essais. mmdebstrap (mode root) emploie chroot pour les scripts des paquets.
set -euo pipefail
umask 022

ICI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
DEPOT=$(cd "$ICI/../.." && pwd)
VERSIONS="$ICI/debian13-versions.txt"
[ $# -ge 2 ] || { sed -n '2,14p' "$0"; exit 2; }
W=$(realpath -m "$1"); ETAPE=$2; shift 2
case "$W/" in "$DEPOT/"*) echo "DOSSIER doit être hors du dépôt" >&2; exit 2;; esac
RACINE="$W/racine"; DEBS="$W/debs"; CONF="$W/confiance"; JOURNAUX="$W/journaux"
UTIL=odbessai; UID_ESSAI=1000; HOME_ESSAI=/home/$UTIL; PROJET=$HOME_ESSAI/projet
NODE_DIR=${NODE_DIR:-$(dirname "$(dirname "$(readlink -f "$(command -v node)")")")}
mkdir -p "$W" "$JOURNAUX"

arret() { echo "ARRÊT : $*" >&2; exit 1; }
D_DEB=$(awk '$1=="instantane" && $2=="debian" {print $3}' "$VERSIONS")
D_SEC=$(awk '$1=="instantane" && $2=="debian-security" {print $3}' "$VERSIONS")
[[ $D_DEB =~ ^[0-9]{8}T[0-9]{6}Z$ && $D_SEC =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || arret "dates d'instantané absentes de $VERSIONS"
URL_DEB="https://snapshot.debian.org/archive/debian/$D_DEB"
URL_SEC="https://snapshot.debian.org/archive/debian-security/$D_SEC"

# Un téléchargement à la fois, borné ; HTTPS seulement ; redirections sur snapshot.debian.org seulement ; 403 : pas de relance.
telecharger() {
  local sortie=$1 url=$2 effectif
  effectif=$(curl -sS --fail -L --proto =https --proto-redir =https --max-redirs 3 --max-time 900 \
    --retry 3 --retry-delay 10 -o "$sortie.part" -w '%{url_effective}' "$url") || arret "téléchargement refusé ou interrompu : $url"
  [[ $effectif == https://snapshot.debian.org/* ]] || { rm -f "$sortie.part"; arret "redirection hors de snapshot.debian.org : $effectif"; }
  mv "$sortie.part" "$sortie"
}
sha() { sha256sum "$1" | cut -d' ' -f1; }
# Signature admise : au moins une signature valide d'une clé du trousseau, aucune mauvaise ni expirée ni révoquée. Les
# signatures de clés absentes du trousseau (NO_PUBKEY) sont tolérées, comme apt le fait ; le journal les consigne.
signe() {
  local etat; etat=$(gpgv --status-fd 1 --keyring "$1" "$2" 2>"$3" || true); echo "$etat" >> "$3"
  grep -q '^\[GNUPG:\] VALIDSIG ' <<<"$etat" && ! grep -Eq '^\[GNUPG:\] (BADSIG|EXPSIG|EXPKEYSIG|REVKEYSIG) ' <<<"$etat"
}
# SHA256 d'un chemin d'index dans un InRelease vérifié.
hash_index() { awk -v p="$2" '/^SHA256:/{f=1;next} /^[^ ]/{f=0} f && $3==p {print $1; exit}' "$1"; }
# Champ d'un paquet dans un index Packages.
champ_paquet() { awk -v p="$2" -v c="$3" 'BEGIN{RS="";FS="\n"} {n="";v="";for(i=1;i<=NF;i++){if($i~/^Package: /)n=substr($i,10); if(index($i,c": ")==1)v=substr($i,length(c)+3)} if(n==p){print v; exit}}' "$1"; }

trousseau() { ls "$CONF"/trixie/x/usr/share/keyrings/debian-archive-keyring.{gpg,pgp} 2>/dev/null | head -1; }

confiance() {
  rm -rf "$CONF"; mkdir -p "$CONF/ubuntu" "$CONF/trixie"
  # 1. Trousseau Debian empaqueté par Ubuntu (clés jusqu'à bookworm), téléchargé et vérifié par l'apt de l'hôte, jamais installé.
  local nom attendu
  nom=$(awk '$1=="cle-ubuntu" {print $2}' "$VERSIONS"); attendu=$(awk '$1=="cle-ubuntu" {print $3}' "$VERSIONS")
  (cd "$CONF/ubuntu" && apt-get download -q "${nom%%_*}=$(echo "$nom" | cut -d_ -f2)" 2>/dev/null)
  [ "$(sha "$CONF/ubuntu/$nom")" = "$attendu" ] || arret "empreinte du trousseau Ubuntu différente de $VERSIONS"
  dpkg-deb -x "$CONF/ubuntu/$nom" "$CONF/ubuntu/x"
  local bookworm="$CONF/ubuntu/x/usr/share/keyrings/debian-archive-keyring.gpg"
  # 2. InRelease de trixie signé par une clé bookworm encore valide ; 3. Packages vérifié par son SHA256 signé.
  telecharger "$CONF/InRelease" "$URL_DEB/dists/trixie/InRelease"
  signe "$bookworm" "$CONF/InRelease" "$CONF/gpgv-bookworm.txt" || { cat "$CONF/gpgv-bookworm.txt"; arret "InRelease de trixie non vérifié"; }
  telecharger "$CONF/Packages.xz" "$URL_DEB/dists/trixie/main/binary-amd64/Packages.xz"
  [ "$(sha "$CONF/Packages.xz")" = "$(hash_index "$CONF/InRelease" main/binary-amd64/Packages.xz)" ] || arret "Packages.xz ne correspond pas à l'InRelease signé"
  xz -dc "$CONF/Packages.xz" > "$CONF/Packages"
  # 4. debian-archive-keyring de trixie, du même instantané, contrôlé par l'empreinte du Packages vérifié ET par le fichier figé.
  nom=$(awk '$1=="cle-trixie" {print $2}' "$VERSIONS"); attendu=$(awk '$1=="cle-trixie" {print $3}' "$VERSIONS")
  local chemin; chemin=$(champ_paquet "$CONF/Packages" debian-archive-keyring Filename)
  [ "$(basename "$chemin")" = "$nom" ] && [ "$(champ_paquet "$CONF/Packages" debian-archive-keyring SHA256)" = "$attendu" ] || arret "trousseau de trixie : index et $VERSIONS divergent"
  telecharger "$CONF/trixie/$nom" "$URL_DEB/$chemin"
  [ "$(sha "$CONF/trixie/$nom")" = "$attendu" ] || arret "empreinte du trousseau de trixie différente"
  dpkg-deb -x "$CONF/trixie/$nom" "$CONF/trixie/x"
  signe "$(trousseau)" "$CONF/InRelease" "$CONF/gpgv-trixie.txt" || { cat "$CONF/gpgv-trixie.txt"; arret "InRelease non vérifié par le trousseau de trixie"; }
  # Archive de sécurité : vérifiée et consignée (versions candidates), jamais ajoutée aux sources de la racine.
  telecharger "$CONF/InRelease-security" "$URL_SEC/dists/trixie-security/InRelease"
  signe "$bookworm" "$CONF/InRelease-security" "$CONF/gpgv-security.txt" || arret "InRelease de trixie-security non vérifié"
  telecharger "$CONF/Packages-security.xz" "$URL_SEC/dists/trixie-security/main/binary-amd64/Packages.xz"
  [ "$(sha "$CONF/Packages-security.xz")" = "$(hash_index "$CONF/InRelease-security" main/binary-amd64/Packages.xz)" ] || arret "Packages de sécurité non conforme"
  xz -dc "$CONF/Packages-security.xz" > "$CONF/Packages-security"
  grep -H 'VALIDSIG' "$CONF"/gpgv-*.txt | cut -d' ' -f1,3
  echo "confiance : trousseau de trixie prêt ($nom)"
}

racine() {
  local k; k=$(trousseau); [ -n "$k" ] || arret "lancer d'abord l'étape confiance"
  [ ! -e "$RACINE" ] || arret "$RACINE existe déjà"
  local demandes; demandes=$(awk '$1=="demande" {printf "%s%s", s, $2; s=","}' "$VERSIONS")
  rm -rf "$DEBS"; mkdir -p "$DEBS"
  mmdebstrap --verbose --mode=root --variant=apt --skip=essential/unlink --architectures=amd64 --keyring="$k" \
    --aptopt='Acquire::Check-Valid-Until "false"' --aptopt='APT::Install-Recommends "false"' \
    --aptopt='Acquire::Queue-Mode "access"' --aptopt='Acquire::Retries "3"' --aptopt='Acquire::https::Timeout "120"' \
    --include="$demandes" \
    --customize-hook="sync-out /var/cache/apt/archives $DEBS" \
    trixie "$RACINE" "deb $URL_DEB/ trixie main" 2>&1 | tee "$JOURNAUX/mmdebstrap.txt"
  [ "${PIPESTATUS[0]}" = 0 ] || arret "mmdebstrap a échoué"
  grep -Eo 'https?://[^/ ]+' "$JOURNAUX/mmdebstrap.txt" | sort | uniq -c
  if grep -Eo 'https?://[^/ ]+' "$JOURNAUX/mmdebstrap.txt" | grep -v '^https://snapshot\.debian\.org$' | sort -u | grep .; then arret "adresse inattendue dans le journal"; fi
  grep -q 'https://snapshot\.debian\.org' "$JOURNAUX/mmdebstrap.txt" || arret "aucune adresse consignée par le journal"
}

figer() {
  [ -d "$RACINE" ] || arret "racine absente"
  dpkg-query --admindir="$RACINE/var/lib/dpkg" -W -f='${db:Status-Abbrev}${binary:Package} ${Version} ${Architecture}\n' \
    | awk '$1=="ii" {print $2, $3, $4}' | sort | while read -r p v a; do
      local f=""; for x in "$DEBS"/"${p%%:*}"_*"_$a.deb"; do [ -f "$x" ] && [ "$(dpkg-deb -f "$x" Version)" = "$v" ] && { f=$x; break; }; done
      [ -n "$f" ] || arret "archive absente pour $p=$v"
      echo "paquet ${p%%:*}=$v $(sha "$f")"
    done
}

dans_racine() {  # $1 = root|essai ; puis la commande
  local qui=$1; shift
  # Point de montage de Node créé ici, lisible de tous : bwrap créerait ses dossiers parents fermés au compte d'essai (0700).
  mkdir -p "$RACINE$NODE_DIR"
  # /proc de l'hôte lié, pas « --proc /proc » : les montages en lecture seule que bwrap pose sur un proc neuf (/proc/sys…)
  # le rendent « non entièrement visible » et le bwrap intérieur du lecteur ne peut plus monter le sien (EPERM, constaté).
  local args=(--bind "$RACINE" / --bind /proc /proc --dev /dev --perms 1777 --tmpfs /dev/shm --ro-bind "$NODE_DIR" "$NODE_DIR"
    --unshare-ipc --die-with-parent --clearenv --setenv LANG C.UTF-8 --setenv PATH "$NODE_DIR/bin:/usr/bin:/bin")
  if [ "$qui" = root ]; then /usr/bin/bwrap "${args[@]}" --setenv HOME /root -- "$@"; return; fi
  /usr/bin/bwrap "${args[@]}" --chdir "$PROJET" -- /usr/bin/setpriv --reuid=$UID_ESSAI --regid=$UID_ESSAI --clear-groups \
    --inh-caps=-all -- /usr/bin/env HOME=$HOME_ESSAI TMPDIR=/tmp USER=$UTIL LANG=C.UTF-8 PATH="$NODE_DIR/bin:/usr/bin:/bin" \
    CI=1 ${ESSAI_ENV:-} "$@"
}

verifier() {
  [ -d "$RACINE" ] || arret "racine absente"
  local attendu reel
  attendu=$(awk '$1=="paquet" {print $2, $3}' "$VERSIONS" | sort)
  reel=$(figer | awk '{print $2, $3}' | sort)
  [ -n "$attendu" ] || arret "aucune ligne « paquet » dans $VERSIONS (étape figer)"
  if [ "$attendu" != "$reel" ]; then diff <(echo "$attendu") <(echo "$reel") | head -40 >&2; arret "la racine diffère de $VERSIONS"; fi
  # Chaque SHA-256 figé est aussi celui de l'index Packages signé de l'instantané.
  [ -s "$CONF/Packages" ] || arret "lancer d'abord l'étape confiance"
  local ecarts; ecarts=$(awk 'BEGIN{RS="";FS="\n"} NR==FNR {n="";v="";h="";for(i=1;i<=NF;i++){if($i~/^Package: /)n=substr($i,10); if($i~/^Version: /)v=substr($i,10); if($i~/^SHA256: /)h=substr($i,9)} idx[n"="v]=h; next}
    {split($0,l,"\n"); for(j in l){split(l[j],c," "); if(c[1]=="paquet" && idx[c[2]]!=c[3]) print c[2]}}' "$CONF/Packages" "$VERSIONS")
  [ -z "$ecarts" ] || arret "empreintes différentes de l'index signé : $ecarts"
  grep -q '^ID=debian$' "$RACINE/etc/os-release" && grep -Eq '^VERSION_ID="?13"?$' "$RACINE/etc/os-release" || arret "la racine n'est pas un Debian 13"
  local v; v=$(dans_racine root /usr/bin/bwrap --version)
  [ "$v" = "bubblewrap 0.12.0" ] || arret "bwrap de la racine : « $v », 0.12.0 exigée"
  echo "racine conforme : $(echo "$reel" | wc -l) paquets, $(cat "$RACINE/etc/debian_version"), $v"
}

preparer() {
  verifier
  grep -q "^$UTIL:" "$RACINE/etc/passwd" || {
    echo "$UTIL:x:$UID_ESSAI:$UID_ESSAI:Essai ODB:$HOME_ESSAI:/bin/sh" >> "$RACINE/etc/passwd"
    echo "$UTIL:x:$UID_ESSAI:" >> "$RACINE/etc/group"
    echo "$UTIL:!:20000:0:99999:7:::" >> "$RACINE/etc/shadow"; }
  chmod 1777 "$RACINE/tmp"
  rm -rf "$RACINE$PROJET"; mkdir -p "$RACINE$PROJET"
  git -C "$DEPOT" archive HEAD | tar -x -C "$RACINE$PROJET"
  cp -a "$DEPOT/node_modules" "$RACINE$PROJET/node_modules"
  chown -R $UID_ESSAI:$UID_ESSAI "$RACINE$HOME_ESSAI"
  git -C "$DEPOT" rev-parse HEAD > "$JOURNAUX/commit.txt"
  echo "projet copié (commit $(cat "$JOURNAUX/commit.txt")), compte $UTIL ($UID_ESSAI)"
}

cibles_runtime() {  # Chemins réels du runtime vus par fingerprintOdbRuntime.
  grep -o "target: '[^']*'" "$DEPOT/src/backend/util/odb-isolation.ts" | cut -d"'" -f2 \
    | sed 's#^/system-libs/#/usr/lib/x86_64-linux-gnu/#; s#^/usr/bin/python3$#/usr/bin/python3.13#; s#^/lib64/#/usr/lib/x86_64-linux-gnu/#' \
    | grep -Ev '^/etc/(passwd|group|nsswitch.conf|hosts|resolv.conf)$'
}

bornes() {  # Même parcours que fingerprintOdbRuntime : chemins réels, sans suivre les liens internes.
  local cibles; cibles=$(cibles_runtime)
  dans_racine root /bin/sh -c 'n=0; t=0; for c in "$@"; do r=$(readlink -f "$c") || exit 3; [ -e "$r" ] || { echo "absent: $c" >&2; exit 4; }
      n=$((n + $(find "$r" | wc -l))); t=$((t + $(find "$r" -type f -printf "%s\n" | awk "{s+=\$1} END {print s+0}")))
    done; n=$((n + 1)); echo "entrées=$n octets=$t (bornes : 30000 entrées, 2147483648 octets) cibles=$#"' sh $cibles /usr/bin/bwrap
}

droits() {  # Même refus que fingerprintOdbRuntime, mais en nommant les fichiers : le message du produit ne les dit pas.
  local cibles refus; cibles=$(cibles_runtime | grep -v '^/etc/firebird/')
  refus=$(dans_racine root /bin/sh -c 'for c in "$@"; do r=$(readlink -f "$c") || exit 3
      find "$r" \( \( ! -uid 0 ! -uid '$UID_ESSAI' \) -o \( ! -type l -perm /022 \) \) -printf "%M %U:%G %p\n"; done' sh $cibles /usr/bin/bwrap) || arret "droits du runtime illisibles"
  [ -z "$refus" ] || { head -40 <<<"$refus" >&2; arret "$(wc -l <<<"$refus") composant(s) du runtime modifiable(s) par un autre compte"; }
  echo "droits : aucun composant du runtime modifiable par un autre compte"
}

essai() {  # nom, puis commande ; journal et code de sortie consignés, sans arrêter la suite.
  local nom=$1; shift; local debut=$SECONDS code=0
  echo "== $nom : $*" | tee "$JOURNAUX/$nom.txt"
  dans_racine essai "$@" >>"$JOURNAUX/$nom.txt" 2>&1 || code=$?
  echo "== $nom : code $code, $((SECONDS - debut)) s" | tee -a "$JOURNAUX/$nom.txt"
}

essais() {
  verifier
  local V=node_modules/.bin/vitest
  essai 00-identite /bin/sh -c 'id; uname -r; cat /etc/debian_version; /usr/bin/bwrap --version; node --version; python3.13 --version; /usr/lib/jvm/java-21-openjdk-amd64/bin/java -version 2>&1 | head -1; dpkg-query -W libreoffice-core bubblewrap firebird4.0-server-core libhsqldb1.8.0-java python3-uno'
  essai 01-imbrication /usr/bin/bwrap --unshare-user --unshare-net --unshare-pid --unshare-ipc --unshare-uts --disable-userns --cap-drop ALL --ro-bind / / --proc /proc --dev /dev -- /bin/true
  # Rouge d'abord : preuve exigée sans runtime désigné → la case ODB doit être « manquante ».
  ESSAI_ENV="PROJECT_OS_REQUIRE_ODB=1" essai 10-matrice-rouge $V run tests/unit/formats-matrix.test.ts
  essai 20-fixtures $V run tests/unit/odb-fixtures.test.ts
  ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/" essai 30-integration-1 $V run tests/integration/imports-odb.test.ts
  ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/" essai 31-integration-2 $V run tests/integration/imports-odb.test.ts
  ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/ PROJECT_OS_REQUIRE_ODB=1" essai 40-matrice $V run tests/unit/formats-matrix.test.ts
  essai 50-electron-build node scripts/build.mjs
  ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/" essai 51-e2e-1 xvfb-run -a node scripts/run-e2e.mjs tests/e2e/imports-odb.spec.ts
  ESSAI_ENV="PROJECT_OS_ODB_TEST_RUNTIME=/" essai 52-e2e-2 xvfb-run -a node scripts/run-e2e.mjs tests/e2e/imports-odb.spec.ts
  grep -h '^== .* : code' "$JOURNAUX"/[0-9]*.txt
}

case "$ETAPE" in
  confiance) confiance ;; racine) racine ;; figer) figer ;; verifier) verifier ;; preparer) preparer ;;
  bornes) verifier >/dev/null; bornes ;; droits) verifier >/dev/null; droits ;; essais) essais ;; dans) verifier >/dev/null; dans_racine essai "$@" ;;
  *) arret "étape inconnue : $ETAPE" ;;
esac
