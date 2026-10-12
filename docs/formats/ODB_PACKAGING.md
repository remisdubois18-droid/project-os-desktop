# Distribution du composant ODB facultatif

Le paquet livre notre passerelle Python et deux petites bases synthétiques qui
servent à vérifier réellement la lecture HSQLDB et Firebird. Il ne livre aucun
runtime LibreOffice, UNO, Java, JAR, bibliothèque native, générateur de corpus ou
cache de téléchargement. Ces runtimes doivent être installés séparément sur un
poste correspondant au profil Linux Debian 13 amd64 qualifié. Les licences de ces
installations externes ne sont pas présentées comme celles de composants embarqués.
Les sources Project OS gardent la licence du projet, actuellement `UNLICENSED`.

## Inventaire fermé

| Source dans le dépôt | Destination dans le paquet | Borne inspectée |
|---|---|---|
| `resources/odb/component.json` | `resources/odb/component.json` | 16 Kio |
| `scripts/odb/project_os_odb.py` | `resources/odb/project_os_odb.py` | 256 Kio |
| `resources/odb/probes/hsqldb.odb` | `resources/odb/probes/hsqldb.odb` | 64 Kio |
| `resources/odb/probes/firebird.odb` | `resources/odb/probes/firebird.odb` | 64 Kio |

L’application empaquetée résout la destination depuis `process.resourcesPath`.
En développement, le lecteur utilise `resources/odb` et la source Python sous
`scripts/odb`. La configuration electron-builder énumère explicitement les trois
ressources et la source Python : aucun motif ne reprend un dossier de runtimes,
de scripts ou de tests en entier.

Le manifeste a exactement les clés `protocol`, `profile`, `bridgeSha256`, `probes` ;
`probes` a exactement `hsqldb` et `firebird`. Protocole 1 et profil
`debian13-amd64-base25.2-v1` sont imposés. Il ne fournit aucun chemin d’exécutable,
argument de lancement ou instruction à interpréter.

## Provenance des ressources

Ressources canoniques livrées par le lecteur dans le commit `42e185bf` :

| Ressource | Taille | SHA-256 |
|---|---:|---|
| `project_os_odb.py` | 17 955 octets | `8176b96f1090f09ebc5c53aab323376ca5ad3ad008ce99eb7e3f6e5a7c1aac68` |
| `probes/hsqldb.odb` | 3 103 octets | `414c6787c77ae0b30486c018ed66d3ea1b453f6830eb0e4e505d8398a9143dc0` |
| `probes/firebird.odb` | 2 823 octets | `5e13a6d2b53643eb9d07533faf8d11855a108de2de61dea41dcd2145d2256572` |

Les bases de capacité sont générées avec des valeurs synthétiques propres au
produit, sans document utilisateur. Elles sont distinctes des fixtures d’essai
macro, table externe et connexion externe. Les générateurs permissifs restent
sous `tests/fixtures/imports/odb` et ne sont pas emballés. Les sondes contiennent
une base embarquée et les métadonnées ODF nécessaires, aucun moteur exécutable.
Une nouvelle génération peut modifier les octets : tout changement doit être
revu avec le manifeste et les preuves du lecteur, puis testé par l’inspecteur.

## Contrôle du paquet

`scripts/check-package.mjs` refuse les entrées inattendues, y compris les dossiers
vides ; les liens symboliques et fichiers spéciaux ; les tailles nulles ou hors
borne ; les manifestes incompatibles ; et les empreintes incohérentes. La lecture
se fait depuis un descripteur avec allocation bornée et contrôle du type/volume.
Le manifeste embarqué est comparé octet pour octet par SHA-256 au manifeste
canonique du dépôt qui exécute l’inspection : changer un fichier et son manifeste
ensemble ne suffit pas à rendre ce remplacement valide.

La première entrée ZIP des deux sondes doit porter le MIME ODF exact
`application/vnd.oasis.opendocument.base`, stocké sans compression ni champ
supplémentaire. Ce contrôle ne réimplémente pas un lecteur ZIP ou SQL : les
empreintes identifient les sondes produit revues, et le lecteur ODB garde son
précontrôle complet et ses sondes exécutées sous confinement.

La garde globale `testFingerprints` continue de comparer tous les fichiers
acceptés, y compris les sondes ODB, aux fichiers de `tests/`. Aucune exception
par extension, dossier ODB ou empreinte de fixture n’est ajoutée. Un composant
ODB invalide est refusé avant cette lecture globale, pour conserver les bornes
de ressources ; ce refus ne permet jamais son acceptation.

`npm run licenses` inspecte également les ressources sources et distingue notre
composant des runtimes tiers installés séparément. La fermeture des dépendances
npm et les contrôles Access/transcription restent inchangés.

## Capacité et limites

Le composant est facultatif : l’inspecteur accepte son absence quand il n’est pas
exigé, mais jamais un composant partiel. La configuration de distribution décrite
ici inclut les quatre ressources. Leur présence ne prouve ni l’installation des
runtimes ni la disponibilité du confinement. Le lecteur doit afficher un état
non disponible si un prérequis manque et ne dispose d’aucun repli non confiné.
Aucun téléchargement ou installation n’est effectué au moment d’un import.

Les tests de ce sous-lot portent sur des copies réelles des ressources dans un
paquet témoin et sur la configuration effective d’electron-builder. Ils ne
remplacent pas la construction et la recette du produit assemblé. Aucun support
Windows du lecteur ODB ni recette d’un installateur Windows n’est revendiqué.
