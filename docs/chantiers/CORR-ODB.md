# Correction ODB — import de tables embarquées Linux

- **Branche** : `codex/corrections-odb-linux`
- **UC** : UC-06
- **État** : actif
- **Mission** : FONC-002, adaptateur facultatif Linux Debian 13 qualifié, Base/UNO déjà installé séparément, bwrap obligatoire ; aucun repli non confiné ni activation Windows.
- **Intégration locale** : Lecteur ODB partiel F2 Debian 13 amd64 intégrés dans 88be8801 le 13 octobre 2026 ; qualification composée favorable, preuves/QUALIFICATION_COMPOSEE.json et revue-moment-c-qualification-composee.md (dossier corrections-project-os-2026-10-12). Chantier actif, relançable ; limites ONE/XLSB/Windows et ODB partiel maintenues.
- **Note d'état (2026-12-05, D-282)** : accord A/B du 13 octobre ; les restes (documents à jour, conduite hors Debian 13, essais réels préparés) sont repris par le chantier ODB-FINALISATION (`docs/chantiers/ODB-FINALISATION.md`). La preuve réelle sur Debian 13 attend la question ouverte P1 du propriétaire ; rien n'est dit « répondu » pour ce volet.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/odb.ts`
- `src/core/imports/odb.ts`
- `scripts/odb/**`
- `resources/odb/**`
- `tests/unit/imports-odb.test.ts`
- `tests/integration/imports-odb.test.ts`
- `tests/e2e/imports-odb.spec.ts`
- `tests/fixtures/imports/odb/**`
- `docs/formats/ODB.md`
- `docs/chantiers/CORR-ODB.md`

## Coordination et préconditions

13 octobre 2026 (Europe/Paris) — Proposition précise dans le dossier de preuves,
`proposition-odb-linux-attribution-ab.md`, revue A/B demandée avant code. ODB
est réalisé par la session correction_audio dans un clone distinct après feu vert.
Aucune archive Debian, LibreOffice, JRE ou bibliothèque tierce redistribuée.
Le générateur, le corpus et les sondes permissives restent exclus du produit.
Deux témoins fictifs de capacité distincts sont livrés avec la passerelle et leur
manifeste ; le paquet ne contient aucun runtime tiers.

COORD conserve les contrats API, le statut d’accès, l’intégration service/index/écran,
les déclarations de formats, la préparation et l’empaquetage. Ces derniers chemins
attendent la livraison et la levée du défaut NULL Access ; aucun éditeur concurrent.
Les règles de cellules/table typée sont extraites une fois par COORD, agent DATA
en mission bornée après sa reprise NULL : `src/core/imports/typed-table.ts` et
`src/core/imports/access.ts`. Les noms Access restent compatibles.

COORD confie sa sous-tâche de profil Linux à la session correction_identite :
`src/backend/util/odb-isolation.ts` et `tests/unit/odb-isolation.test.ts` seulement.
Le plan est pur, expose des types explicites au lecteur ODB et retourne des options
pour le seul `runExternal` existant ; aucun timer, kill ou interpréteur concurrent.
Le module et le lecteur conviennent ensemble des ports avant code.

Refuser macros, connexions externes, tables/vues/expressions non qualifiées avant
lecture sous confinement. Résultat typé strict, mémoire/durée/descendants bornés,
pertes signalées avant simulation, permissions après attente, empreinte/provenance,
transaction et annulation existantes. Revue et vrais contrôles positifs obligatoires.

13 octobre 2026 — Besoin commun supplémentaire COORD : util/zip.ts expose
les deux champs existants du répertoire central madeBy/externalAttributes
dans ZipEntry ; aucun nouveau parseur ni extraction. Test existant unit/zip.test.ts
complété pour lire les attributs Unix d’un lien dans une archive réellement
construite. Le refus propre ODB reste dans son précontrôle. Aucun autre chantier
ne modifie ces deux chemins pendant cette adaptation. Revue A/B complémentaire.

13 octobre 2026 — COORD extrait la lecture FD bornée vers util/bounded-file.ts
et conserve l’alias backend/imports/access.ts ; constante 64 Mio commune et alias
TypedImportCell dans core/imports/typed-table.ts/access.ts. Comportement Access
conservé ; utilitaire commun utilisé par le raccord service ODB, pas de duplication.

13 octobre — COORD adapte le helper partagé `src/backend/util/bounded-file.ts`
et ajoute `tests/unit/bounded-file.test.ts` : options noFollow/checkMtime explicites,
défauts Access inchangés, ODB impose les deux pour ses fichiers privés/runtime.
Avis A/B favorable avant édition ; empreintes et copies privées toujours requises.

13 octobre — COORD reprend tests/unit/formats-tiers.test.ts : autoriser
uniquement les deux sources ODB fermées, avec filtres et destinations exacts ;
aucune exception aux exclusions de corpus, empreintes ou fichiers additionnels.
## Livraison locale et recette (13 octobre 2026)

Accord A/B fermé reçu avant code (`accord-odb-runtime-bridge-v1.md`, revue des ports).
Sous-commit ressources propres : `42e185bf` ; passerelle SHA256
`8176b96f1090f09ebc5c53aab323376ca5ad3ad008ce99eb7e3f6e5a7c1aac68`.
DATA/COORD assurent séparément leur empaquetage et les octets LF.

Le lecteur utilise le plan pur IDENTITE et son seul inventaire 203 slots, le runner
commun, le lecteur FD commun avec `noFollow/checkMtime`, les parseurs ZIP/XML et la
table typée commune. Aucun fichier service/index/UI/plan n’a été modifié par AUDIO.
Les contrats, l’intégration COORD, l’extraction DATA et les deux fichiers du plan
ont été consommés par commits distincts avant les essais.

Les versions réelles observées sont Base 25.2.3.2, HSQLDB 1.8.0 (métadonnée du
pilote 1.8.0.10), Firebird 4.0.5, Python 3.13 et Java 21. La pré-revue indépendante
a demandé de fermer les versions moteurs/interpréteurs avant `available` : sondes
Python/Java fixes sans document via `runExternal`, env vide et bornes 5 s/1 Kio,
plus formes moteurs strictes. Les tests négatifs de versions futures sont
explicitement synthétiques ; aucune installation HSQLDB 2/Firebird 5 n’est prétendue.

Preuves externes dans `corrections-project-os-2026-10-12/preuves` :

- `odb-product-final-real-v3-1` : **25/25** cas réels, lecteurs, quotas, CPU, mémoire
  virtuelle, réseau, descendants, Java SQL/macros avec contrôles positifs, tables
  externes réelles, types et API (transaction/provenance/annulation).
- `odb-product-e2e-4` : **2/2** Electron, import/annulation et refus sans vrai bwrap
  intérieur. Le montage extérieur est une installation de recette, réseau partagé
  et alias hôte exposé à Electron ; il ne fournit pas la sécurité du lecteur.
- `odb-product-final-checks-v3-2` : Node/Web, frontières et **83/83** tests unitaires
  avec l’empreinte runtime cadrée (type/longueur, témoin de collision structurelle).
- `odb-product-final-hash-api-v3-2` : les deux imports/annulations réels après ce
  cadrage d’empreinte ; marque `formats:odb:import` sur les cas API nominaux.
- `odb-product-overlaps-2` : contrôle statique ciblé ODB, « aucun chevauchement
  trouvé ». Le premier appel conservé utilisait le mauvais identifiant CORR-ODB.

Les essais intermédiaires rouges sont conservés : placeholders du runtime de
recette (ELF/stdlib), métadonnées HSQLDB de vues, métadonnée Base Type=simple,
attente FORBIDDEN remplacée par le refus plus précoce et exact CONFLICT lorsque le
compte change, puis chemins/propriétaires/symlinks de la recette Electron. Aucun
refus de sécurité n’a été désactivé pour les verdir. La recette nécessite des
espaces de noms utilisateur réels, indisponibles dans le sandbox cloud remappé ;
les exécutions qualifiées utilisent l’escalade d’environnement autorisée.

Pour l’assemblage : dépendances corrigées `runtime-deps-v3/node_modules`, variable
de test `PROJECT_OS_ODB_TEST_RUNTIME` vers `cache/odb-prototype/product-runtime`.
Aucune autre variable produit, installation système ou modification globale de HOME.
Windows non qualifié et volontairement indisponible. Revue C et vérification globale
sur l’assemblage COORD restent les préconditions d’intégration finale.

Clôture de la réserve de versions : `odb-product-final-versions-v3-3` donne
**98/98** tests unitaires communs/ODB, typage Node/Web et frontières verts ;
`odb-product-final-versions-real-3` donne **3/3** statut et imports/annulations
réels (22 cas filtrés, distincts de la campagne complète 25/25). Les probes
négatives synthétiques ont ensuite été renforcées pour prouver qu’elles atteignent
bien chaque moteur, puis rejouées avec succès (`odb-product-final-unit-v3-4`).
Le nouveau typage après raccord du bouton COORD est vert (`final-types-4`).
La recette du réessai tient compte du libellé accessible qui devient
« Vérification du lecteur ODB… » pendant le chargement ; elle exige toujours
l’état désactivé pendant la vraie sonde, puis activé à sa fin.

13 octobre — Déclaration COORD F2 avec badge partiel : Linux Debian 13 amd64
et lecteur facultatif sont affichés dans la case principale. Aucun badge de
compatibilité Windows ; preuve réelle formats:odb:import obligatoire dans
la matrice. Revue A/B favorable, tests de coordination et écran conservés.

13 octobre — Complément FD COORD relu A/B : O_NONBLOCK avant fstat évite
un blocage FIFO lors du remplacement concurrent d’un fichier ordinaire.
Un enfant sans ce drapeau établit le témoin de blocage, puis le vrai helper
refuse rapidement le FIFO avec UNSUPPORTED. Fichiers ordinaires, symlinks
par défaut Access et contrôles mtime restent inchangés.

16 octobre 2026 — Chantier `preuve-odb` (FMT ODB, repris par COORD ; inscrit le même
jour au registre, liste « Chantiers parallèles lancés le 2026-10-16 au soir »,
`0d2adca4`, sans ligne propre dans les tableaux de fonctions) : préparer le composant
d’essai pour lever le seul échec Linux de `formats-matrix`, la marque réelle
`formats:odb:import`. **Non réalisable dans la session cloud**. L’hôte est un
Ubuntu 24.04.4, hors du profil qualifié Debian 13. `deb.debian.org`, `snapshot.debian.org` et
`security.debian.org` sont refusés par la politique réseau (CONNECT 403). Aucun
runtime n’est préparé sur la machine, où manquent 48 des 162 emplacements que le
harnais prend sur l’hôte.

Bubblewrap 0.9.0 crée bien, dans cette session, les espaces de noms du profil
(témoin réussi). La phrase du 13 octobre ci-dessus (« sandbox cloud remappé ») vise
un autre environnement, celui des branches `codex/…`.

Rien n’a été téléchargé ni installé. Aucun script de préparation n’est livré, faute
de pouvoir épingler puis exécuter les paquets. Produit, harnais, essais et
`formats-matrix` sont inchangés. Rejoué ici : `tests/unit/formats-matrix.test.ts`
1 échec, 16 réussis, seule marque manquante `formats:odb:import` ;
`tests/integration/imports-odb.test.ts` ignoré en entier.

La nature exacte du composant (6 emplacements synthétiques, 35 du dossier désigné,
162 de l’hôte), l’absence d’empreinte de référence, les licences, le coût et les
voies possibles sont décrits dans `docs/formats/ODB.md`, « Composant d’essai ». Le
dossier `cache/odb-prototype/product-runtime` d’octobre n’est pas reproductible depuis
le dépôt : seules les versions de Base, du pilote HSQLDB et de Firebird y sont
consignées (ci-dessus), avec la seule famille de Python et de Java.

17 octobre 2026 — Suites de la relecture de `preuve-odb` (documentation seule) :

- Bubblewrap `0.12.0`, exigé par le produit, ne vient pour Debian 13 que de l’archive
  `debian-security` : version `0.12.0-1~deb13u1`, avis DSA-6472-1. Cette information
  vient d’une recherche web qui résume les pages du Debian security tracker ;
  l’archive elle-même n’a pas été vérifiée, son accès étant refusé.
- La voie « session cloud + racine complète » ne donnerait pas l’essai Electron réel.
- Le témoin des espaces de noms réussit aussi sous un compte non privilégié
  (uid 65534).
- Sur cet hôte, le produit répond lui-même `PLATFORM_UNSUPPORTED` (contrôle de
  `/etc/os-release`), constaté en exécution.
- `formats-matrix`, rejoué sur `c1ceb05e`, donne le même résultat : 1 échec,
  16 réussis.

Restent à décider (COORD/propriétaire) :

- la machine de preuve Linux : poste Debian 13, ou tâche hébergée en conteneur
  Debian 13 ;
- les dates snapshot des archives `debian` et `debian-security`, et la liste
  épinglée des paquets ;
- l’exigence de la preuve sur un Linux x64 sans runtime. Trois options sont
  présentées : A strict, B comme Access avec une variable d’exigence, C machine
  dédiée. La recommandation est B pour la règle et C pour la preuve, sans rien
  changer à l’essai à ce stade (`ODB.md`, « Exigence de la preuve sur Linux x64 »).
