# Tables ODB embarquées

Deux lecteurs existent. Un seul répond sur un poste donné.

| Poste | Lecteur | Ce qu’il faut installer |
| --- | --- | --- |
| Windows, macOS, tout Linux sans LibreOffice ou autre que Debian 13 | Lecteur de Project OS (D-751) | Rien |
| Debian 13 amd64 où `/usr/lib/libreoffice` existe | Lecteur passant par LibreOffice Base (seconde partie de cette page) | LibreOffice Base 25.2, Bubblewrap 0.12.0 et le reste du profil |

## Lecteur de Project OS (D-751, D-752)

Chemin d’un fichier : `odbContents` (`src/backend/modules/imports/odb-integrated.ts`) ouvre le conteneur et y prend les
seules pièces `database/*` ; une page en bac à sable (`src/main/received-file-hosts.ts`, `src/renderer/sealed/odb-page.ts`)
les lit avec `src/core/imports/odb-reader/` ; la partie locale revérifie tout ce qui en revient avec `parseOdbResult`,
puis l’import suit la même route qu’une table Access.

| Moteur embarqué | Pièces lues | Reconnu |
| --- | --- | --- |
| HSQLDB 1.8 | `properties`, `script`, `data` ou `backup`, `log` | version 1.8.x, script en texte |
| Firebird | `firebird.fbk` (sauvegarde `gbak`) | formats de sauvegarde 10 (Firebird 3.0) et 11 (Firebird 4.0) |

**Base enregistrée pendant qu’elle est ouverte.** LibreOffice y laisse un journal (`log`) d’instructions. Elles sont relues
dans l’ordre, sans rien exécuter ; ce qui n’a pas été validé est abandonné, comme le fait HSQLDB. Une instruction inconnue qui
pourrait changer une table, une colonne raccourcie qui couperait un texte, ou une table refaite pendant la saisie non validée d’une
autre session arrête la lecture, avec la conduite à tenir : ouvrir la base, l’enregistrer, la fermer.

**Valeurs.** Mêmes règles que plus bas (NULL, texte vide, nombres exacts). À écarter avant l’import : heure seule, binaire, objet,
colonne calculée, tableau Firebird, entier de 128 bits, DECFLOAT, types avec fuseau, et une colonne dont une valeur ne se
représente pas.

**Dates HSQLDB.** Le fichier `data` garde un instant, pas un jour écrit. Il est relu dans le fuseau du poste. Une date qui ne tombe
pas près de minuit est ramenée au jour le plus proche, avec un avertissement. Une date-heure écrite dans un autre fuseau est
décalée d’autant, sans que le fichier permette de le voir. Firebird n’a pas ce défaut.

**Ordre des lignes.** Selon la clé. Une table sans clé n’a pas d’ordre garanti, dans LibreOffice non plus.

**Bornes.** Source 10 Mio ; données développées 32 Mio ; 500 tables et colonnes ; 5 000 lignes ; 30 secondes ; mémoire de la page bornée.

**Vérifié.** Essais : `tests/unit/odb-lecteur.test.ts`, `tests/integration/imports-odb-lecteur.test.ts`, e2e
`odb-lecteur-isole.spec.ts`. Le 27 décembre 2026, en session Cloud, 1 501 tables tirées au hasard ont été écrites par LibreOffice 24.2
(HSQLDB 1.8.0.10, Firebird 3.0.11), puis relues par les deux : aucun contenu différent. Environ 200 000 fichiers abîmés au
hasard : un refus ou une table cohérente à chaque fois. Bases d’essai : `tests/fixtures/imports/odb/generer-lecteur.py`.

**Non vérifié.** Format 11 sur un fichier écrit par LibreOffice avec Firebird 4.0, hors de la petite base livrée ; tableaux
Firebird ; bases réelles d’anciennes versions de LibreOffice ou d’OpenOffice.

## Lecteur passant par LibreOffice (Debian 13)

Cette partie ne concerne que Debian 13. Le profil est **Linux Debian 13 amd64,
LibreOffice Base 25.2, Python 3.13/pyuno, Java 21, HSQLDB 1.8 et Firebird 4.0,
Bubblewrap 0.12.0**. Les composants doivent être installés séparément par
l’administrateur du poste depuis leurs sources officielles. Project OS ne livre
aucun paquet Debian, LibreOffice, JRE, JAR ou pilote natif. Windows et macOS
retournent `PLATFORM_UNSUPPORTED` pour ce lecteur.

Le paquet contient seulement la passerelle Python écrite pour Project OS, un
manifeste d’empreintes et deux petites bases fictives de capacité. Les générateurs,
macros de test, bases externes et lanceurs de recette restent dans les tests.

## Disponibilité et portée

Les versions Python/Java sont sondées par des commandes fixes, sans document,
avec environnement vide, délai de 5 s et sorties limitées à 1 Kio. Les métadonnées
moteurs doivent correspondre à HSQLDB `1.8.0` ou Firebird `4.0.x` ; une famille
inconnue ne devient jamais disponible.

La présence d’un exécutable ne suffit pas : la commande « Réessayer » vérifie les
ressources, le profil de runtime et relit les deux témoins embarqués. Chaque moteur
doit conserver leurs valeurs exactes et refuser une vraie insertion en lecture
seule. Sans isolation opérationnelle, aucun repli ne lance LibreOffice directement.
Hors Debian 13 amd64, ce lecteur répond `unsupported` et l'application emploie celui de Project OS (D-751, qui
remplace le choix P2 (a) de D-284 : pas de lecteur `.odb` sous Windows). Dernière preuve réelle : **5 décembre 2026** (P1 (a), D-284), dans une racine Debian 13.8 amd64
figée, fabriquée en session cloud depuis `snapshot.debian.org` par `scripts/odb/preuve-debian13.sh` (versions et
empreintes : `scripts/odb/debian13-versions.txt`), sous un compte non root : intégration réelle 25/25 deux fois,
`formats:odb:import` prouvée, e2e Electron 2/2 deux fois ; rapport `ODB_PREUVE_2026-12.md`. Elle vaut pour
LibreOffice 25.2.3 et Bubblewrap 0.12.0 ; ce n'est ni un vrai bureau ni le noyau de Debian. Depuis le 30 novembre
2026, l'archive de sécurité de Debian 13 porte LibreOffice 26.8, que le lecteur refuse (« version non qualifiée ») :
sur un Debian 13 tenu à jour, l'import `.odb` serait donc indisponible (déduit du code, non exécuté) tant que 26.8 n'est pas qualifiée (question
ouverte, rapport § 6.1).

Les diagnostics distinguent plateforme, composant manquant/incomplet, isolation
indisponible, source refusée et limites atteintes.

Le lecteur importe **une table locale sélectionnée**, avec aperçu, correspondances,
exclusions explicites, transaction, source conservée, provenance et annulation du
lot existantes. Il ne migre pas une application Base, ses relations, ses formulaires,
rapports, requêtes, vues ou macros. Les vues sont annoncées mais non sélectionnables ;
les expressions calculées, objets binaires et types non représentables doivent être
explicitement exclus. Une base contenant une table externe Firebird ou une table
TEXT HSQLDB est refusée entièrement avant sélection des lignes.

Le précontrôle utilise les lecteurs ZIP/XML communs : pas d’extraction du conteneur
ni de parseur SQL ajouté. Il refuse chemins ambigus, liens symboliques, parties
chiffrées, scripts, événements actifs, connexions externes et réglages non qualifiés.
Le seul réglage individuel de pilote admis est la métadonnée `Type= simple` générée
par Base ; les réglages personnalisés et configurations XML supplémentaires ne sont
pas qualifiés par ce profil. Cela peut refuser certains fichiers Base pourtant
lisibles dans LibreOffice : le diagnostic précède toute importation.

## Fidélité des valeurs

Les cellules passent directement du pilote UNO à la table typée commune à Access,
sans aller-retour CSV. `NULL`, texte vide et espaces restent distincts. Entiers et
décimales sont des chaînes exactes avant la conversion choisie ; une précision qui
serait perdue dans un champ numérique est signalée. Les dates sont locales, sans
conversion de fuseau ; perdre une heure dans un champ date est également signalé.

Les types pris en charge sont CHAR/VARCHAR/LONGVARCHAR, les entiers SQL, DECIMAL/
NUMERIC représentables, REAL/FLOAT/DOUBLE finis, BOOLEAN/BIT, DATE et TIMESTAMP.
Les pilotes peuvent exposer certains types récents comme inconnus (notamment des
valeurs Firebird de grande précision) : ils restent `unsupported`, jamais arrondis
ou remplacés par NULL. Le résultat strict contrôle types physiques, nullabilité,
indices, table choisie et marqueurs d’exclusion. Une exclusion explicite évite
également de lire la valeur correspondante dans le pilote.

## Isolation et bornes

Le lecteur emploie uniquement le lanceur de processus partagé `runExternal`.
Bubblewrap crée des espaces de noms utilisateur, réseau, PID, IPC et UTS, supprime
les capacités et interdit d’autres espaces utilisateur. L’environnement est fermé.
Aucun HOME, proxy, CLASSPATH, PYTHONPATH ou option JVM du poste n’est transmis.

L’inventaire immuable partagé définit 203 montages runtime (19 composants/
configurations, 8 JAR aux chemins installés, 176 bibliothèques natives précises).
Aucun montage global du système ou du dossier personnel n’entre dans le lecteur.
Entrée, requête et passerelle sont montées en lecture seule. Le seul fichier du
poste monté en écriture est le résultat privé ; profil et temporaires sont en tmpfs.
Les propriétaires, permissions, chemins réels, types et empreintes du runtime sont
contrôlés ; les copies privées et l’identité sont revérifiées avant utilisation du
résultat. Les méthodes Java SQL autorisées doivent être absentes ; les macros et
mises à jour automatiques sont désactivées à l’ouverture.

| Ressource | Borne |
| --- | --- |
| Source | 10 Mio |
| ZIP développé | 32 Mio, 512 membres |
| XML | 2 Mio/partie, profondeur 64, 100 000 nœuds |
| Tables / colonnes / lignes | 500 / 500 / 5 000 |
| Cellule texte | 1 048 576 caractères |
| JSON résultat / fichier écrit | 64 Mio |
| Diagnostic stdout / stderr | 16 Kio chacun |
| Temps mural par commande | 30 s, descendants inclus |
| Temps CPU | 20 s **par processus** |
| Espace d’adressage | 4 Gio **par processus**, pas un plafond RAM agrégé |
| Tmpfs racine / profil-work / tmp / shm | 16 / 128 / 128 / 32 Mio |

Les contrôles AS/CPU/FSIZE/CORE sont posés par la passerelle avant l’import UNO et
hérités par Office/JVM. Une limite, un changement de source/composant, une perte
non décidée ou une erreur de protocole n’autorise pas d’importation partielle.

## Recette reproductible

Les tests unitaires courants vérifient les refus de préinspection et le protocole.
Les tests réels demandent `PROJECT_OS_ODB_TEST_RUNTIME` **uniquement au harnais de
test**, pointant vers le runtime officiel préparé séparément ; le produit ne lit pas
cette variable. Sans ce prérequis, ces tests sont explicitement ignorés.

```sh
PROJECT_OS_ODB_TEST_RUNTIME=/chemin/runtime node_modules/.bin/vitest run tests/integration/imports-odb.test.ts
PROJECT_OS_ODB_TEST_RUNTIME=/chemin/runtime node scripts/run-e2e.mjs tests/e2e/imports-odb.spec.ts
```

Le corpus couvre HSQLDB et Firebird réels, exactitude/nullabilité, types complexes,
vues, tables liées, macros actives et méthodes Java SQL avec contrôles positifs,
quota de chaque tmpfs, FSIZE/AS/CPU, réseau et descendant détaché. Les tests API
vérifient absence d’écriture avant confirmation, pertes bloquantes, changement de
compte/source, transaction, provenance et annulation.

La recette Electron prépare les chemins d’installation dans un espace de noms
extérieur, sans modifier le système hôte. Cette couche expose volontairement le
réseau et un alias du système à Electron : elle n’est pas la protection du lecteur.
Le vrai confinement intérieur reste indispensable ; un second témoin retire
Bubblewrap de l’installation simulée et attend `SANDBOX_UNAVAILABLE`. Cette recette
préparée ne vaut pas installation native testée, ni validation Windows.

## Composant d’essai : nature et préparation (constat du 16 octobre 2026, complété le 17)

**Ce que désigne `PROJECT_OS_ODB_TEST_RUNTIME`** (vérifié par lecture de
`tests/fixtures/imports/odb/runtime.ts`) : ni archive unique ni fichier du dépôt,
mais un dossier qui complète l’hôte. Les 203 emplacements de l’inventaire
(`ODB_RUNTIME_SLOTS`, `src/backend/util/odb-isolation.ts`) viennent de :

| Origine dans le harnais | Emplacements |
| --- | --- |
| Fichiers synthétiques du lecteur (`writeOdbPrivateConfiguration`) | 6 : comptes, résolution de noms, configuration Firebird |
| Dossier désigné, sinon même chemin de l’hôte | 35 : `/usr/lib/libreoffice`, `/usr/share/libreoffice`, `/etc/libreoffice`, `uno.py`, `unohelper.py`, moteur Firebird 4.0, polices, 8 JAR dont `hsqldb1.8.0.jar`, et les 20 bibliothèques natives que l’inventaire monte à leur chemin réel, hors `/system-libs` (liste dans `ODB_RUNTIME_SLOTS` ; la plupart ne sont pas propres à LibreOffice, par exemple `libfbclient.so.2` (client Firebird), `libtommath.so.1`, `libtomcrypt.so.1`, `libargon2.so.1`, `libclucene-*` ou `libxmlsec1*`, empaquetées à part dans Debian) |
| Toujours l’hôte | 162 : 156 bibliothèques `/system-libs` lues dans `/usr/lib/x86_64-linux-gnu`, `python3.13` et sa bibliothèque standard, Java 21 et `/etc/java-21-openjdk`, `/etc/fonts`, chargeur ELF |

**Ce que l’hôte doit fournir** (vérifié dans le code) : les 162 entrées à ces chemins
exacts et sous ces noms de bibliothèque, dont ICU 76 (`libicuuc.so.76`), Abseil
`20240722`, Boost `1.83.0`, `/usr/bin/python3.13`, `/usr/lib/python3.13` et
`/usr/lib/jvm/java-21-openjdk-amd64` ; en plus de l’inventaire, `/usr/bin/bwrap`. Le dossier désigné ne
remplace que les 35 emplacements du milieu. Debian 13 amd64 est le **profil
qualifié** (`debian13-amd64-base25.2-v1`), celui sur lequel l’inventaire a été
établi. Un autre système portant les mêmes noms de bibliothèque passerait peut-être
l’essai d’intégration (hypothèse, non éprouvée), sans être qualifié pour autant.
Hors du harnais, c’est le produit lui-même qui exige Debian 13 : `installedRuntime`
(`src/backend/modules/imports/odb.ts`) lit `/etc/os-release` et répond, sur tout autre
hôte, `PLATFORM_UNSUPPORTED`. Constat du 17 octobre sur l’hôte Ubuntu de la session cloud
(`createOdbReader().status(true)`, composant `resources/odb` présent), avec le message
d’alors (« Le lecteur ODB est qualifié uniquement pour Debian 13 amd64. ») ; depuis
ODB-FINALISATION (2026-12-05), le message donne la conduite : ouvrir la base dans
LibreOffice Base, copier la table dans Calc, l’enregistrer en XLSX ou CSV, puis l’importer.

Les versions sont figées par famille, pas par build : LibreOffice `25.2.x`, HSQLDB
`1.8.0`, Firebird `4.0.x`, Python `3.13.x`, Java `21`, profil
`debian13-amd64-base25.2-v1`. Bubblewrap, en revanche, est figé à la version
`0.12.0` exacte. La découverte du produit exige que `/usr/bin/bwrap --version`
réponde `bubblewrap 0.12.0`, sinon elle rend `SANDBOX_UNAVAILABLE` (« Cette version
de Bubblewrap n’est pas qualifiée pour ODB. »). `buildOdbIsolationPlan` refuse aussi
toute autre version déclarée. Le harnais d’intégration, lui, déclare `0.12.0` sans
la sonder et emploie `/usr/bin/bwrap`. Versions observées à la qualification : voir
`CORR-ODB.md`.

Aucune empreinte de référence du runtime n’est épinglée : `fingerprintOdbRuntime` la
calcule avant et après chaque vérification ou lecture et compare seulement ces deux
valeurs (bornes : 30 000 entrées, 2 Gio, 512 Mio par fichier, propriétaire root ou
utilisateur courant, aucune écriture groupe/autres). Seuls la passerelle et les deux
témoins sont épinglés (annexe « empaquetage » ci-dessous, ancien `ODB_PACKAGING.md`). L’empreinte d’inventaire citée dans
`odb-isolation.ts` n’a pas pu être recalculée (méthode non consignée). Le dossier
employé en octobre (`cache/odb-prototype/product-runtime`, environnement Codex) n’est
ni dans le dépôt ni sur la machine cloud. `CORR-ODB.md` en consigne les versions de
Base (25.2.3.2), du pilote HSQLDB (1.8.0.10) et de Firebird (4.0.5), et seulement la
famille pour Python (3.13) et Java (21). La liste des paquets, les versions exactes
de Python, Java et Bubblewrap et les empreintes de ce dossier ne figurent nulle part
dans le dépôt : le dossier n’est pas reproductible tel quel.

**Licences** des composants tiers, installés séparément et jamais livrés (à confirmer
sur les fichiers `copyright` des paquets retenus) : LibreOffice et pyuno MPL-2.0 avec
des parties sous d’autres licences libres, OpenJDK GPL-2.0 avec exception Classpath,
Python PSF-2.0, Firebird IPL-1.0/IDPL-1.0, HSQLDB 1.8 licence de type BSD, Bubblewrap
LGPL-2.0+, ICU licence Unicode. Seuls les en-têtes de licence de LibreOffice, OpenJDK
et Bubblewrap ont été relus, sur leurs paquets Ubuntu 24.04 (même amont) ; Firebird et
HSQLDB ne l’ont pas été.

**Coût** : logiciels gratuits, sans abonnement. Ordre de grandeur (hypothèse, mesurée
sur les équivalents Ubuntu : LibreOffice 24.2, JDK complet) : 0,6 à 1 Go installés,
dont 245 Mo pour `/usr/lib/libreoffice` et 286 Mo pour le JDK (`du -sh`), plus
les archives `.deb` téléchargées. Chaque vérification ou lecture relit deux fois tout le runtime
pour son empreinte.

### Préparer (proposition, non exécutée)

Sur un poste Debian 13 amd64 à espaces de noms utilisateur réels, installer depuis
les dépôts Debian officiels LibreOffice Base, ses pilotes HSQLDB et Firebird, pyuno et
OpenJDK 21 (noms de paquets à confirmer sur le dépôt). Il faut aussi Bubblewrap
**`0.12.0-1~deb13u1`**, qui vient de l’archive de sécurité **`debian-security`**
(suite `trixie-security`, avis DSA-6472-1), et non de l’archive principale.

Cette version n’est connue que par une **source web**, non vérifiée sur l’archive,
dont l’accès est refusé dans la session : une recherche web du 17 octobre 2026, dont
les résultats résument les pages du Debian security tracker (accès direct refusé lui
aussi). D’après elle, « trixie (security) » porte `0.12.0-1~deb13u1`, correctif de
DSA-6472-1, et trixie `0.11.0-2+deb13u1`
([DSA-6472-1](https://security-tracker.debian.org/tracker/DSA-6472-1),
[paquet source bubblewrap](https://security-tracker.debian.org/tracker/source-package/bubblewrap)).

Au 17 octobre 2026, d’après cette source web, une préparation qui ne prendrait que
l’archive `debian`, y compris par `snapshot.debian.org/archive/debian/`, installerait
donc la 0.11. Debian reprend les correctifs de sécurité dans la version intermédiaire
suivante : un instantané de l’archive `debian` postérieur à cette reprise pourrait
porter la 0.12.0-1~deb13u1, d’où la date fixée pour chacune des deux archives. L’essai d’intégration
passerait quand même, puisque le harnais ne sonde pas la version. En revanche, la
découverte du produit répondrait `SANDBOX_UNAVAILABLE`, et le parcours nominal de
`tests/e2e/imports-odb.spec.ts` échouerait. Ces deux conséquences sont déduites du
code, non exécutées.

D’après `runtime.ts` (déduction, non exécutée), un emplacement absent du dossier
désigné est pris au même chemin de l’hôte. Un dossier ne contenant que
`usr/share/fonts` (polices réduites) suffirait donc. `/` désignerait l’installation
entière, au risque des bornes 2 Gio/30 000 entrées si `/usr/share/fonts` est
volumineux (chantier polices #7, branche non intégrée
`reprise/2026-10-14-odb-nonregression`). Une préparation reproductible demande encore
une date `snapshot.debian.org` pour chacune des deux archives (`debian` et
`debian-security`), la liste exacte des paquets et leurs SHA-256 (chaîne `InRelease`
signée puis `Packages`). Ce choix reste à faire et à consigner ; il n’a pas été fait
ici.

### Constat dans la session cloud des 16 et 17 octobre 2026 (vérifié)

Environnement : session Claude Code cloud, distincte de l’environnement d’octobre
décrit dans `CORR-ODB.md` (voir le deuxième point ci-dessous).

- Hôte Ubuntu 24.04.4 amd64 (glibc 2.39), pas Debian 13. LibreOffice installé 24.2.7,
  hors profil ; Python 3.13.12, OpenJDK 21.0.10, Bubblewrap 0.9.0.
- Un témoin Bubblewrap avec les options du profil (`--unshare-user/net/pid/ipc/uts`,
  `--disable-userns`, `--cap-drop ALL`) a réussi, en root et, le 17 octobre, sous un
  compte non privilégié (uid 65534, `bwrap` non setuid). Dans **cette** session, les
  espaces de noms ne bloquent pas. La phrase d’octobre de `CORR-ODB.md` (« espaces de
  noms utilisateur réels, indisponibles dans le sandbox cloud remappé ») vise un autre
  environnement, celui des travaux d’octobre (branches `codex/…`, environnement Codex
  d’après ces noms), où les exécutions qualifiées « utilisent l’escalade d’environnement
  autorisée ». Les deux constats ne se contredisent pas.
- Le produit répond `PLATFORM_UNSUPPORTED` sur cet hôte (exécuté le 17 octobre, voir
  plus haut).
- 48 des 162 emplacements pris sur l’hôte manquent (dont ICU 76 et Abseil 20240722),
  ainsi que 14 des 35 emplacements du dossier (moteur Firebird 4.0, 8 JAR, 5
  bibliothèques). Ces décomptes ont été recalculés le 17 octobre, à l’identique.
  Aucun runtime préparé n’existe sur la machine.
- `deb.debian.org`, `snapshot.debian.org` et `security.debian.org` sont refusés par
  la politique réseau de la session (CONNECT 403). Le 17 octobre,
  `security-tracker.debian.org`, `tracker.debian.org` et `sources.debian.org` l’étaient
  aussi. Aucun autre miroir n’a été tenté ; rien n’a été téléchargé ni installé.
- Disque : la relecture du 16 octobre a relevé 1,8 Go libres sur `/` ; le 17 octobre,
  on en relevait de 827 à 924 Mo (espace partagé avec d’autres chantiers). Le runtime
  estimé (0,6 à 1 Go installés, plus les `.deb`) ne tiendrait pas, ou de justesse,
  sous la borne de 1,2 Go que cite la relecture (borne non retrouvée dans le dépôt).
  Le refus réseau suffit toutefois à trancher.
- Conséquence : `tests/integration/imports-odb.test.ts` est ignoré en entier et
  `tests/unit/formats-matrix.test.ts` échoue sur la seule marque `formats:odb:import`
  « manquante » : 1 échec et 16 réussis, le 16 octobre sur `b863680e` comme le 17 sur
  `ea418367` (composants ONE et Access préparés, copiés de la copie de travail
  principale). L’exception de la matrice ne couvre que les plates-formes autres que Linux x64 ; ce
  comportement voulu n’est pas assoupli.

Recette Windows hébergée : sans objet. Le produit répond `PLATFORM_UNSUPPORTED` sous
Windows et la marque y est « non éprouvée sur cette plate-forme ». Un runtime n’y
changerait rien sans décision d’activer ODB sous Windows.

### Machines possibles pour produire la preuve

- **Un poste Debian 13 amd64** : celui du propriétaire ou une machine dédiée.
- **Une tâche Linux hébergée** qui lance les essais dans un conteneur Debian 13
  autorisé à créer des espaces de noms, paquets pris à des dates snapshot fixées. Il
  faut pour cela un nouveau workflow, hors de ce chantier ; les minutes Actions sont
  décomptées du forfait (dépôt privé).
- **La session cloud**, à deux conditions : que sa politique réseau ouvre les hôtes
  Debian, et que le harnais gagne un mode « racine complète » prenant les 203
  emplacements dans le dossier préparé. Même ainsi, elle produirait au mieux la marque
  de l’essai d’intégration, et seulement si les interpréteurs Debian 13 démarrent sur
  cet hôte : `verifyInterpreters` lance Python et Java du dossier hors confinement,
  donc avec le chargeur et la libc de l’hôte (glibc 2.39 ici), ce qui peut échouer
  (hypothèse, non essayée). Elle ne produirait jamais l’essai Electron réel, et ceci
  est vérifié par lecture : `prepareE2eInstallation`
  (`tests/fixtures/imports/odb/e2e-installation.ts`) copie le `/usr/bin/bwrap` de
  l’hôte (0.9.0 ici) et laisse `/etc/os-release` de l’hôte (Ubuntu). La découverte du
  produit y répondrait donc `PLATFORM_UNSUPPORTED`, puis `SANDBOX_UNAVAILABLE` si ce
  premier contrôle était franchi.

### Exigence de la preuve sur Linux x64 : décision prise (D-267, réponse 4)

**Depuis D-751**, `formats:odb:import` est prouvée par le lecteur de Project OS, sur tout poste : l'exception décrite ici a été
retirée de `formats-matrix.test.ts`. Le lecteur de Debian 13 reste éprouvé par la vérification « passerelle ODB » de chaque demande.

**Décision du propriétaire (D-267, réponse 4)** : « Oui, comme pour Access (Recommandé) » : sur un poste où le lecteur des
bases LibreOffice (.odb) n'est pas préparé, la preuve de l'import .odb peut être écartée, comme pour Access.

État vérifié : `OPTIONAL_COMPONENT_PROOFS` (`tests/unit/formats-matrix.test.ts`) écarte `formats:odb:import`, signalée à part
« non éprouvée sur ce poste » (jamais comptée comme preuve), quand `PROJECT_OS_ODB_TEST_RUNTIME` n'est pas posée
(`tests/fixtures/imports/odb/runtime.ts`), sauf si `PROJECT_OS_REQUIRE_ODB=1` (recette qui a préparé le lecteur) ; hors Linux x64
elle reste écartée. `FORMATS_PROOF_STRICT=1` supprime toujours l'exception. Seuls les essais lisent ces variables, jamais le
produit. Le commit `788e4917` avait retiré l'ancienne exception (profil Debian 13) en attendant cette décision.

La preuve réelle reste à produire sur une machine Debian 13 amd64 préparée (option C ci-dessous), qui pose
`PROJECT_OS_REQUIRE_ODB=1` ou `FORMATS_PROOF_STRICT=1`. Historique des options étudiées, pour mémoire :

- **A — strict (état actuel)** : la preuve reste exigée sur tout Linux x64. Avantage :
  aucune case « couverte » sans preuve sur la plate-forme visée, et rien à modifier.
  Inconvénient : tout poste ou toute session Linux sans runtime reste rouge sur
  `formats-matrix` pour une raison connue, ce qui peut masquer un autre échec de la
  même suite.
- **B — comme Access, avec une variable d’exigence** : sur Linux x64, la marque est
  écartée comme « non éprouvée sur ce poste » quand aucun runtime n’est désigné
  (`PROJECT_OS_ODB_TEST_RUNTIME` absent) et qu’aucune variable d’exigence n’est posée.
  Le nom de cette variable reste à choisir, par exemple `PROJECT_OS_REQUIRE_ODB=1` sur
  le modèle de `PROJECT_OS_REQUIRE_ACCESS=1` ; elle n’existe pas aujourd’hui. La preuve
  redevient exigée dès qu’un runtime est désigné ou que la variable est posée.
  `FORMATS_PROOF_STRICT=1` supprime toujours l’exception. L’absence est signalée à
  part et n’est jamais comptée comme preuve. Coût : modifier la table des exceptions
  et ses essais (fichier hors de ce chantier), puis `COMPOSANTS_FACULTATIFS.md`.
  Risque : la preuve n’est jamais produite si aucune machine ne pose la variable.
- **C — machine dédiée** : on garde la règle A et l’on produit la preuve sur une
  machine Debian 13 amd64 dédiée (poste ou conteneur hébergé, voir plus haut), qui
  rejoue la matrice, les essais d’intégration et l’essai Electron réels. Coût : la
  machine, la préparation épinglée et, pour une tâche hébergée, un workflow et des
  minutes Actions. Les autres postes Linux restent rouges.

**Recommandation** (proposition, à arbitrer par le propriétaire) : **B pour la règle,
C pour la preuve**. B reprend pour ODB le mécanisme déjà relu d’Access : l’absence
est signalée à part, jamais comptée, et le rouge de `formats-matrix` redevient
significatif sur un poste Linux non préparé. C reste indispensable pour que la case
soit réellement prouvée : la machine dédiée pose la variable d’exigence (ou
`FORMATS_PROOF_STRICT=1`) et rejoue la matrice et l’essai Electron. Si C n’est pas
retenu, A vaut mieux que B seul, qui laisserait la case « couverte » sans preuve
récente.

Une variante, hors des trois options données, consisterait à écarter la marque sur
tout hôte que le produit déclare non pris en charge (autre que Debian 13). Elle est
plus proche du produit ; un Debian 13 non préparé y resterait rouge, comme en A.

## Annexe — Distribution du composant ODB facultatif

Le paquet livre notre passerelle Python et deux petites bases synthétiques qui
servent à vérifier réellement la lecture HSQLDB et Firebird. Il ne livre aucun
runtime LibreOffice, UNO, Java, JAR, bibliothèque native, générateur de corpus ou
cache de téléchargement. Ces runtimes doivent être installés séparément sur un
poste correspondant au profil Linux Debian 13 amd64 qualifié. Les licences de ces
installations externes ne sont pas présentées comme celles de composants embarqués.
Les sources Project OS gardent la licence du projet, actuellement `UNLICENSED`.

### Inventaire fermé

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

### Provenance des ressources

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

### Contrôle du paquet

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

### Capacité et limites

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
