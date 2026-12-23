#!/usr/bin/env bash
# Prépare, sur une machine Linux jetable, un serveur de partage (Samba) et trois montages séparés du même dossier :
# deux « postes » et un troisième à travers le relais qui sert à couper le partage. sudo sans mot de passe exigé.
set -euo pipefail
sudo apt-get update -q
sudo apt-get install -yq samba cifs-utils
sudo modprobe cifs || { sudo apt-get install -yq "linux-modules-extra-$(uname -r)" && sudo modprobe cifs; }

racine=/srv/partages
mdp=$(openssl rand -hex 16)
echo "::add-mask::$mdp"
sudo mkdir -p $racine/pos $racine/petit /mnt/poste-a /mnt/poste-b /mnt/relaye /mnt/lecture /mnt/petit /mnt/sans-date
sudo mount -t tmpfs -o size=64m tmpfs $racine/petit
sudo mkdir $racine/petit/essai
sudo chown "$(id -u):$(id -g)" $racine/pos $racine/petit $racine/petit/essai
sudo tee /etc/samba/smb.conf >/dev/null <<CONF
[global]
  server role = standalone server
  map to guest = never
[pos]
  path = $racine/pos
  read only = no
[pos-sans-date]
  path = $racine/pos
  read only = no
  store dos attributes = no
[pos-lecture]
  path = $racine/pos
  read only = yes
[pos-petit]
  path = $racine/petit
  read only = no
CONF
printf '%s\n%s\n' "$mdp" "$mdp" | sudo smbpasswd -s -a "$(id -un)"
sudo systemctl restart smbd

nohup node tests/reseau/relais.mjs 1445 1446 >"$RUNNER_TEMP/relais.log" 2>&1 &
for _ in $(seq 50); do curl -fs http://127.0.0.1:1446/etat >/dev/null && break; sleep 0.2; done

secret=$(mktemp)
printf 'username=%s\npassword=%s\n' "$(id -un)" "$mdp" >"$secret"
options="credentials=$secret,uid=$(id -u),gid=$(id -g),vers=3.1.1,nosharesock"
sudo mount -t cifs //127.0.0.1/pos /mnt/poste-a -o "$options"
sudo mount -t cifs //127.0.0.1/pos /mnt/poste-b -o "$options"
sudo mount -t cifs //127.0.0.1/pos /mnt/relaye -o "$options,port=1445"
sudo mount -t cifs //127.0.0.1/pos-lecture /mnt/lecture -o "$options"
sudo mount -t cifs //127.0.0.1/pos-petit /mnt/petit -o "$options"
sudo mount -t cifs //127.0.0.1/pos-sans-date /mnt/sans-date -o "$options"
rm -f "$secret"
mount -t cifs
curl -fs http://127.0.0.1:1446/etat | tee /dev/stderr | grep -qv '"passees":0' || { echo 'Le montage ne passe pas par le relais.'; exit 1; }
cat >>"$GITHUB_ENV" <<ENV
POS_RESEAU_A=/mnt/poste-a
POS_RESEAU_B=/mnt/poste-b
POS_RESEAU_RELAYE=/mnt/relaye
POS_RESEAU_SERVEUR=$racine/pos
POS_RESEAU_LECTURE=/mnt/lecture
POS_RESEAU_PETIT=/mnt/petit/essai
POS_RESEAU_SANS_DATE=/mnt/sans-date
POS_RESEAU_COMMANDE=http://127.0.0.1:1446
ENV
