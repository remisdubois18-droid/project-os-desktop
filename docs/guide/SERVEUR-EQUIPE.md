# Installer le petit serveur d'équipe

Pour la personne qui s'occupe de la machine. Ce serveur est facultatif : une équipe peut aussi échanger par un dossier partagé.

Il garde les changements de l'équipe et les rend à ses ordinateurs. Il ne peut pas les lire : ils sont chiffrés avant de partir. Chaque
ordinateur garde tous ses projets, et continue de travailler quand le serveur est arrêté.

Il faut une machine allumée quand l'équipe travaille, et un port ouvert aux ordinateurs de l'équipe (8743 par défaut). Prévoyez 512 Mo de mémoire
jusqu'à 60 ordinateurs, et 1 Go au-delà.

## Sous Windows

1. Décompressez `Project-OS-Serveur-equipe-<version>-windows.zip` sur la machine. Ce fichier est remis avec l'installateur de Project OS.
2. Ouvrez PowerShell **en tant qu'administrateur** dans ce dossier.
3. Lancez, avec le nom par lequel les ordinateurs joignent cette machine :

```
powershell -ExecutionPolicy Bypass -File .\installer.ps1 -Adresse serveur-equipe -Sauvegarde D:\
```

Le script règle les accès du dossier des données, ouvre le port sur les réseaux d'entreprise et privés, puis démarre le serveur. Celui-ci
redémarre avec la machine, sous un compte de service sans pouvoir particulier. Le script dit enfin où va la copie de nuit, et la dernière ligne
est l'adresse.

| Réglage | Effet |
|---|---|
| `-Adresse` | Nom ou adresse IP de la machine. Sans lui : le nom de la machine. |
| `-Port` | Port d'écoute, 8743 par défaut. |
| `-Donnees` | Dossier des données, `C:\ProgramData\Project OS Serveur` par défaut. Une mise à jour garde le dossier en place. |
| `-Sauvegarde` | Copie chaque nuit à 2 h, dans le sous-dossier `Project OS Serveur` de ce disque ou de ce dossier. Jamais dans les données. |
| `-Reprendre` | Accepte des dossiers déjà là, après une réinstallation ou une copie remise. Refuse s'il n'y a pas d'équipe dans le dossier des données. |

Pour `-Sauvegarde`, donnez un disque entier, ou un dossier réservé aux administrateurs. La copie contient la clé du serveur.

**Mettre à jour** : relancez `installer.ps1` de la nouvelle version, sans réglage. Le serveur garde son dossier de données, son adresse et sa
copie de nuit. Pendant la copie de nuit, le script refuse et le dit : relancez-le quand elle est finie. **Retirer** : `desinstaller.ps1` ; les
données restent, et le script dit où. Il arrête aussi la copie de nuit, et dit comment la redonner.

Mettez le serveur à jour en premier, puis les ordinateurs : un serveur plus ancien peut refuser les envois d'un ordinateur plus récent.

**Changer le dossier des données** : lancez `desinstaller.ps1`, celui que vous venez de décompresser et non celui de `Program Files`, qui peut
être plus ancien. Copiez les données dans le nouveau dossier, puis relancez `installer.ps1` avec `-Donnees`, `-Reprendre` et, si vous en aviez
une, `-Sauvegarde`.

**Arrêter et redémarrer** : le serveur est une tâche planifiée de Windows, pas un service. Dans une fenêtre d'administrateur :

```
Stop-ScheduledTask -TaskName 'Project OS Serveur'
Start-ScheduledTask -TaskName 'Project OS Serveur'
```

## En conteneur

`npm run dist:serveur` prépare `build/serveur-equipe/`.

```
docker build -t project-os-equipe build/serveur-equipe
docker run -d --name equipe --restart unless-stopped -p 8743:8743 -v equipe:/donnees -e EQUIPE_ADRESSE=serveur-equipe project-os-equipe
docker exec equipe node /app/serveur.js lien
```

Dans `EQUIPE_ADRESSE`, mettez le nom par lequel les ordinateurs joignent cette machine. Avec un autre port, par exemple `-p 9000:8743`, écrivez-le
aussi : `EQUIPE_ADRESSE=serveur-equipe:9000`. Un seul conteneur à la fois sur le même volume.
Dans un conteneur, le port d'écoute et le relais se règlent par les variables seulement, pas par `--port` ni `--sans-tls`.

**Mettre à jour** : refaites l'image, retirez le conteneur, puis relancez la même commande `docker run`. Les données restent dans le volume.

```
docker build --pull -t project-os-equipe build/serveur-equipe
docker stop equipe && docker rm equipe
```

**Sauvegarder**, serveur en marche, vers un dossier de la machine. Une copie faite dans le conteneur lui-même disparaîtrait avec lui.

```
docker run --rm --user root -v equipe:/donnees -v /srv/copies:/copie project-os-equipe sauvegarder /copie
```

**Remettre une sauvegarde** : les données du volume sont effacées et remplacées. Vérifiez d'abord que la copie est là : la première commande doit
montrer `.project-os-equipe` et `serveur`. Relancez ensuite la même commande `docker run`.

```
ls -A /srv/copies
docker stop equipe && docker rm equipe && docker volume rm equipe
docker run --rm --user root -v equipe:/donnees -v /srv/copies:/copie --entrypoint sh project-os-equipe -c "cp -a /copie/. /donnees/ && chown -R node:node /donnees"
```

**Revenir à un dossier partagé**, serveur arrêté (voir plus bas) :

```
docker stop equipe
docker run --rm --user root -v equipe:/donnees -v /chemin/du/partage:/partage project-os-equipe exporter /partage
```

- Pour garder les données dans un dossier à vous plutôt que dans un volume, donnez-le d'abord au compte 1000 : `chown 1000:1000 DOSSIER`.
- Avec `--read-only`, ajoutez `--tmpfs /tmp`.

Avec Docker Compose :

```yaml
services:
  equipe:
    build: ./serveur-equipe
    restart: unless-stopped
    ports: ["8743:8743"]
    environment: { EQUIPE_ADRESSE: serveur-equipe }
    volumes: ["donnees:/donnees"]
volumes: { donnees: }
```

Compose met le nom du projet devant celui du volume, par exemple `monprojet_donnees` : `docker volume ls` le montre. Mettez ce nom à la place de
`equipe` dans les commandes ci-dessus, et retirez le conteneur avec `docker compose down`, sans `-v`.

## Chez un hébergeur ou derrière un relais

Quand un autre programme chiffre déjà la connexion, ajoutez `EQUIPE_SANS_TLS=1` et l'adresse publique, par exemple
`EQUIPE_ADRESSE=equipe.exemple.fr`. Le relais doit laisser une demande ouverte 30 secondes, accepter des envois de 512 Mo, et laisser un envoi durer
longtemps. Entre lui et le serveur, rien n'est chiffré : ils doivent être sur la même machine ou sur un réseau sûr.

- **Caddy** : aucun réglage à faire.
- **nginx** : ajoutez `client_max_body_size 512m;`.
- **Traefik** : montez `respondingTimeouts.readTimeout`, par exemple à `6h`. Sinon, il coupe un envoi après une minute.
- Sur la même machine, n'ouvrez le port qu'au relais : `-p 127.0.0.1:8743:8743`.
- Pour ne plus passer par un relais, mettez `EQUIPE_SANS_TLS=0`, et donnez la nouvelle adresse à l'équipe.

## Commandes

`node serveur.js <commande> --donnees DOSSIER`. Sous Windows, Node est livré avec le programme, et les données ne s'ouvrent qu'aux
administrateurs. Dans une fenêtre d'administrateur, avec votre dossier dans `$d` si vous avez donné `-Donnees` :

```
$s = "$env:ProgramFiles\Project OS Serveur"
$d = "$env:ProgramData\Project OS Serveur"
& "$s\node.exe" "$s\serveur.js" verifier --donnees $d
```

| Commande | Effet |
|---|---|
| `demarrer` | Démarre et reste ouvert. |
| `lien` | Redonne l'adresse, avec le code quand il y en a un qui peut servir. |
| `nouveau-code` | Fait un code pour reprendre la main : plus aucun administrateur n'est reconnu, ou l'un d'eux abuse de sa place. |
| `sauvegarder DOSSIER` | Copie tout, clé du serveur comprise. Le serveur peut tourner. |
| `exporter DOSSIER` | Copie l'équipe seule, prête à servir de dossier partagé. Le serveur doit être arrêté. |
| `verifier` | Dit si le serveur tourne sur cette machine, prêt à répondre. |

| Option | Variable |
|---|---|
| `--donnees DOSSIER` | `EQUIPE_DONNEES` |
| `--adresse NOM[:PORT]` | `EQUIPE_ADRESSE` |
| `--port` | `EQUIPE_PORT` |
| `--ecoute ADRESSE` | `EQUIPE_ECOUTE` |
| `--sans-tls` | `EQUIPE_SANS_TLS=1` |

Les réglages du dernier démarrage sont gardés : les autres commandes n'ont pas à les répéter.

## L'adresse et le code

L'adresse ressemble à `https://serveur-equipe:8743/#empreinte=…&code=…`. L'empreinte permet à l'application de reconnaître ce serveur, et aucun
autre. **Avec son code, l'adresse ouvre une équipe** : donnez-la seulement à la personne qui la crée. Le code cesse de servir ensuite, et
l'adresse sans code peut aller à tout le monde.

## Sauvegarder et remettre

- Une sauvegarde est un dossier ordinaire. Gardez-en une hors de cette machine, à l'abri : elle contient la clé du serveur.
- Elle a deux dossiers, `serveur` et `.project-os-equipe`. Sous Linux, le second est caché : prenez bien les deux.
- Elle garde aussi ce que le serveur a effacé depuis, et grossit donc avec le temps. Surveillez sa taille.
- Pour la remettre, arrêtez le serveur (sous Windows, voir plus haut), et assurez-vous avec `verifier` qu'il ne répond plus. Videz le dossier
  des données et copiez-y tout ce que contient la sauvegarde, dont son dossier `serveur`. Relancez ensuite : sous Windows, `installer.ps1` avec
  `-Reprendre`. L'adresse reste la même, et chaque ordinateur redépose ce qui manque.
- Après la remise d'une copie ancienne, demandez à un administrateur de l'équipe d'ouvrir Project OS. D'ici là, les ordinateurs retirés depuis
  cette copie sont de nouveau admis.
- Le nom ou le port de la machine a changé ? Donnez la nouvelle adresse : chacun la colle dans « Changer d'endroit… ».

**Sur une machine Windows neuve** : copiez la sauvegarde sur un disque, par exemple dans `E:\Equipe`, qui contient alors le dossier `serveur`.
Donnez ce dossier avec `-Donnees`. Redonnez aussi `-Sauvegarde` : la copie de nuit ne suit pas d'une machine à l'autre.

```
powershell -ExecutionPolicy Bypass -File .\installer.ps1 -Donnees E:\Equipe -Reprendre -Sauvegarde D:\
```

## Passer d'un dossier partagé au serveur, et retour

- **Vers le serveur** : un administrateur de l'équipe change de place le premier, avec l'adresse et son code. Les autres suivent avec l'adresse
  sans code. L'ancien dossier n'est pas effacé.
- **Vers un dossier** : attendez que chacun ait échangé, puis arrêtez le serveur et ne le relancez pas. Lancez `exporter` vers le dossier partagé,
  puis chaque ordinateur le choisit. Project OS dit alors que l'ancien endroit n'a pas pu être lu : c'est normal, la copie a déjà tout. Une fenêtre d'administrateur ne montre pas
  les lecteurs réseau, comme `Z:` : donnez l'adresse réseau, par exemple `\\serveur\partage\Equipe`. Sous Linux, ouvrez ensuite ce dossier aux
  comptes de l'équipe : la copie n'est lisible que par le compte qui l'a faite.

## Quand quelque chose ne va pas

| Ce qui est dit | Que faire |
|---|---|
| Le serveur ne répond pas | `verifier` sur la machine, puis le port dans le pare-feu, puis la ligne suivante. |
| Il répond sur sa machine, mais pas aux autres ordinateurs | Windows classe peut-être ce réseau comme public : voir sous ce tableau. |
| Ce n'est pas le certificat attendu | Le dossier `serveur` des données a changé. Remettez-le depuis une sauvegarde. Sinon, voir la ligne suivante. |
| Ce serveur ne reconnaît plus personne | Un administrateur de l'équipe colle le premier l'adresse que donne `lien`. Les autres suivent, sans le code. |
| Le serveur n'a plus assez de place | Le serveur garde 256 Mo libres et refuse les envois. Faites de la place : ils repartent tout seuls. |
| Un seul ordinateur dit que le serveur n'a plus assez de place | Hors administrateurs, une personne ne prend pas plus de la moitié du disque. Il y a aussi un nombre d'envois à ne pas dépasser. Donnez au serveur un disque plus grand, ou allégez les pièces jointes. |
| Un serveur tourne déjà sur ces données | Arrêtez l'autre d'abord. Sous Windows : `Stop-ScheduledTask -TaskName 'Project OS Serveur'`. |
| Le serveur est perdu, sans sauvegarde | Un administrateur fait repartir l'équipe dans un dossier vide ([chapitre 17](17-equipe.md)). |

Sur un réseau que Windows classe comme public, le port reste fermé, et l'installation le dit. `Get-NetConnectionProfile` montre le classement et
le numéro de chaque réseau (`InterfaceIndex`). Si c'est bien celui de l'équipe, et un réseau sûr, lancez dans une fenêtre d'administrateur :

```
Set-NetConnectionProfile -InterfaceIndex <numéro> -NetworkCategory Private
```
