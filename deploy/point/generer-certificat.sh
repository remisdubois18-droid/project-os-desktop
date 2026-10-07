#!/bin/sh
# Certificat autosigné du point de synchronisation (chantier O, UC-42, lot C6) : aucun achat (R-24).
# Usage : ./generer-certificat.sh <nom DNS ou adresse IP du point> [dossier de sortie]
# Produit point.crt et point.key (clé non chiffrée, droits 600) et affiche l'empreinte SHA-256 du certificat.
# L'empreinte s'épingle sur chaque poste (champ « Empreinte du certificat du point » de la section « Point de
# synchronisation », du déménagement et de l'assistant « Rejoindre une équipe ») : voir
# docs/exploitation/POINT_SYNCHRONISATION.md, §6.
# Exige OpenSSL >= 1.1.1.
set -eu
NOM="${1:?Indiquez le nom DNS ou l’adresse IP par lesquels les postes joindront le point.}"
SORTIE="${2:-.}"
case "$NOM" in
  *[!0-9.]*) SAN="DNS:$NOM" ;;
  *) SAN="IP:$NOM" ;;
esac
case "$NOM" in *:*) SAN="IP:$NOM" ;; esac
mkdir -p "$SORTIE"
umask 077
MSYS2_ARG_CONV_EXCL='*' openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 825 \
  -keyout "$SORTIE/point.key" -out "$SORTIE/point.crt" \
  -subj "/CN=$NOM" -addext "subjectAltName=$SAN" -addext "extendedKeyUsage=serverAuth" 2>/dev/null
chmod 644 "$SORTIE/point.crt"
EMPREINTE=$(openssl x509 -in "$SORTIE/point.crt" -noout -fingerprint -sha256 | sed 's/.*=//; s/://g' | tr 'A-F' 'a-f')
echo "Certificat : $SORTIE/point.crt (valable 825 jours)"
echo "Clé        : $SORTIE/point.key (à protéger)"
echo "Empreinte SHA-256 : $EMPREINTE"
echo "Empreinte à épingler sur chaque poste (champ « Empreinte du certificat du point » de la section « Point de synchronisation » ou, pour un poste qui rejoint, de l'assistant « Rejoindre une équipe ») : voir docs/exploitation/POINT_SYNCHRONISATION.md, §6."
