# Installer le petit serveur d'équipe

Pour la personne qui s'occupe de la machine. Ce serveur est facultatif : une équipe peut aussi échanger par un dossier partagé.

Il garde les changements de l'équipe et les rend à ses ordinateurs. Il ne peut pas les lire : ils sont chiffrés avant de partir. Chaque
ordinateur garde tous ses projets, et continue de travailler quand le serveur est arrêté.

Il faut une machine allumée quand l'équipe travaille, et un port ouvert aux ordinateurs de l'équipe (8743 par défaut).

## Sous Windows

1. Décompressez `Project-OS-Serveur-equipe-<version>-windows.zip` sur la machine.
2. Ouvrez PowerShell **en tant qu'administrateur** dans ce dossier.
3. Lancez, avec le nom par lequel les ordinateurs joignent cette machine :

```
powershell -ExecutionPolicy Bypass -File .\installer.ps1 -Adresse serveur-equipe -Sauvegarde D:\
```

Le script règle les accès du dossier des données, ouvre le port sur les réseaux d'entreprise et privés, puis démarre le serveur. Celui-ci
redémarre avec la machine, sous un compte de service sans pouvoir particulier. La dernière ligne affichée est l'adresse.

| Réglage | Effet |
|---|---|
| `-Adresse` | Nom ou adresse IP de la machine. Sans lui : le nom de la machine. |
| `-Port` | Port d'écoute, 8743 par défaut. |
| `-Donnees` | Dossier des données, `C:\ProgramData\Project OS Serveur` par défaut. |
| `-Sauvegarde` | Copie chaque nuit à 2 h, dans le sous-dossier `Project OS Serveur` de ce disque ou de ce dossier. |
| `-Reprendre` | Accepte des dossiers déjà là, après une réinstallation ou une copie remise. |

Pour `-Sauvegarde`, donnez un disque entier, ou un dossier réservé aux administrateurs. La copie contient la clé du serveur.

**Mettre à jour** : relancez `installer.ps1` de la nouvelle version, sans réglage. **Retirer** : `desinstaller.ps1` ; les données restent.

## En conteneur

`npm run dist:serveur` prépare `build/serveur-equipe/`.

```
docker build -t project-os-equipe build/serveur-equipe
docker run -d --name equipe --restart unless-stopped -p 8743:8743 -v equipe:/donnees -e EQUIPE_ADRESSE=serveur-equipe project-os-equipe
docker exec equipe node /app/serveur.js lien
```

Un seul conteneur à la fois sur le même volume. Pour mettre à jour, refaites l'image et recréez le conteneur avec le même volume.

## Chez un hébergeur ou derrière un relais

Quand un autre programme chiffre déjà la connexion, ajoutez `EQUIPE_SANS_TLS=1` et l'adresse publique, par exemple
`EQUIPE_ADRESSE=equipe.exemple.fr`. Le relais doit laisser une demande ouverte 30 secondes et accepter des envois de 512 Mo. Entre lui et le
serveur, rien n'est chiffré : ils doivent être sur la même machine ou sur un réseau sûr.

## Commandes

`node serveur.js <commande> --donnees DOSSIER`. Sous Windows, le programme est dans `C:\Program Files\Project OS Serveur`.

| Commande | Effet |
|---|---|
| `demarrer` | Démarre et reste ouvert. |
| `lien` | Redonne l'adresse, avec le code d'installation tant qu'aucune équipe n'est en place. |
| `nouveau-code` | Fait un code pour reprendre la main, quand plus aucun administrateur n'est reconnu. |
| `sauvegarder DOSSIER` | Copie tout, clé du serveur comprise. Le serveur peut tourner. |
| `exporter DOSSIER` | Copie l'équipe seule, prête à servir de dossier partagé. |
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
- Pour la remettre, arrêtez le serveur, videz le dossier des données et copiez-y la sauvegarde. Relancez ensuite, avec `-Reprendre` sous
  Windows. L'adresse reste la même, et chaque ordinateur redépose ce qui manque.
- Après la remise d'une copie ancienne, demandez à un administrateur de l'équipe d'ouvrir Project OS. D'ici là, les ordinateurs retirés depuis
  cette copie sont de nouveau admis.

## Passer d'un dossier partagé au serveur, et retour

- **Vers le serveur** : un administrateur de l'équipe change de place le premier, avec l'adresse et son code. Les autres suivent avec l'adresse
  sans code. L'ancien dossier n'est pas effacé.
- **Vers un dossier** : lancez `exporter` vers le dossier partagé, puis chaque ordinateur le choisit. Sous Linux, ouvrez ensuite ce dossier aux
  comptes de l'équipe : la copie n'est lisible que par le compte qui l'a faite.

## Quand quelque chose ne va pas

| Ce qui est dit | Que faire |
|---|---|
| Le serveur ne répond pas | `verifier` sur la machine, puis le port dans le pare-feu. |
| Ce n'est pas le certificat attendu | Le dossier `serveur` des données a changé. Remettez-le, ou redonnez l'adresse à tout le monde. |
| Disque presque plein | Le serveur garde 256 Mo libres et refuse les envois. Faites de la place : ils repartent tout seuls. |
| Un seul ordinateur dit que le serveur n'a plus assez de place | Hors administrateurs, une personne ne prend pas plus de la moitié du disque. Donnez au serveur un disque plus grand. |
| Un serveur tourne déjà sur ces données | Arrêtez l'autre d'abord. |
| Le serveur est perdu, sans sauvegarde | Un administrateur fait repartir l'équipe dans un dossier vide ([chapitre 17](17-equipe.md)). |
