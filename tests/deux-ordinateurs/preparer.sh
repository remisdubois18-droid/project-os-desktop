#!/usr/bin/env bash
# Machine GitHub jetable (Ubuntu, KVM) : deux réseaux, un serveur de fichiers Samba, Windows 11 d'évaluation et le disque d'essai de chaque ordinateur.
set -euo pipefail
ici=$(cd "$(dirname "$0")" && pwd)
D=$RUNNER_TEMP/deux
mkdir -p "$D"
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm.rules
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
test -e /dev/kvm || { echo 'Cette machine ne sait pas faire tourner un Windows (KVM absent).'; exit 1; }
# Place : deux disques de Windows. Rien d'autre de cette machine ne sert.
sudo rm -rf /usr/share/dotnet /usr/local/lib/android /opt/ghc /opt/hostedtoolcache/CodeQL
df -h / /mnt; nproc; free -g
sudo apt-get update -q
sudo apt-get install -yq --no-install-recommends qemu-system-x86 qemu-utils ovmf samba smbclient dnsmasq-base xorriso imagemagick

# Réseau « bureau » (10.77.0.0/24) : partage et ordinateurs. Réseau « essai » (10.78.0.0/24) : pilotage seulement, il survit à la coupure du premier.
for r in 'bureau 10.77.0' 'essai 10.78.0'; do
  set -- $r
  sudo ip link add "$1" type bridge
  sudo ip addr add "$2.1/24" dev "$1"
  sudo ip link set "$1" up
  for p in a b; do
    sudo ip tuntap add "$1-$p" mode tap user "$(id -un)"
    sudo ip link set "$1-$p" master "$1" up
  done
done
sudo dnsmasq --interface=bureau --interface=essai --bind-interfaces --except-interface=lo --no-resolv --no-hosts --port=53 \
  --dhcp-range=set:bureau,10.77.0.50,10.77.0.90,12h --dhcp-range=set:essai,10.78.0.50,10.78.0.90,12h \
  --dhcp-option=tag:essai,option:router --dhcp-option=tag:essai,option:dns-server --dhcp-option=option:domain-name,essai.lan \
  --address=/serveur.essai.lan/10.77.0.1 --address=/serveur/10.77.0.1

# Serveur de fichiers : un compte par personne, comme dans une organisation.
mdp=$(openssl rand -hex 12)
echo "::add-mask::$mdp"
echo "$mdp" >"$D/secret"
sudo mkdir -p /srv/equipe
sudo groupadd -f equipe
for u in camille nadia; do
  sudo useradd -M -G equipe -s /usr/sbin/nologin "$u"
done
sudo chgrp equipe /srv/equipe && sudo chmod 2775 /srv/equipe
sudo tee /etc/samba/smb.conf >/dev/null <<CONF
[global]
  server role = standalone server
  map to guest = never
  interfaces = 10.77.0.1/24
  bind interfaces only = yes
[equipe]
  path = /srv/equipe
  read only = no
  force group = equipe
  create mask = 0664
  directory mask = 2775
CONF
for u in camille nadia; do printf '%s\n%s\n' "$mdp" "$mdp" | sudo smbpasswd -s -a "$u"; done
sudo systemctl restart smbd

# Windows 11 Entreprise en français, version d'évaluation (adresse de la page de téléchargement de Microsoft).
curl -fL --retry 3 -o "$D/windows.iso" 'https://go.microsoft.com/fwlink/?LinkId=2382602&clcid=0x409&culture=en-us&country=us' -w '%{url_effective} %{size_download}\n' -sS
sha256sum "$D/windows.iso"

# Ce que chaque ordinateur reçoit : réponses de l'installation, Node, Playwright, l'essai et l'installateur.
C=$D/cd
mkdir -p "$C/essai/node_modules/@playwright"
curl -fsSL --retry 3 -o "$C/essai/node.exe" https://nodejs.org/dist/v24.24.0/win-x64/node.exe
(cd "$C/essai" && curl -fsSL https://nodejs.org/dist/v24.24.0/SHASUMS256.txt | grep ' win-x64/node.exe$' | sed 's#win-x64/##' | sha256sum -c -)
cp -r node_modules/playwright node_modules/playwright-core "$C/essai/node_modules/"
cp -r node_modules/@playwright/test "$C/essai/node_modules/@playwright/"
npx esbuild "$ici/recette.spec.ts" --bundle --platform=node --format=cjs --external:@playwright/test --outfile="$C/essai/recette.spec.js"
cp "$ici/playwright.config.js" "$ici/travail.ps1" "$C/essai/"
cp "$ici/premier-demarrage.ps1" "$C/"
[ -n "${SANS_APPLICATION:-}" ] || cp paquet/installateur.exe "$C/essai/"
for p in a b; do
  qui=$([ $p = a ] && echo camille || echo nadia)
  sed "s/@NOM@/ORDINATEUR-${p^^}/; s/@MDP@/$mdp/g" "$ici/autounattend.xml" >"$C/autounattend.xml"
  printf '{"role":"%s","compte":"%s","mdp":"%s","sansApplication":%s}' "$p" "$qui" "$mdp" "$([ -n "${SANS_APPLICATION:-}" ] && echo true || echo false)" >"$C/ordinateur.json"
  xorriso -as mkisofs -quiet -iso-level 4 -J -joliet-long -R -V ESSAI -o "$D/essai-$p.iso" "$C"
  qemu-img create -q -f qcow2 "$D/disque-$p.qcow2" 44G
  cp /usr/share/OVMF/OVMF_VARS_4M.fd "$D/vars-$p.fd"
done
df -h /
