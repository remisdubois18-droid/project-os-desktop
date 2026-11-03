# Correction DATA — Intégrité et récupération

- **Branche** : `codex/corrections-access`
- **UC** : UC-02, UC-03, UC-06, UC-16, UC-27
- **État** : actif, moment A du 12 octobre 2026
- **Mission** : corriger ARCH-001, ARCH-002, ARCH-003, ARCH-004 du registre d’audit indépendant, demande explicite du propriétaire après audit.
- **Intégration locale** : Correctifs d’intégrité et import Access MDB/ACCDB intégrés dans 88be8801 le 13 octobre 2026 ; qualification composée favorable, preuves/QUALIFICATION_COMPOSEE.json et revue-moment-c-qualification-composee.md (dossier corrections-project-os-2026-10-12). Chantier actif, relançable ; limites ONE/XLSB/Windows et ODB partiel maintenues.

## Fichiers attribués (seuls modifiables)

- `src/backend/workspace/session.ts` (uniquement hors de l'ajout du crochet `itemTransitionHooks`, passage accordé à SCR-A2b le 2026-10-25)
- `src/backend/workspace/manager.ts` (uniquement hors de l'ajout du crochet `itemTransitionHooks`, passage accordé à SCR-A2b le 2026-10-25)
- `src/backend/workspace/lock.ts`
- `src/backend/workspace/integrity.ts`
- `src/backend/util/json.ts`
- `src/backend/modules/core/items.ts` (uniquement hors de l'appel à `checkTransition` de `items.transition`, passage accordé à SCR-A1 le 2026-10-25)
- `tests/unit/workspace-lock.test.ts`
- `tests/integration/workspace-lock.test.ts`
- `tests/unit/audit-data*.test.ts`
- `tests/integration/audit-data*.test.ts`
- `src/backend/modules/backup/archive.ts`
- `src/backend/modules/backup/index.ts`
- `src/backend/modules/backup/integrity.ts`
- `docs/chantiers/CORR-DATA.md`

- `src/backend/modules/imports/access.ts`
- `src/backend/modules/imports/service.ts`
- `src/backend/modules/imports/index.ts`
- `src/core/imports/access.ts`
- `src/renderer/features/imports/ImportWizard.tsx`
- `src/renderer/features/imports/imports.css`
- `scripts/access/ProjectOsAccess.java`
- `scripts/access/GenerateAccessCorpus.java`
- `tests/unit/imports-access.test.ts`
- `tests/integration/imports-access.test.ts`
- `tests/fixtures/imports/access/**`
- `tests/e2e/imports-access.spec.ts`

## Contrats et limites

Réutiliser les services et protections existants. La coordination conserve les contrats publics `src/core/contracts/**`, `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts`, main/preload et dépendances. Proposer toute évolution de port avant de modifier ses appelants. Aucun accès aux profils personnels, aucune publication ; les sources et preuves de l’audit initial restent immuables.

## Validation

Reproductions indépendantes du dossier d’audit, cas nominaux témoins et tests ciblés de non-régression ; typage puis campagne de l’assemblage par la coordination. Pas de suppression d’assertion ou de protection. Les essais Windows matériels restent distincts.

## Journal

2026-10-12 — Attribution proposée avant code. Sources antérieures : révision 6d2fb072 ; aucune autre branche applicative concurrente hors ascendance identifiée par la revue indépendante.

2026-10-12 — Lancement autorisé après revue indépendante : aucun chevauchement trouvé ; attribution statique vérifiée. Les corrections ne sont pas encore intégrées ni validées.

2026-10-12 — Élargissement approuvé par coordination après revue indépendante : adaptation des deux tests historiques workspace-lock au protocole atomique et au refus conservateur des verrous incomplets.

2026-10-16 — Adaptation bornée hors de la branche DATA, pour la recette Windows : `src/backend/workspace/lock.ts` (contrôle `refuseFileReplacement`) et `tests/unit/audit-data-lock.test.ts` modifiés par COORD sur `claude/cool-curie-c6snmd` (`f35fe8e4`), après relecture indépendante favorable ; aucune autre branche non intégrée ne modifiait `lock.ts` d’après cette relecture. Logique de reprise, de nonce, de génération et de libération inchangée. Réserve Windows consignée sous ARCH-003 ci-dessous. Inscription de cette adaptation au registre des responsabilités à faire par COORD à l’intégration (registre hors du périmètre de cette note).

## Livraison locale du 12 octobre 2026 — corrigé sur branche

- ARCH-001 : `foreign_key_check` et contrôle JSON du noyau avant ouverture ; fichiers locaux conservés vérifiés (versions documentaires, modèles, audio non purgé, sources d’import conservées, archives d’extension). Création, inspection, restauration et liste des sauvegardes automatiques ne déclarent plus intègre un ensemble dont les références ou empreintes sont incohérentes. L’archive et les données originales restent intactes ; diagnostic de copie pour récupération, sans prétendre produire une sauvegarde partielle validée. Les contenus distants matérialisés à la demande et audio déjà purgé ne deviennent pas obligatoires.
- ARCH-002 : le COMMIT et ses compteurs de capture sont séparés des notifications ; chaque écouteur de session est isolé. Un écouteur fautif ne déclenche plus la compensation documentaire ni un faux échec de transaction. La coordination complète l’isolation des écouteurs de BackendApp dans son propre fichier.
- ARCH-003 : répertoire de verrou déjà rempli publié par renommage atomique, nonce unique et retrait du seul fichier de cette génération, puis `rmdir` non récursif. Verrou incomplet conservé ; même PID vivant refusé ; anciennes générations fichiers reconnues. Tests historiques adaptés sans retirer leurs cas de reprise distante et de processus vivant.
  - **Réserve Windows (ajoutée le 16 octobre 2026, correctif `f35fe8e4`)** : sous Windows, la publication par renommage n’arbitre pas seule face à un verrou **fichier**. libuv renomme par `MoveFileExW(MOVEFILE_REPLACE_EXISTING)`, qui remplace un fichier ordinaire par un répertoire là où POSIX répond `ENOTDIR`. *Déduit* du code de libuv 1.52.1 (`fs__rename`) et des cinq échecs *observés* sur windows-2022 le 15 octobre 2026 (un verrou fichier ancien ou illisible n’était plus refusé) ; le remplacement lui-même n’a pas été observé directement. Un contrôle explicite (`refuseFileReplacement` : `lstat` juste avant chaque renommage, rendu sous la forme `ENOTDIR`) doit rétablir sur toutes les plates-formes le refus `legacyLock` et le refus « incomplet ou illisible » (vérifié sous Linux et sous émulation de `MoveFileExW` ; à rejouer sous Windows). **Fenêtre résiduelle** : un ancien binaire lancé au même instant, qui créerait son fichier (`wx`) entre ce contrôle et le renommage, serait encore écrasé ; Node n’offre pas de renommage de répertoire sans remplacement. Sous Windows, l’exclusion face aux anciennes versions n’est donc garantie qu’**au mieux** ; sous POSIX, `rename(2)` reste l’arbitre atomique. La relecture indépendante a mesuré cette fenêtre sous émulation Linux non atomique seulement, pas sous Windows. Restent à faire : rejouer sous Windows les cinq essais en échec et les nouveaux essais de `tests/unit/audit-data-lock.test.ts`. Décision du propriétaire ouverte : accepter cette fenêtre, ou retirer sous Windows la compatibilité avec les verrous fichiers des anciennes versions (par exemple par une migration imposée à l’installation).
- ARCH-004 : `parseJson` distingue absence optionnelle et données illisibles/de forme incorrecte ; champs d’items contrôlés avant lecture/écriture selon la méthode, valeurs originales préservées sur refus. La méthode est résolue une fois par liste pour éviter une relecture par élément.

### Vérifications exécutées dans le clone isolé

Preuves sous `/workspace/corrections-project-os-2026-10-12/preuves/` :

| Commande / preuve | Résultat |
|---|---|
| `data-historic-first` : espace, verrou, sauvegarde, fermeture, transactions, migration de projet | 41 tests réussis |
| `data-module-compatibility` : documents, enregistrements, imports, extensions, copies partielles, capture, contenus synchronisés, connecteurs | 252 tests réussis |
| `data-final-regressions` : nouvelles régressions + tests historiques verrou et sauvegarde | 52 tests réussis, dont 28 nouveaux cas (aucun ignoré) |
| `data-final-check` : `npm run typecheck` | réussi |
| `data-boundaries` : `npm run lint:boundaries` | réussi |
| `data-attributions-corrige` : contrôle statique DATA | bloqué uniquement par 9 états `actif` dans le registre hérité ; coordination les a corrigés dans `6162e1ce`, registre de cette branche laissé intact |

Les tests de verrou comprennent deux vrais processus, arrêt brutal/reprise et deux repreneurs suspendus à une barrière entre lecture et retrait : le retardataire ne retire pas le gagnant. Les archives adversariales ont leurs propres SHA-256 recalculés pour tester les références métier, et non seulement l’empreinte du manifeste. Témoins nominaux : restauration complète, fichiers identiques, SQL intact, contenus distants et audio purgé admis.

### Limites et intégration

321 cas distincts ciblés exécutés ; aucune campagne globale ni recette Electron/Windows/SMB n’est revendiquée par ce lot. Les contrôles de fichiers à l’ouverture et la vérification complète de la liste automatique lisent davantage de données qu’auparavant ; campagne de performance sur grand espace à compléter si nécessaire. Le catalogue de fichiers obligatoires est explicite ; ce n’est pas une validation du contenu métier de chaque module. Les sources et preuves de l’audit initial restent immuables. Revue indépendante et campagne de l’assemblage sous responsabilité COORD avant statut intégré/vérifié.


## Suite de la revue indépendante — coexistence avec les anciens binaires

2026-10-12 — La revue a reproduit une course de reprise d’un verrou **fichier** hérité : après lecture d’un ancien propriétaire périmé, un vieux binaire peut publier un propriétaire vivant avant le retrait. Une seconde lecture ne fournit pas de retrait conditionnel atomique portable. La reprise automatique des fichiers hérités est donc entièrement refusée, même sur confirmation distante ; aucun `unlink` de ce chemin ne subsiste. Le diagnostic demande l’arrêt vérifié de toutes les anciennes instances sur tous les postes et une récupération manuelle conservatrice. Les verrous modernes par nonce restent récupérables après arrêt brutal ou confirmation distante.

Nouvelles preuves : `data-lock-legacy-final` (19 tests réussis, dont une course réelle à deux processus mixtes suspendue après lecture), `data-lock-legacy-types` (typage). La campagne exploratoire `data-lock-legacy-review` rend 27 réussites / 1 échec attendu sur l’ancienne fixture de `tests/integration/workspace.test.ts:94` : adaptation transférée à COORD, hors attribution DATA, avec le cas vivant à la ligne 84, la fixture e2e workspace-lock et le message attendu du test workspace-chemin-long. Aucune protection n’est relâchée pour conserver ces fixtures anciennes.
2026-10-12 — Diagnostic DATA en lecture seule de l’intégration : export JSON toujours borné à 500 lignes ;
24 tests intégrité/export passent. Le sondeur de heap comptait les déchets entre collectes (32,14 Mo brut contre
2,81 Mo vivant). COORD reprend `tests/integration/backup-export-stream.test.ts` pour mesurer le heap vivant
après collecte, avant/après le démarrage fourni en fonction ; seuil et assertions des 8 000 lignes conservés.

### 2026-10-12 — Moment A/B proposé : import des tables Access

Poursuite de FONC-002 : lecture réelle MDB/ACCDB par Jackcess 5.0.3 (Apache-2.0,
sans dépendance runtime obligatoire), passerelle Java 21 facultative. Corpus fictif
et 97 contrôles préparatoires réussis, liens externes refusés. Contrats publics,
lanceur commun, préparation et empaquetage restent COORD ; pas de copie de lanceur.
Le JSON typé garde NULL, texte vide, espaces, décimaux et entiers exacts. Le plan
existant est réutilisé sans modifier les règles CSV ou FieldValues. Les colonnes
non représentables bloquent tant qu’elles ne sont pas explicitement exclues.
Copie privée cohérente avec l’empreinte, limites, aperçu/confirmation, droits,
transaction, source originale, historique, annulation et parcours Electron requis.
Aucun téléchargement lors de l’import ; composant absent = refus expliqué.
La sélection de table utilise sheets/sheet. Le contrat ajoute source.access et
sourceKind facultatifs aux cellules, plus imports.accessStatus pour la capacité
réelle du composant (lecture imports sur au moins une portée). Aucun support Windows déclaré sans recette.
Attribution/revue A/B avant code ; intégration après revue indépendante et verify.

### Livraison Access locale — 12 octobre 2026

Attribution A/B confirmée par COORD avant réalisation ; les trois tests Access ont
été cédés explicitement par R. Les contrats, le lanceur de processus et la
préparation du composant restent livrés par COORD. La passerelle Java et le
générateur de corpus sont livrés séparément dans `1e94791c` ; le présent lot
ajoute le lecteur backend, le contrôle typé du résultat, le raccordement au plan
d’import existant et le parcours de sélection de table et de correspondances.

- Le composant facultatif préparé est constitué de Jackcess 5.0.3 Apache-2.0, de
  la passerelle et du manifeste de protocole 1. Java 21 minimum est requis. Les
  empreintes des deux JAR sont relues et leurs octets vérifiés copiés dans un
  répertoire privé ; aucune installation ni aucun téléchargement à l’import.
  La capacité affichée repose sur la création et la relecture de témoins MDB et
  ACCDB privés. Les options JVM injectables par l’environnement sont retirées.
- L’original est lu par descripteur avec allocation bornée, puis la copie privée
  est ouverte en lecture seule. Tables liées/ODBC et expressions ne sont pas
  ouvertes/évaluées. Seules les colonnes locales primitives sélectionnées sont
  chargées ; les valeurs complexes, OLE, pièces jointes, calculs et hyperliens
  restent exclues de la projection. Le JSON UTF-8, le protocole, les ordinaux,
  la largeur des lignes et les types sont validés avant le plan d’import.
- Limites appliquées : source 10 Mio, 5 000 lignes, 500 colonnes/tables, cellule
  1 048 576 caractères, sortie 64 Mio ; JVM 128 Mio, délai 30 secondes, diagnostics
  16 Kio par flux. Le lanceur commun arrête le processus au dépassement. Les
  fichiers privés sont supprimés après lecture ou échec.
- NULL reste distinct du texte vide et des espaces dans l’aperçu. Une valeur
  perdant sa précision numérique, son heure, son texte vide ou ses espaces
  bloque tout l’import si la colonne est mappée. Les exclusions doivent être
  confirmées explicitement dans les correspondances ; aucun élargissement des
  règles CSV ou de `FieldValues`. NULL conserve la règle existante : absence de
  valeur, sans effacer un champ déjà renseigné.
- Après lecture asynchrone, espace et acteur actifs sont revérifiés. Les droits,
  l’empreinte de confirmation, la transaction, la compensation de fichiers,
  l’original conservé, la provenance du composant et l’annulation du lot
  réutilisent le pipeline existant. L’import sur nouveau projet reste sans effet
  avant confirmation.

#### Preuves exécutées

Commandes et sorties complètes conservées dans
`/workspace/corrections-project-os-2026-10-12/preuves/` ; aucun test ignoré :

| Preuve | Résultat |
|---|---|
| `access-corpus-generate` | génération Java réelle MDB V2000/V2003 et ACCDB V2007/V2010/V2019, lien externe témoin positivement résolu par le générateur |
| `access-delivery-tests` | 83 tests réussis : 36 Access unitaires/API réels et 47 imports existants, après les derniers contrôles de protocole et préparation officielle |
| `access-reprise-finale` (COORD) | les 36 tests Access réussissent à nouveau sur les fichiers livrés |
| `access-build` | construction Electron/renderer réussie |
| `access-electron` | 1 parcours Electron réel réussi : composant disponible, table choisie, NULL/décimal exact visibles, exclusions, aperçu sans écriture, import de 3 lignes par UI, annulation vérifiée par API du même Electron |
| `access-prepare-component` | script officiel de préparation réussi, témoins MDB/ACCDB relus |
| `access-boundaries` | contrôle des frontières réussi |
| `access-scope-data` | contrôle statique DATA : aucun chevauchement trouvé, aucun blocage ; cession exacte des tests documentée malgré les motifs génériques de R |
| `access-types-node`, `access-types-web` | échec sur les contrats du connecteur calendrier entrant présents dans cette base ; aucun diagnostic dans les fichiers Access, correction/integration confiée à COORD/FORMATS |

Les tests API exécutent le vrai moteur Java sur les cinq formats du corpus et
vérifient import, source conservée octet pour octet, provenance et annulation.
Ils couvrent notamment refus du lien externe, texte vide/espaces, décimal28 et
BigInt hors précision, types complexes, date fractionnaire, sélection de table,
NULL sur mise à jour, source changée entre aperçu et confirmation, copie privée
stable, JVM environnement neutralisé, corruption, dépassement de lignes,
composant absent/empreinte incorrecte, droits, fermeture d’espace pendant lecture
et erreur tardive avec rollback SQL/compensation des fichiers. Capture Electron :
`test-results/screens/access-apercu-table.png` (copie dans les captures de B).

Le premier passage élargi `access-regressions` conservé montre 80 réussites et
1 échec d’assertion sur le message interne de l’erreur tardive : le dispatcher
retourne légitimement `INTERNAL` sans exposer le message simulé. L’attente a été
alignée sur ce contrat, en conservant les assertions de rollback et de fichiers ;
les passages suivants réussissent. `access-scope` utilisait un identifiant de
chantier incorrect ; la commande corrigée `access-scope-data` utilise `DATA`.

#### Limites constatées

Validation locale Linux/Java 21 ; aucune recette Microsoft Access Windows,
SMB/UNC ou base réellement chiffrée n’est revendiquée. Les bases sont fictives,
produites et relues par Jackcess ; leurs contenus sont reproductibles, mais les
horodatages internes et le chemin absolu du témoin lié empêchent de promettre des
binaires identiques. Pas de prise en charge des formulaires, macros, requêtes,
états ou types complexes ; leur conversion n’est pas simulée. La réussite du
corpus ne démontre pas la lecture de toutes les variantes historiques Access.
Le typage global et la campagne sur produit assemblé restent à vérifier par
COORD après intégration des autres lots. Le parcours Electron précède uniquement
les dernières protections backend de lecture bornée/protocole, couvertes par les
83 tests finaux ; sa capture ne constitue pas une preuve Windows ni une nouvelle
campagne e2e assemblée. Revue indépendante en cours ; ce statut reste une
livraison locale, sans publication et sans clôture globale de FONC-002.

13 octobre 2026 — Après livraison et contre-revue de la reprise NULL, la session
DATA réalise la sous-tâche COORD d’extraction pure de table typée dans un clone
distinct : core/imports/typed-table.ts et core/imports/access.ts seulement.
Schéma/enveloppe Access et noms exportés conservés ; aucun comportement CSV modifié.
Service/index/écran restent DATA pendant la reprise NULL ; COORD n’y raccorde
ODB qu’après cette livraison, sans mutation concurrente.

### Contre-revue Access — NULL et valeur par défaut

La contre-preuve indépendante `review-access-null` a identifié une lacune du
premier lot : un NULL mappé vers un champ avec défaut non vide était absent du
patch de création, ce qui faisait appliquer ce défaut par le noyau. L’aperçu
annonçait pourtant NULL. Correction ciblée avant simulation : une décision de
création fournit désormais explicitement `null` pour ce champ mappé. Le noyau
conserve ainsi l’absence et vérifie les champs obligatoires. Les mises à jour,
les colonnes explicitement exclues et tous les formats non Access conservent
leurs règles existantes. Aucun changement du noyau ni des règles CSV.

Six nouveaux témoins réels vérifient le défaut non vide, la création, les deux
décisions explicites création/mise à jour sur un objet rapproché, l’exclusion,
le témoin CSV et le champ obligatoire. NULL requis apparaît comme erreur de
ligne avant écriture ; il ne crée jamais d’objet grâce au défaut. Le pipeline
permet toujours de confirmer les autres lignes valides selon leurs compteurs
explicites (témoin : 2 créations, 1 erreur), puis d’annuler le lot. Le test de
panne tardive/rollback SQL et fichiers reste actif.

Preuves : `access-null-default-targeted` (5 témoins réussis, 19 autres filtrés),
`access-null-required-targeted` (1 témoin réussi, 24 autres filtrés), puis
`access-null-default-regressions` : **89 tests réussis, aucun ignoré**, dont
42 Access et 47 imports existants. `access-null-default-types` garde les cinq
diagnostics calendrier entrant de cette ancienne base, aucun diagnostic Access ;
le typage assemblé reste sous responsabilité COORD. Aucun nouveau build ou
parcours Electron revendiqué pour ce correctif backend ciblé. Contre-revue et
intégration restent à effectuer sur ce commit de suite indépendant.

### Contre-revue Access — NULL des colonnes Phase et Statut

Après levée indépendante du correctif des champs (42 tests Access), la
contre-preuve `review-access-system-null` a identifié deux valeurs système encore
substituées : Phase héritait du projet et Statut prenait l’état initial du
workflow. Les deux projections sont maintenant traitées avant simulation pour
les seules créations. Une Phase mappée NULL fournit explicitement
`phaseValue = null`. Un Statut mappé NULL produit une erreur de ligne expliquant
que le workflow exige un état et proposant l’exclusion de la colonne pour
accepter son état initial. L’aperçu de cette ligne ne prétend plus viser un état.
Les mises à jour NULL, les exclusions explicites et le CSV restent inchangés ;
les autres lignes valides restent confirmables selon les compteurs du pipeline.

`access-system-null-targeted` : 7 nouveaux témoins réels réussis, 25 autres
filtrés. Ils couvrent créations, exclusions, mises à jour conservant un état et
une phase non initiaux, créations explicitement choisies sur un rapprochement
existant, et CSV témoin. La campagne complète `access-system-null-regressions`
réussit ses **96 tests, aucun ignoré** (49 Access, 47 imports existants), dont les
cas défaut non vide, required et rollback tardif. `access-system-null-types`
retrouve seulement les cinq erreurs calendrier de cette base, aucun diagnostic
Access. Contre-revue indépendante de cette suite requise avant l’extraction
commune des tables typées.

13 octobre 2026 — Adaptation COORD de raccord ODB, après livraison DATA :
la lecture bornée par descripteur est déplacée une fois de backend/imports/access.ts
vers backend/util/bounded-file.ts ; l’export boundedAccessFile reste compatible
(par défaut ses messages Access). Service ODB utilise le même helper avec libellé
générique, aucun deuxième lecteur de fichiers. Tests Access restent la régression.
Aucun éditeur DATA concurrent dans ce chemin ; revue A/B complémentaire.

2026-10-25 — ORCH (P-6, annoncé) : passage accordé à SCR-A1 sur `items.ts`, appel à `checkTransition` seulement ; DATA est en arrêt général, aucun commit non intégré sur ce fichier (branche `codex/corrections-access` non poussée). À prévenir à la reprise de DATA.

2026-10-25 — ORCH (P-6, annoncé) : passage accordé à SCR-A2b sur `workspace/session.ts` (champ et option du constructeur) et `workspace/manager.ts` (une ligne dans `startSession`) ; DATA en arrêt général, aucun commit non intégré.

2026-10-28 — ORCH (P-6, annoncé) : passage accordé à `E1-METHODE-GUIDEE` sur `src/backend/modules/core/items.ts` (uniquement le retrait des blocs `:216-228` et `:358-377`, remplacés par l'appel à deux décisions extraites, comportement inchangé ; reprend le passage de SCR-A1 sur l'appel à `checkTransition`) ; DATA est toujours en arrêt général, branche `codex/corrections-access` absente du dépôt distant, aucun commit non intégré sur ce fichier. À prévenir à la reprise de DATA.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour `src/backend/workspace/{session,manager}.ts`, `src/backend/modules/types.ts` et `src/backend/app/settings.ts` (champs et appels du garde seulement), « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour DATA.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à F3D-RETOUR-LECTURE-SEULE** (D-137 ; copie rendue en lecture seule, D-132 (4), D-136) pour `src/backend/workspace/session.ts` et `src/backend/workspace/manager.ts` (branchement de la garde de lecture seule, comme `lentWriteGate`), « uniquement » ce que la fiche écrit.
