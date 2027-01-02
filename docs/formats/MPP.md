# Lecteur `.mpp` (Microsoft Project binaire) — revue de licence et état

Chantier IMP-MPP (UC-06), session du 2026-11-18, branche `claude/imp-mpp`. **Non intégré** au produit assemblé à cette
révision : l'orchestrateur intègre et vérifie.

Légende : **[C]** décision confirmée (source citée) ; **[V]** résultat vérifié dans cette session (commande citée) ;
**[H]** hypothèse ; **[P]** proposition ; **[O]** point ouvert.

## 1. Évaluation de la licence (étape 1, avant tout code)

### 1.1 Cadre

- [C] Produit sous licence propriétaire (D-16, D-29 ; R-09, R-25). Copyleft fort (GPL, AGPL) exclu des composants
  distribués sans décision explicite (`docs/DEPENDENCIES.md`, règle 2).
- [C] Fiche IMP-MPP (D-253) : MPXJ adoptable **seulement** comme composant séparé, non modifié, facultatif, lancé dans un
  processus à part, préparé sur le poste comme le lecteur Access ; doute juridique restant → arrêt et question au
  propriétaire.
- [C] Inventaire du 2026-10-05 (`git show 934b5fc74:docs/chantiers/controle/analyse-2026-10-05-inventaire-bibliotheques.md`, l. 58 et 95) :
  MPXJ sous LGPL-2.1, « au propriétaire (LGPL et machine Java à distribuer) ».

### 1.2 MPXJ et ses dépendances (constat)

[V] Version retenue : **MPXJ 16.11.0** (Maven Central `net.sf.mpxj:mpxj`, publiée le 2026-11-02 ; `maven-metadata.xml`
lu). Licence déclarée par le POM : « GNU Lesser General Public License v2.1 or later » ; `LICENSE` du dépôt au tag
`v16.11.0` (révision `748796d78b689712911c62535947ad970cf20ac0`) : texte LGPL 2.1, SHA-256
`20c17d8b8c48a600800dfd14f95d5cb9ff47066a9641ddeab48dc54aec96e331` ; en-têtes des sources (`mpxj-16.11.0-sources.jar`) :
« version 2.1 of the License, or (at your option) any later version », © Packwood Software.

[V] Arbre complet des dépendances (`mvn dependency:tree`, licences lues dans les POM et leurs parents) :

| Dépendance | Version | Licence | Retenue |
|---|---|---|---|
| Apache POI | 5.5.1 | Apache-2.0 | oui (fichiers composés OLE) |
| commons-codec, commons-collections4, commons-math3, commons-io | 1.20.0, 4.5.0, 3.6.1, 2.21.0 | Apache-2.0 | oui (dépendances de POI) |
| SparseBitSet | 1.3 | Apache-2.0 | oui (dépendance de POI) |
| log4j-api | 2.24.3 | Apache-2.0 | oui (API seule, sans moteur de journalisation) |
| rtfparserkit | 1.16.0 | Apache-2.0 | oui (notes RTF des tâches : sans elle, `NoClassDefFoundError` constaté sur `mpp14task.mpp` et `sample98.mpp`) |
| sqlite-jdbc | 3.51.2.0 | Apache-2.0 | non (autres formats) |
| jgoodies-binding, jgoodies-common | 2.13.0, 1.8.1 | BSD | non (explorateur graphique) |
| jakarta.xml.bind-api, jakarta.activation, jaxb-runtime, jaxb-core, txw2, istack-commons-runtime | 3.0.x, 2.0.1, 4.0.1 | EDL-1.0 (BSD-3) | non (formats XML) |
| jackcess, commons-lang3, commons-logging | 4.0.10, 3.18.0, 1.2 | Apache-2.0 | non (autres formats) |
| jsoup | 1.23.2 | MIT | non |
| jackson-core, jackson-databind, jackson-annotations | 2.22.x | Apache-2.0 | non |

Aucune dépendance sous GPL ou AGPL. Seul MPXJ est sous copyleft faible (LGPL).

### 1.3 Analyse

- [V] **Mode retenu** : le composant est **préparé sur le poste** (`npm run prepare:mpp` télécharge les JAR officiels
  épinglés par SHA-256) dans `build/mpp`, comme le lecteur Access. Le dépôt ne contient aucun binaire de MPXJ ;
  `electron-builder.yml` (non attribué à IMP-MPP) n'est **pas** modifié : l'installateur ne contient pas ce composant.
- [H] Dans ce mode, Project OS ne **distribue** pas MPXJ : les obligations de la LGPL qui naissent de la distribution
  (§ 4 à 6) ne s'appliquent pas au produit. Le produit et MPXJ ne sont pas liés : le produit lance un processus Java
  séparé et lit un fichier JSON ; seule la passerelle (`ProjectOsMpp.java`, écrite dans `scripts/prepare-mpp.mjs`,
  source livrée à côté dans `build/mpp/src/`) emploie les classes de MPXJ, sans les modifier.
- [P] Précautions déjà prises pour une distribution éventuelle : JAR officiel non modifié ; source
  correspondante de MPXJ (`sources/mpxj-16.11.0-sources.jar`, SHA-256 épinglé) ; texte LGPL, texte Apache-2.0 et
  avis de POI (`LICENSE-LGPL-2.1.txt`, `LICENSE-APACHE-2.0-POI.txt`, `NOTICE-POI.txt`) et `THIRD_PARTY_NOTICES.txt` dans
  le composant.
- [V] **Remplaçabilité non assurée** (relance 1, constat I1 ; **dépassé par D-341**, voir [D] ci-dessous) : le lecteur fige dans son code les empreintes SHA-256 des
  neuf JAR (`MPP_LIBRARY_HASHES`, `src/backend/modules/imports/mpp.ts`) et refuse tout composant dont une empreinte
  diffère ; un JAR de MPXJ **modifié** par l'utilisateur est donc refusé (« L’empreinte du lecteur .mpp ne correspond pas à
  son manifeste »). Ce contrôle protège le poste contre un composant altéré, mais il **empêche la remplaçabilité** que la
  LGPL 2.1 § 6 exige de qui distribue la bibliothèque (pouvoir faire tourner l'œuvre avec une version modifiée de la
  bibliothèque). Sans conséquence dans le mode retenu (aucune distribution) ; **en cas de livraison**, il faudrait un
  moyen documenté d'employer un MPXJ modifié (par exemple un composant désigné par l'utilisateur, hors empreintes
  figées), à arbitrer avec la sécurité du composant : point ajouté à la question IMP-MPP-Q1. L'avis de tiers du composant
  (`THIRD_PARTY_NOTICES.txt`) ne prétend plus que le JAR « peut être remplacé ».
- [O] **Doute juridique restant, limité à la diffusion dans l'installateur** : livrer MPXJ dans `resources/mpp`
  ferait de Project OS un distributeur d'une bibliothèque LGPL. La LGPL 2.1 § 6 demande alors notamment que les
  conditions de l'« œuvre qui utilise la bibliothèque » permettent sa modification pour usage propre et
  l'**ingénierie inverse** pour déboguer ces modifications ; il reste à dire si cette œuvre est la seule passerelle
  (processus séparé, échange par fichiers) ou le produit entier, et comment l'articuler avec la licence propriétaire
  (D-29). Question au propriétaire (fiche, « Questions au propriétaire », IMP-MPP-Q1). **En conséquence, l'étape 2 a été
  conduite dans le seul mode « préparé sur le poste »**, qui ne porte pas ce doute.
- [D] **Réponse du propriétaire (2026-12-15, D-341)** : livrer le lecteur dans l'installateur Windows avec remplacement
  possible. Un `mpxj.jar` déposé dans `<réglages du poste>/composants/mpp/` remplace le MPXJ livré (l'empreinte de ce seul
  fichier n'est pas figée ; chaque lecture qui l'emploie est notée avec son empreinte au journal technique ; les autres
  bibliothèques restent figées, la passerelle contrôlée par son manifeste) ; la source de MPXJ, celle de
  la passerelle et `REMPLACER-MPXJ.txt` sont livrées dans `resources/mpp`. Reste ouvert pour le propriétaire : la clause
  de sa licence (D-29) qui autorise modification et ingénierie inverse pour déboguer.

## 2. Architecture (étape 2)

| Élément | Fichier | Rôle |
|---|---|---|
| Préparation | `scripts/prepare-mpp.mjs` (`npm run prepare:mpp`) | JDK 21 exigé ; 9 JAR officiels épinglés (Maven Central), source de MPXJ, texte LGPL (dépôt MPXJ, révision épinglée) ; compilation de la passerelle ; témoin réel ; remplacement atomique de `build/mpp`. `--echantillons` : fichiers d'essai dans `build/mpp-echantillons` |
| Passerelle Java | source dans `scripts/prepare-mpp.mjs`, compilée en `project-os-mpp.jar` | `probe` et `read` ; protection par mot de passe **respectée** (`setRespectPasswordProtection(true)`) ; formats MPP8, MPP9, MPP12, MPP14 seulement ; sortie bornée (5 001 lignes par table demandées, résultat de 64 Mio en octets UTF-8, la même borne que le lecteur Node, notes coupées au-delà de 100 001 caractères) |
| Lecteur (processus principal) | `src/backend/modules/imports/mpp.ts` | composant cherché dans `build/mpp` ; application installée : `resources/mpp` n'est jamais livré (Q1), refus « le lecteur des fichiers .mpp n’est pas fourni avec cette installation ; enregistrez le planning en XML depuis Microsoft Project » (`MPP_NOT_SHIPPED`), avant même la recherche de Java ; manifeste et 9 empreintes figées dans le code ; copies privées en lecture seule dans un dossier de travail retiré ; Java 21 vérifié ; JVM 256 Mio, 60 s ; aucune variable d'environnement d'essai lue (les essais passent `MppReaderOptions`) |
| Enveloppe et table | `src/core/imports/mpp.ts` | schéma strict (zod) du résultat ; refus traduits (textes de Project OS, jamais ceux du composant) ; table des tâches **reprise** du XML de projet (`mspdiTaskTable`) plus « Types des liens » et « Décalages des liens » |
| Assistant d'import | `src/backend/modules/imports/service.ts` (passage borné, branche `.mpp`) | lecture asynchrone avant l'analyse, rangée par appel ; même empreinte, mêmes contrôles, mêmes lots que `.xml` et `.mpx` |
| Déclaration | `src/core/imports/formats-extra.ts` | case `mpp` (import, aperçu) : partiel, lecteur facultatif |

Refus clairs (code de `PosError.details.reason` entre parenthèses) : composant absent ou incomplet, Java absent ou
inférieur à 21 (`UNSUPPORTED`, avec la conduite « enregistrez en XML de projet ») ; fichier protégé
(`PASSWORD_PROTECTED`) ; version inconnue (`UNKNOWN_VERSION`) ; fichier qui n'est pas un `.mpp` (`NOT_MPP`) ; trop
volumineux (`TOO_LARGE`) ; mémoire (`MEMORY`) ; autre échec (`READ_FAILED`) ; résultat incohérent (`PROTOCOL_INVALID`).

## 3. Fichiers d'essai

- [V] Données synthétiques écrites pour les essais : `tests/fixtures/imports/mpp/resultat-synthetique.json` (résultat de
  passerelle fictif, aucune donnée réelle).
- [V] Fichiers `.mpp` réels : dépôt MPXJ, révision `748796d7…`, `junit/data/` — `mpp9relations.mpp`, `mpp12relations.mpp`,
  `mpp14relations.mpp`, `legacy/sample98.mpp`, `password-protected-mpp9.mpp` ; SHA-256 dans `MPP_SAMPLES`
  (`scripts/prepare-mpp.mjs`). **Non versionnés** : téléchargés par `npm run prepare:mpp -- --echantillons` dans
  `build/mpp-echantillons`, jamais livrés.
- [V] Propriétés lues dans les fichiers (flux OLE `SummaryInformation`/`DocumentSummaryInformation`, lecteur POI) :
  auteur « Wade Golden », derniers auteurs « Wade Golden », « Jon Iles », « Davis Langdon », société « Steelray
  Software » (fichiers `*relations*`) ; ce sont des **données réelles** (noms de contributeurs et d'une société), comme
  pour les fichiers de libvisio (R-44, R-45). `mpp9resource.mpp` (ressources et adresse électronique réelles) a été
  écarté. Les fichiers du dépôt MPXJ n'ont pas de licence propre : licence du projet (LGPL) [H].
- [O] Versionner ces fichiers sous `tests/fixtures/imports/mpp/` (conditions R-44) relève du propriétaire
  (IMP-MPP-Q2).

## 4. Vérifications de cette session

- [V] Aucun envoi réseau : `strace -f -e trace=connect,sendto,sendmsg,bind` pendant trois lectures → aucune connexion
  hors socket local `nscd` ; les trois sockets `AF_INET` créés au démarrage sont ceux de la JVM, identiques pour un
  programme vide ; lecture réussie dans un espace réseau vide (`unshare -rn`).
- [V] Formats lus : MPP8 (Project 98), MPP9, MPP12, MPP14 ; refusés : protégé par mot de passe (deux fichiers,
  `password-protected-mpp9.mpp` et `legacy/readpassword9.mpp`), signature forgée `MSProject.MPPX`, faux `.mpp`.
  `legacy/writepassword9.mpp` (mot de passe d'écriture seulement) est lu : il ne protège pas la lecture.
- [V] Essais : voir le journal de la fiche (`git show 934b5fc74:docs/chantiers/IMP-MPP-PROJECT.md`).

## 5. Limites

- Depuis D-1525 et D-1526, la passerelle rend aussi, par tâche, ses affectations (`assignments` : ressource, unités, travail) et
  ses périodes travaillées (`worked`, seulement si la tâche est interrompue). Ces deux champs sont facultatifs dans l'enveloppe : un
  composant préparé avant se lit toujours, sans ces informations. `npm run prepare:mpp` est à refaire avant l'installateur.
  Échantillons ajoutés, épinglés de même et jamais versionnés : `mpp14splittask.mpp`, `mpp14resource.mpp`.
- Non importés : calendriers, coûts, références de base, champs personnalisés, sous-projets, profils des affectations. Prédécesseurs, types et décalages importés comme texte, pas comme liens.
- Durées en heures converties par MPXJ selon les heures par jour du projet (ce que Microsoft Project écrit en XML) ;
  décalages gardés dans leur unité (« +1 j », « +2,5 j écoulés »).
- Recette Linux seulement, sur fichiers d'essai du projet MPXJ ; ni Microsoft Project ni Windows qualifiés ; fichiers
  au-delà de Project 2019 non éprouvés (le format MPP14 est celui annoncé par MPXJ jusqu'à Project 2021) [H].
- Format déclaré `mspdi` dans `ImportSource.format` en attendant la valeur `mpp` du contrat (demande IMP-MPP-1).
- Dossier de travail resté (copie du planning, si sa suppression échoue) : signalé seulement au journal du poste
  (`console.error`, `src/backend/modules/imports/service.ts`, `prepareMpp`), **pas à l'écran** ; la remontée à
  l'utilisateur demande un champ d'avertissement dans le résultat de l'aperçu, donc le contrat des imports : liée à
  la demande IMP-MPP-1 (relance 1, constat I4).
