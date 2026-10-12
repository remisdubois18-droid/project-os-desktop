# Tables ODB embarquées

L’import ODB est facultatif. Le profil initial est **Linux Debian 13 amd64,
LibreOffice Base 25.2, Python 3.13/pyuno, Java 21, HSQLDB 1.8 et Firebird 4.0,
Bubblewrap 0.12.0**. Les composants doivent être installés séparément par
l’administrateur du poste depuis leurs sources officielles. Project OS ne livre
aucun paquet Debian, LibreOffice, JRE, JAR ou pilote natif. Windows et macOS
retournent `PLATFORM_UNSUPPORTED` ; aucune recette Windows n’est revendiquée.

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
