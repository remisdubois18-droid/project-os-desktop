# RESTES-D281 — Petits restes avant les droits et la synchronisation

- Chantier inscrit le 2026-12-04 par la coordination (D-281 : « termine tout avant de lancer les droits et équipes et la
  synchronisation ») ; il réunit cinq restes laissés par des chantiers clos (FINITIONS-D280 F3 et F2, BAO-9, BAO-14,
  SD-LIAISONS-SANS-EMPLACEMENT) ; passage CH-306. *(Orchestrateur, moment A, D-281.)*
- Le sixième reste de la liste de la coordination (rejeu sous charge d'E2E-INSTABLES) n'est pas confié ici : il se fait dans la
  vérification complète de la coordination (e2e en 12 paquets). *(Orchestrateur, moment A, D-281.)*

## Lancement (moment A, ORCH)

- **Niveau 2 : Sonnet 5.5, effort moyen.** Raison : corrections bornées et essais, aucun contrat, aucune migration, aucun droit
  changé. Branche `claude/restes-d281`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-15, UC-16, UC-19, UC-25, UC-39 (UC-03 pour les noms de sauvegarde et d'import).
  Passage **CH-306**. *(Orchestrateur, moment A, D-281.)*
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier RESTES-D281`. Chaque point : essai rouge
  d'abord (ou mutation qui le fait échouer pour un essai seul), puis vert. *(Orchestrateur, moment A, D-281.)*
- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « prête avec corrections » ; six corrections reprises (import de
  `callIfAllowed`, CF et CONN-M365-2 au passage, précisions du point 4, UC-19, bornes du point 2, mutation jamais commitée).
  *(Orchestrateur, moment A, D-281.)*

## Fichiers attribués

- `src/renderer/features/projects/status-repeat/status-repeat-messages.ts` (`statusPartial` seulement) et
  `src/renderer/features/projects/status-repeat/status-repeat-screen.ts` (l'appel de `statusPartial` seulement)
- `src/core/domain/archive-paths.ts` (`portableFileName`, son commentaire l. 81-86, et la classe l. 90 ou `C1_AND_NONCHARACTERS`
  l. 64-72, son seul utilisateur)
- `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx` (import de `callIfAllowed` en tête du fichier, lectures
  l. 271-273 et commentaire l. 276, seulement)
- `tests/unit-web/restes-d281-*`, `tests/unit/restes-d281-*`, `tests/integration/restes-d281-*` (nouveaux)
- `tests/unit/archive-paths.test.ts` (le témoin U+007F seulement)
- `docs/chantiers/RESTES-D281.md` (journal)
- **Lecture seule** : `src/core/changes/report-plan.ts`, `src/core/quality/proces-verbal.ts`, `src/core/quality/campaigns.ts`,
  `src/renderer/components/permissions.ts`.

## Points

1. **F3-2 (FINITIONS-D280, BAO-18-D4)** : quand la suite d'une action à statuts s'arrête en route (statut « partiel »), la phrase
   `statusPartial` (`status-repeat-messages.ts` l. 38) ne dit pas que le parent n'a pas pu être repris. Lui donner le même paramètre
   facultatif que `statusCreated` (l. 33, `parentDropped = false`) et la même phrase commune `STATUS_PARENT_DROPPED` (CH-12 : pas de
   seconde phrase) ; l'écran (`status-repeat-screen.ts`) le passe quand le repli à la racine a eu lieu. Essai rouge d'abord.
2. **DEL dans `portableFileName` (FINITIONS-D280 F3, BAO-16-D13)** : U+007F reste aujourd'hui dans un nom de fichier proposé, alors
   que les caractères de contrôle C0 et C1 sont remplacés par `_`. **Choix de la coordination, au plus prudent** : U+007F est un
   caractère de contrôle invisible ; il est remplacé par `_` comme les autres. Retourner le témoin de `tests/unit/archive-paths.test.ts`
   (« DEL gardé » devient « DEL remplacé ») ; les autres témoins aux bords (U+00A0, U+00A1, U+FDCF, U+FDF0, U+FFFD, U+1FFFD) restent
   inchangés. Essais voisins à rejouer : `bao-16-nettoyage-d`, `sync-magasin-espace`, `contrat-c5`.
3. **Essai de `report-plan.ts` l. 80 (FINITIONS-D280 F2, BAO-15)** : la remise en ordre de deux dates inversées dans `pushed` n'est
   protégée par aucun essai. Écrire l'essai dans `tests/unit/restes-d281-report-plan.test.ts` (un élément dont le début est après la
   fin, repoussé de n jours) ; prouver qu'il protège : retirer l'échange le fait échouer, puis rétablir. La mutation reste locale et
   n'est jamais commitée ; à la fin, `git diff` est vide sur `report-plan.ts`. Aucun code changé.
4. **BAO-9-D5** : `MicrosoftMeetingPanel.tsx` (l. 271-273) lit `connectors.m365Accounts` et `connectors.m365Sends` par `call`, alors
   que toute lecture facultative d'un écran passe par `callIfAllowed` (`src/renderer/components/permissions.ts`) : un compte sans le
   droit voit-il un refus inscrit au Journal à l'ouverture du panneau ? Essai du comportement d'aujourd'hui d'abord (sur le modèle des
   essais de BAO-9 « aucun refus inscrit ») ; s'il inscrit un refus, passer ces deux lectures par `callIfAllowed`, sans rien changer à
   ce que voit un compte qui a le droit. Aucun droit, aucun contrat changé. Précisions (relecture du moment A) :
   - les deux méthodes sont du domaine `import:view` (`domains.ts` l. 208-211) ; le compte d'essai lit la réunion **sans**
     `import:view` ; `connectors.m365Sends` se lit avec `projectId` ;
   - modèles d'essai : `tests/integration/bao9-voies-droits.test.ts` (refus relus par `history.list`, genre `access_denial`) et
     `tests/unit-web/audit-identity-copies.test.ts` (vrai backend en unit-web) ;
   - **témoin positif** : un Responsable de projet avec son propre compte Microsoft 365 voit toujours le panneau et ses envois ;
   - limite à écrire au journal : une décision « partielle » vaut abstention (`permissions.ts` l. 7-10) ;
   - e2e qui ouvrent le panneau, à rejouer : `tests/e2e/conn-m365-ecrans.spec.ts`, `tests/e2e/bao9-phrase-reglee.spec.ts`,
     `tests/e2e/bao9-phrase-type.spec.ts`.
5. **`campaignRestriction` (D1 de SD-LIAISONS-SANS-EMPLACEMENT, BAO-14)** : quand le rôle « réserves » n'est pas déclaré dans la
   configuration qualité, `campaignRestriction` (`proces-verbal.ts` l. 30-39) ne rend aucune restriction pour le type des réserves.
   **Essai seulement** (`tests/integration/restes-d281-pv-reserves.test.ts`) : un procès-verbal généré pour une campagne, avec un
   modèle qui liste un type de réserves non déclaré comme rôle, liste-t-il des réserves d'autres campagnes ? Écrire l'essai qui
   **constate** le comportement d'aujourd'hui (vert sur le comportement réel), et le décrire au journal en mots simples. **Ne pas
   changer** `proces-verbal.ts` : la décision revient à la coordination au moment C.

## Vérifications

`npm run typecheck`, `npm run lint:boundaries`, les essais vitest touchés et voisins (un seul vitest à la fois) ; `node scripts/build.mjs`
puis, pour le point 4 s'il change l'écran, les trois e2e nommés au point 4 par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
<fichiers>`. À la fin, note de livraison au journal : UC, fichiers, commandes et résultats, limites, questions.

## Journal

- 2026-12-04 — **Lancement** à 18:28Z (`session_01FeHsbipS6626JoALrTEbtM`, base `050f867a6`, niveau 2, Sonnet 5.5). *(Orchestrateur, D-281.)*

### Note de livraison (session Sonnet 5.5, 2026-12-04)

**UC couverts** : UC-15, UC-16, UC-19, UC-25, UC-39 (UC-03 pour le nom de fichier proposé). Aucun contrat, aucune migration, aucun droit changé.

**Points** (résultat vérifié = essai rouge d'abord, puis vert) :
1. `statusPartial(ref, why, parentDropped = false)` dit `STATUS_PARENT_DROPPED` (phrase commune, pas de seconde phrase) quand l'action suivante existe ; l'écran passe `out.parentDropped`. Sans action suivante créée, la phrase n'est pas dite (rien n'a été créé, aucun parent à reprendre) : *choix de la session, à confirmer*.
2. `portableFileName` remplace U+007F par `_` (classe C0 étendue, commentaire mis à jour) ; témoin « DEL gardé » devenu « DEL remplacé » ; autres témoins aux bords inchangés.
3. Essai `restes-d281-report-plan` ajouté. Mutation locale (échange de `pushed` retiré) : essai rouge ; rétablie ; `git diff` vide sur `report-plan.ts`.
4. Constat d'abord : un compte sans `import:view` inscrivait **2 refus** (un par lecture) à l'ouverture du panneau. Les deux lectures passent par `callIfAllowed` (`m365Sends` avec `projectId`). Témoin positif : un Responsable de projet avec son compte Microsoft 365 voit le panneau et son envoi, sans refus. Limite : une décision « partielle » vaut abstention (`permissions.ts` l. 7-10) : le panneau ne s'affiche pas dans ce cas.
5. Essai seul `restes-d281-pv-reserves` (vert sur le comportement réel) ; `proces-verbal.ts` non modifié.

**Fichiers modifiés** : `status-repeat-messages.ts`, `status-repeat-screen.ts`, `archive-paths.ts`, `MicrosoftMeetingPanel.tsx`, `tests/unit/archive-paths.test.ts`, nouveaux `tests/unit-web/restes-d281-status-partiel.test.ts`, `tests/unit-web/restes-d281-panneau-m365.test.ts`, `tests/unit/restes-d281-report-plan.test.ts`, `tests/integration/restes-d281-pv-reserves.test.ts`, ce journal.

**Commandes et résultats** : `npm run typecheck` OK ; `npm run lint:boundaries` conformes ; vitest un à la fois, tous verts : `restes-d281-*` (4 fichiers), `archive-paths`, `bao-16-nettoyage-d`, `sync-magasin-espace`, `contrat-c5`, `bao18-relance1-ecrans`, `bao18-repetition-ecrans`, `finitions-f3-parent-suivant`, `changements-report-planning` (unit + intégration), `bao14-proces-verbal` (intégration + unit-web), `sd-liaisons-sans-emplacement`, `bao14-restriction`, `bao9-voies-droits`, `conn-m365-droits` ; `node scripts/build.mjs` OK ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `conn-m365-ecrans`, `bao9-phrase-reglee`, `bao9-phrase-type` : 5 passés. Contrôle statique des chevauchements au début et à la fin : aucun chevauchement (une ligne « à examiner » : `TECH.chemin-archive`, responsabilité de la coordination sur `archive-paths.ts`, passage CH-306 accordé).

**Limites** : l'essai du panneau est un rendu statique (pas de DOM dans unit-web) : `useQuery` est remplacé par un enregistreur qui exécute les lectures réelles du panneau contre le vrai backend ; il ne prouve pas un affichage navigateur (les e2e nommés le font). Pas de vérification complète (`npm run verify`) ni de rejeu sous charge : à la coordination. Aucune exécution GitHub Actions.

**Questions ouvertes** :
- **Constat du point 5, en mots simples** : quand la méthode ne déclare pas le rôle « réserves », le procès-verbal d'une campagne limite bien les exécutions (et cas de test, anomalies) à la campagne, mais **la liste des réserves n'est pas limitée : le fichier montre les réserves de toutes les campagnes du projet**. Le produit ne rend aucune restriction pour ce type. Garder ainsi, ou rendre une liste vide, est une décision de la coordination au moment C.
- Point 1 : confirmer que la phrase du parent n'est pas dite quand aucune action suivante n'a été créée.

- 2026-12-04 — **Moment C** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun bloquant ; points 1 à 4
  vérifiés (mutations refaites : `report-plan.ts` et retour à `call` dans le panneau, toutes deux tuées) ; 43 fichiers d'essai,
  347 réussis, 0 échec. Question du point 1 close : `parentDropped` vrai implique toujours une action suivante créée (`card-copy-run.ts`
  l. 145-152, `status-repeat-run.ts` l. 127-138). Point 5 : constat exact, et aggravé — la fenêtre dit toujours « Listes limitées à la
  campagne », phrase inexacte dans ce cas. Intégrée dans `integ-d274c` (`e3c6fb658`). *(Orchestrateur, moment C, D-281.)*

## Relance 1 (moment A, ORCH) — procès-verbal : une liste que la recette ne limite pas à la campagne est laissée vide

- **Décision de la coordination (D-267, cas rare tranché au plus prudent, réversible)** : dans un procès-verbal de campagne, toute
  liste du modèle dont le type **n'est pas dans la restriction rendue par `campaignRestriction`** (rôle non déclaré, comme
  « réserves » ; ou type que la recette ne limite jamais à une campagne : exigences, campagnes ; ou cas de test quand les exécutions
  ne sont pas déclarées) est **laissée vide**, et la fenêtre le dit avant la génération. Règle déjà écrite dans le module : « jamais
  toute la liste du projet ». Limite à dire telle quelle : une liste limitée suit la règle d'appartenance de la recette ; par
  exemple, avec la portée « cas de test », une anomalie compte dans chaque campagne qui exécute son cas de test. Déclarer le rôle ou
  relier autrement la liste rétablit l'affichage. *(Orchestrateur, moment A, D-281.)*
- Relecture indépendante du moment A de la relance (niveau 1, Opus 5.5) : « prête avec corrections » ; sept corrections reprises
  (`@etapes` et motif des clés, bornes du contrat, règle fondée sur la restriction, phrase du cas `bindings` nul et restriction
  vide, essai `bao14-restriction` l. 154, versions anciennes du modèle, portée des anomalies). *(Orchestrateur, moment A, D-281.)*
- **Niveau 2 : Sonnet 5.5, effort moyen.** Même branche `claude/restes-d281`, partie de la tête de `claude/orch-sauvegarde`.
  *(Orchestrateur, moment A, D-281.)*

### Fichiers attribués (relance 1)

- `src/core/quality/proces-verbal.ts` (`pvDialogProps` et une aide locale si besoin ; `campaignRestriction` reste la règle
  d'appartenance, CH-12 : aucune seconde règle)
- `src/renderer/features/quality/RecetteTab.tsx` (l. 63-65 seulement : passer à `pvDialogProps` les correspondances de **toutes**
  les versions publiées du modèle proposé ; l'avertissement « signataires » reste calculé sur la dernière)
- `tests/integration/restes-d281-pv-reserves.test.ts` (l'attente du constat devient l'attente nouvelle), `tests/unit/restes-d281-*`
  (nouveaux), `tests/unit/bao14-restriction.test.ts` (l. 154 seulement : la phrase du cas `bindings` nul)
- `docs/guide/05-phases-jalons.md` (l. 225-238, procès-verbal : la phrase sur les listes)
- `src/core/domain/archive-paths.ts` (JSDoc l. 83 seulement, coupée à la largeur du fichier) et `tests/unit/archive-paths.test.ts`
  (commentaire l. 71 seulement : le témoin DEL change, les autres restent)
- journal
- **Ne pas toucher** `src/core/documents/sources.ts` (règle « type absent de la carte = liste complète », valable pour toutes les
  générations), ni le contrat, ni `GenerateDialog.tsx` (il affiche déjà `restrictNotes`).

### Travail (relance 1)

1. Dans `pvDialogProps`, quand les correspondances sont lues (`bindings` non nul, toutes versions publiées) : pour chaque
   correspondance de genre liste (`kind: 'list'`) dont le `typeKey` **respecte le motif des clés du contrat**
   (`/^[a-z][a-z0-9_]*$/`, `src/core/contracts/api/documents.ts` l. 1119 : **jamais** `@etapes`, `PHASES_LIST` de `sources.ts`
   l. 58, qui reste complète) et n'est pas dans la restriction rendue par `campaignRestriction`, ajouter `{ typeKey, itemIds: [] }`
   et une phrase dans `restrictNotes`, par exemple : « Liste « Réserves » laissée vide : la recette ne limite pas ce type à une
   campagne. » (libellé de la correspondance, sinon nom du type). Respecter les bornes du contrat : un type une seule fois
   (dédoublonner par `typeKey`, et les phrases aussi), au plus 20 types. La phrase « Listes limitées à la campagne… » reste la
   première (l'e2e `tests/e2e/bao14-recette.spec.ts` l. 213 l'attend).
2. Quand les correspondances ne sont pas lues (`bindings` nul : aucun modèle proposé, ou modèle non lu) : la phrase est construite
   à partir de la restriction **réellement rendue**, par exemple : « Listes des exécutions, des anomalies et des réserves limitées à
   la campagne « … » ; une autre liste du modèle n'est pas limitée. » Si la restriction rendue est vide (configuration réduite aux
   campagnes, exigences et cas de test : le contrat refuse `restrictLists: []`), une phrase claire le dit (aucune liste ne peut être
   limitée à cette campagne ; la génération sera refusée).
3. Essais rouges d'abord : unitaires de `pvDialogProps` (rôle « réserves » non déclaré → restriction vide et phrase ; liste
   `@etapes` et type non couvert → génération possible, étapes complètes ; deux listes du même type → une seule restriction et une
   seule phrase ; `bindings` nul → phrase exacte ; restriction vide → phrase ; rôles tous déclarés → inchangé) ; intégration
   `restes-d281-pv-reserves` : aucune réserve de la campagne 2 dans le procès-verbal de la campagne 1, et une version ancienne du
   modèle choisie dans la fenêtre ne rouvre pas la liste.
4. Guide 05 : dire ce cas en une phrase, avec la limite de la portée des anomalies.
5. Cosmétique : JSDoc `archive-paths.ts` l. 83 coupée ; commentaire l. 71 de `archive-paths.test.ts` juste.
6. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest (un à la fois) : `restes-d281-*`, `bao14-*`,
   `archive-paths` ; puis `node scripts/build.mjs` et `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
   tests/e2e/bao14-recette.spec.ts`. Note de livraison au journal.

- 2026-12-04 — **Lancement de la relance 1** à 19:01Z (`session_01FeHsbiyCgYujHCmifFKXZd`, base `c026167e6`, niveau 2, Sonnet 5.5). *(Orchestrateur, D-281.)*

### Note de livraison (relance 1, session Sonnet 5.5, 2026-12-04)

**UC couverts** : UC-25 (procès-verbal de campagne) ; UC-03 pour le commentaire de `archive-paths`. Aucun contrat, aucune migration, aucun droit changé.

**Fait (résultat vérifié, essais rouges d'abord puis verts)** :
- `pvDialogProps` (`proces-verbal.ts`) : une liste du modèle dont le type n'est pas dans la restriction rendue par `campaignRestriction` reçoit `{ typeKey, itemIds: [] }` et une phrase « Liste « … » laissée vide : la recette ne limite pas ce type à une campagne. » (libellé de la correspondance, sinon libellé du type, sinon clé). Jamais `@etapes` ni une clé hors de `KEY_PATTERN` ; un type et une phrase une seule fois ; 20 types au plus (au-delà, une phrase le dit : *choix de la session, à confirmer*). La phrase « Listes limitées à la campagne… » reste la première. `campaignRestriction` reste la seule règle d'appartenance.
- Correspondances non lues : phrase construite sur la restriction rendue (« Listes des exécutions, des cas de test et des anomalies limitées à la campagne « … » ; une autre liste du modèle n’est pas limitée. ») ; restriction vide : « Aucune liste ne peut être limitée à la campagne « … » : la génération sera refusée. ». Le même cas (restriction vide, correspondances lues, aucune liste ajoutable) donne cette seconde phrase.
- Nouveau paramètre facultatif `listBindings` (correspondances de toutes les versions publiées) ; `RecetteTab.tsx` le passe ; l'avertissement « signataires » reste sur la dernière version.
- Guide 05 : une phrase sur la liste laissée vide et la portée des anomalies. `archive-paths.ts` (JSDoc recoupée) et son essai (commentaire juste).

**Fichiers** : `src/core/quality/proces-verbal.ts`, `src/renderer/features/quality/RecetteTab.tsx`, `src/core/domain/archive-paths.ts`, `tests/unit/archive-paths.test.ts`, `tests/unit/bao14-restriction.test.ts` (phrase du cas `bindings` nul), `tests/integration/restes-d281-pv-reserves.test.ts` (attente nouvelle), nouveau `tests/unit/restes-d281-pv-liste-vide.test.ts`, `docs/guide/05-phases-jalons.md`, ce journal. `sources.ts`, le contrat et `GenerateDialog.tsx` non touchés.

**Commandes** : `npm run typecheck` OK ; `npm run lint:boundaries` conformes ; vitest un à la fois : `restes-d281` 5 fichiers/18 essais, `bao14` 15/111, `archive-paths` 6, tous verts ; `node scripts/build.mjs` OK ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts` : 3 passés. Essai unitaire : 8 rouges sur 9 avant le code ; essai d'intégration : 2 rouges avec l'ancien `proces-verbal.ts` remis, verts avec le nouveau.

**Limites** : la version ancienne est essayée en intégration par composition (`bindings` sans liste, `listBindings` de la version publiée), pas en publiant deux versions réelles ; pas d'e2e qui ouvre la fenêtre sur un modèle à liste vide ; pas de `npm run verify` (coordination). Une anomalie compte dans chaque campagne qui exécute son cas de test.

**Question ouverte** : confirmer la phrase de dépassement des 20 types (cas très rare).

- 2026-12-04 — **Moment C de la relance 1** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun
  bloquant ; liste vide, écart de `@etapes`, phrase du cas `bindings` nul, lecture de toutes les versions publiées vérifiés ;
  21 fichiers d'essai, 135 réussis ; mutations M1 et M2 tuées, M3 (`RecetteTab` limité à la dernière version) et M4 (phrase des
  plus de 20 types supprimée) survivent. Réserves : R1 au-delà de 20 types, les listes en trop montrent tout le projet (contraire
  à la règle) ; R2 phrases en double pour deux types de même libellé ; R3 essai de `listBindings` ; R4 guide 05 (anomalie reliée au
  cas de test, modèle choisi à la main ou lecture refusée, « le rôle « réserves » »). Intégrée dans `integ-d274c` (amélioration
  stricte ; réserves confiées à la relance 2). *(Orchestrateur, moment C, D-281.)*

## Relance 2 (moment A, ORCH) — réserves de la relecture de la relance 1

- Consigne faite des corrections de la relecture indépendante du moment C de la relance 1 (niveau 1), reprises telles quelles ; R1
  tranchée par la coordination au plus prudent (D-267). **Niveau 2 : Sonnet 5.5, effort moyen.** Même branche, partie de la tête
  de `claude/orch-sauvegarde`. Mêmes fichiers attribués que la relance 1, plus `tests/unit-web/restes-d281-*` (nouveaux).
  *(Orchestrateur, moment A, D-281.)*

1. **R1 (plus de 20 types)** : ne plus plafonner en silence. Si la restriction (types limités plus listes laissées vides) dépasse
   20 types, rendre une phrase exacte : « Ce modèle a plus de 20 types de liste : la génération limitée à une campagne sera
   refusée. » ; la restriction rendue va telle quelle au contrat, qui refuse proprement (« Une génération restreinte porte sur
   20 types au plus. »). **Jamais** une liste qui montre tous les éléments du projet. Essai : la phrase et le refus.
2. **R2** : une phrase déjà présente dans `restrictNotes` n'est pas ajoutée une seconde fois (deux types au même libellé).
   Essai.
3. **R3** : essai unit-web `tests/unit-web/restes-d281-recette-versions.test.ts` sur l'ouverture du procès-verbal depuis
   `RecetteTab` (`openProcesVerbal` ou son équivalent) avec deux versions publiées : v1 avec une liste des réserves, v2 sans ;
   attendre `{ typeKey: 'reserve', itemIds: [] }` ; et une lecture refusée qui donne la phrase prudente. Il doit tuer la
   mutation « dernière version seule ».
4. **R4, guide 05 (l. 232-235)** : a) « Si la méthode relie une anomalie au cas de test, elle figure dans le procès-verbal de
   chaque campagne qui exécute ce cas de test. » ; b) la liste est laissée vide pour le modèle proposé dont les correspondances
   sont lues ; si la personne choisit elle-même le modèle ou si la lecture est refusée, les autres listes ne sont pas limitées et
   la fenêtre le dit ; c) « déclarez le rôle « réserves » pour la rétablir ».
5. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest un à la fois (`restes-d281-*`, `bao14-*`) ;
   `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts`. Note de
   livraison au journal.

- 2026-12-04 — **Lancement de la relance 2** à 19:52Z (`session_01FeHsbjkWyDftkPgrXqDxZA`, base `6867cedd1`, niveau 2, Sonnet 5.5) ; ligne écrite par la session, confirmée par la coordination au moment C. *(Orchestrateur, D-281.)*

### Note de livraison (relance 2, session Sonnet 5.5, 2026-12-04)

**UC couverts** : UC-25 (procès-verbal de campagne). Aucun contrat, aucune migration, aucun droit changé.

**Fait (essais rouges d'abord, puis verts)** :
- **R1** : plus de plafond silencieux dans `pvDialogProps`. Au-delà de 20 types (restriction + listes laissées vides), la restriction part telle quelle au contrat et la phrase « Ce modèle a plus de 20 types de liste : la génération limitée à une campagne sera refusée. » est ajoutée (une fois). Aucune liste ne montre tout le projet : chaque type ajouté est vide. Essai : la phrase, et le refus du contrat (« Une génération restreinte porte sur 20 types au plus. ») par `documentsParams['documents.generate']` ; exactement 20 types : pas de phrase.
- **R2** : une phrase déjà présente dans `restrictNotes` n'est pas ajoutée une seconde fois (deux types au même libellé, deux restrictions, une phrase).
- **R3** : `tests/unit-web/restes-d281-recette-versions.test.ts` (`openProcesVerbal` de `RecetteTab`) : v1 avec liste des réserves, v2 sans → `{ typeKey: 'reserve', itemIds: [] }` ; brouillon ignoré ; lecture du modèle refusée → restriction de la campagne et phrase prudente. **Mutation « dernière version seule » (`published?.bindings`) : essai rouge** ; rétablie, `git diff` vide sur `RecetteTab.tsx`.
- **R4** : guide 05, trois retouches (anomalie reliée au cas de test ; modèle choisi à la main ou lecture refusée : autres listes non limitées, dit par la fenêtre ; « déclarez le rôle « réserves » »).

**Fichiers** : `src/core/quality/proces-verbal.ts`, `tests/unit/restes-d281-pv-liste-vide.test.ts`, nouveau `tests/unit-web/restes-d281-recette-versions.test.ts`, `docs/guide/05-phases-jalons.md`, ce journal. `sources.ts`, le contrat, `GenerateDialog.tsx`, `RecetteTab.tsx` non modifiés.

**Commandes** : `npm run typecheck` OK ; `npm run lint:boundaries` conformes ; vitest un à la fois : `restes-d281` 6 fichiers/23 essais, `bao14` 15 fichiers/111 essais, verts ; `node scripts/build.mjs` OK ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts` : 3 passés. Contrôle statique des chevauchements au début : aucun chevauchement.

**Limites** : l'essai unit-web simule le lecteur (pas de deux versions publiées réelles) ; pas d'e2e sur un modèle de plus de 20 types ; pas de `npm run verify` (coordination). Aucune exécution GitHub Actions.

**Question ouverte** : aucune nouvelle.

- 2026-12-04 — **Moment C de la relance 2** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun
  bloquant : R1 (restriction jamais tronquée, phrase dite une fois, refus lisible du contrat), R2, R3 (vraie fonction de
  `RecetteTab.tsx`, mutation « dernière version seule » tuée par raisonnement), R4 conformes ; fichiers touchés tous attribués.
  Réserves gardées comme limites : la phrase « Ce modèle a plus de 20 types de liste » compte aussi les types des rôles de la
  recette (4 rôles et 17 listes propres donnent 21 : refus juste, phrase alors approximative ; cas très rare) ; une ligne de
  commentaire longue dans `tests/unit/restes-d281-pv-liste-vide.test.ts` l. 4 (cosmétique). Intégrée dans `integ-d274c`
  (`97da42a4c`, avance rapide) ; vérification complète g90 de cette tête lancée. *(Orchestrateur, moment C, D-281.)*
- 2026-12-04 — **Correctif de la coordination pendant la vérification complète g90** : `tests/integration/bao8-ressources.test.ts`
  (BAO-8, clos) rouge une fois sur la tête vérifiée, vert trois fois seul. Cause établie : la recherche des montants cachés
  (« 2 100 », « 4 060 »…) portait aussi sur des identifiants tirés au hasard ; un identifiant comme « 5f3c2100-… » contient
  « 2100 » (mesuré : environ 4 identifiants sur 10 000). Aucune fuite. Correctif : les identifiants (forme UUID) sont retirés avant
  la recherche (aide `noIds`, cinq recherches de montants) ; les montants restent cherchés tels quels. Essai vert deux fois de
  suite, `typecheck` 0. *(Orchestrateur, D-281.)*
