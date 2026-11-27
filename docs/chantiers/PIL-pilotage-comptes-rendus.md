# Chantier PIL — Pilotage et comptes rendus

Créée le 2026-10-23 par la coordination (session `session_01DicSTsgHcvBZyier39WbgU`) ; tenue ensuite par la session du chantier
(`session_01QoYNqNXPuTcauJe2rArdeW`, branche `claude/chantier-pil-pilotage-cr`). C'est l'état de reprise si la session s'arrête.

Repères : **[D]** décision confirmée du propriétaire ; **[V]** vérifié dans le code ou par exécution (tête `976bcdce`) ; **[H]**
hypothèse ; **[P]** proposition de PIL ; **[O]** point ouvert. Estimations en heures et en cycles (un cycle = construction →
relecture hostile → intégration ; règle 14 de `docs/chantiers/README.md`).

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantiers (b) 7 et 8 du plan : champ personne = liste des comptes + saisie libre,
boutons du pilotage absents sans droit, « Mon travail », référence de constat, case « Valider » sur Phases (REV-PI-1, 3, 5) ;
compte rendu en Word ou PDF avec un modèle (REV-RE-4). Zone proposée par la coordination : écrans et services du pilotage,
génération du compte rendu (passage C-3 sur `documents/**` avec SD).

- **UC** : UC-15, UC-16, UC-18, UC-19, UC-20, UC-22, UC-32, UC-36

## Fichiers attribués

Zone inscrite par la coordination le 2026-10-23 (`70102898`, `REP-20261023-STU-SAV-PIL-SEC.md` §3), en passages conditionnels seulement.

- `docs/chantiers/PIL-pilotage-comptes-rendus.md`
- `tests/unit-web/pil-*`
- `tests/integration/pil-*`
- `tests/e2e/pil-*`
- src/renderer/components/PersonInput.tsx — **transféré à RES-PERS le 2026-11-18 (D-253)**, PIL clos
- src/renderer/components/people-context.tsx — **transféré à RES-PERS le 2026-11-18 (D-253)**, PIL clos
- `src/renderer/components/pilot-rights.tsx` (tranche PIL-B7, réponse B7 de la coordination)
- `src/renderer/components/FieldInput.tsx` (seulement le passage de PIL-P, zone U)
- `src/renderer/shell/WorkspaceLayout.tsx` (seulement le passage de PIL-P, zone U)
- `src/renderer/features/projects/PhasesTab.tsx` (seulement les passages de PIL-P et PIL-B, zone R)
- `src/renderer/features/projects/ClosurePanel.tsx` (seulement le passage de PIL-B)
- `src/renderer/features/projects/BaselinesTab.tsx` (seulement le passage de PIL-B)
- `src/renderer/features/finance/WorkloadTab.tsx` (seulement le passage de PIL-B)
- `src/renderer/features/portfolio/WorkloadPanel.tsx` (seulement le passage de PIL-B)
- `src/renderer/features/my-work/**` (seulement le passage de PIL-M, zone IDENTITE)
- `src/backend/modules/access/service.ts` (seulement le passage de PIL-V, à son rang de file)

## État (journal)

- **2026-11-18 (D-253, coordination)** : `UC16.personne-comptes` et les fichiers `PersonInput.tsx`, `people-context.tsx`
  transférés à RES-PERS (personnes reconnues dans la charge) ; passage de MT-SEMAINE annoncé sur `src/renderer/features/my-work/**`.

- 2026-10-23 : session lancée ; branche alignée sur `origin/claude/cool-curie-c6snmd` (`976bcdce`) ; `npm ci` fait.
- 2026-10-23 : lectures obligatoires faites ; trois sondes en lecture seule sur le code (pilotage et droits, champ personne,
  compte rendu et génération), points clés revérifiés à la main.
- 2026-10-23 : fiche v1 poussée (`PIL-fiche`). Relecture hostile indépendante (Opus 5.5, xhigh) : **« à réviser »**, 23 constats
  (1 bloquant, 11 majeurs, 11 mineurs ; §9). Constats décisifs revérifiés par PIL : 1, 2, 3, 8, 9 exacts.
- 2026-10-23 : **fiche v2** : tous les constats traités (§9). Changements de fond : PIL-V passe dans la décision
  d'accès (`access.check`), plus dans les services ; le fichier du compte rendu devient un **document géré relié à la réunion**
  (plus une pièce jointe, que l'invité ne reçoit pas) ; PDF seulement fidèle au modèle ; « me concerne » = définition de la grille,
  sans troisième sens ; PIL-B attend la distinction « accordé ailleurs / sous condition ». Aucun code.
- 2026-10-23 : seconde relecture hostile (Opus 5.5, xhigh) : **« à réviser »**, 14 constats N1 à N14 (1 bloquant, 5 majeurs,
  8 mineurs ; §10) ; deux sondes exécutées par le relecteur (cible « projet » : `partial` = refus certain). N1 revérifié par PIL :
  **aucune méthode fournie n'a de type de document**.
- 2026-10-23 : **fiche v3** (ce document) : le compte rendu en fichier ne dépend plus de la méthode (modèle de compte rendu propre,
  fichier rangé en pièce jointe de la réunion, remise à l'invité = écart à construire) ; D-PIL-9 retirée (`partial` = absent pour
  les méthodes à cible projet, figé par essai) ; liste des comptes par un fournisseur de contexte, Studio exclu ; « me concerne »
  précisé (participants par compte ou par nom).
- 2026-10-23 : troisième relecture hostile (Opus 5.5, xhigh) : **« approuvée sous réserves »**, aucun bloquant, 4 majeurs (P1 à P4) et
  7 mineurs (§11) ; conditions : P4 avant le moment A de PIL-P, P1 à P3 avant l'envoi du contrat (CR-0) ; PIL-M, PIL-B, PIL-V en l'état.
- 2026-10-23 : **fiche v3.1** : P1 à P11 intégrées (§11). Fiche prête pour l'inscription de la zone par la coordination.
- 2026-10-23 : **pil-PIL-P** : moment A (contrôle ciblé 0 bloquant ; revue indépendante « aucun chevauchement trouvé », constats
  C3, C4, C5, C7 pour la coordination : annoter `UC09.roles`, inscrire `sd-T0j` dans la file de `PhasesTab`/`BaselinesTab`, chemin
  complet de `UC20.voir-tout-pilotage`, README et état de U et R) ; construction (`ab6a3762`, `7ba20295`) ; relecture hostile du code
  (Opus 5.5, xhigh) : « approuvée sous réserves », R1 à R8 (deux essais incapables d'échouer, prouvé par mutation) ; reprise : essai
  e2e du Studio sur un vrai champ « personne », gardes de source, valeur non textuelle tolérée, rôle relié au compte sans changer le
  nom, aide reliée par `aria-describedby` et zone d'annonce toujours présente ; les deux essais repèrent maintenant la mutation
  « liste donnée au Studio » (vérifié : e2e et unitaire rouges avec la mutation, verts sans).
- 2026-10-24 20:42Z : message de la coordination reçu (déclencheur « COORD → PIL »), vérifié sur l'assemblage : **pil-PIL-P intégrée**
  (`b9912490`, assemblage `34932a51`, registre `UC16.personne-comptes` « intégré ») ; D-PIL-17 sans objet ; assemblage fusionné (avance
  rapide), `npm ci`. Moment A de PIL-M : M-1 levé par l'intégration ; aucune branche ne touche `my-work/**` ; contrôle ciblé 0 bloquant.
- 2026-10-24 : **pil-PIL-M** construite (`5d60e2a3`) ; relecture hostile du code (Opus 5.5, xhigh) : **« à reprendre »**, F-1 à F-10 :
  F-1 bloquant, 8 témoins d'autres zones rouges (`ux-lecture-limitee`, `ux-changement-compte`, `ux-sortie-ecran`) à cause des lectures
  d'identité ajoutées dans `loadMyWork`. Reprise (`ce301494`) : identité lue par un résolveur passé par l'écran (`loadMyWork(currentPerson)`),
  après le début du chargement ; sans résolveur, suite d'appels inchangée (témoins verts sans adaptation) ; lecture d'identité tolérante
  (F-1) ; note de repli sans affirmation fausse et « parmi ce que votre compte peut lire » si la lecture est incomplète (F-2) ; textes vides
  et liste complète selon le mode (F-3) ; mode par défaut figé par personne au premier chargement avec projets, remis à zéro au changement
  de compte (F-4, F-5) ; seuls les encarts affichés comptent (F-7) ; bascule dans `view-toolbar`, `size="sm"` (F-8) ; essais ajoutés
  (F-9 : dépassement pendant la lecture des participants, lecteur partiel, échec d'identité, encarts) ; M8 de la relecture = mutation
  équivalente (`call` ne lève jamais `SupersededLoadError`). Limites : coût des `meetings.get` (F-6, un appel par réunion de la semaine ou
  source de proposition, séquentiel, à chaque relecture) ; l'en-tête de `src/core/access/designation.ts` dit « sans appelant », devenu faux
  (fichier d'une autre zone, non modifié : à corriger par son responsable, F-10).
- 2026-10-25 : **pil-PIL-V livrée sur la branche** (`bccd2f7f`, `3033a901`, `474beaf5`), à intégrer par la coordination. Relecture hostile
  (Opus 5.5, xhigh) : 0 bloquant, 3 à corriger (tous corrigés), 7 remarques. Corrections : (1) invité de réunion compté (décision
  `items.get` de chaque élément vivant par `itemReader`, permission dérivée « invité » comprise, comme le prédicat de REGEN) ; (2) aperçu
  (`access.effective` / `access.myPermissions` avec un projet) aligné sur l'appel : les trois écritures passent à « refusé », donc les
  boutons de PIL-B sont absents avec leur note ; `usePilotRights` relit aussi à la modification d'un élément ou d'une réunion (B2 de
  PIL-B revu, essai unitaire adapté) ; (3) `readsWholeProject` vrai hors équipe (port). Essais : `tests/integration/pil-voir-tout.test.ts`
  9/9 (sur le code d'avant : 4 rouges, puis 2 sur le code `bccd2f7f` pour l'aperçu et l'invité) ; e2e `tests/e2e/pil-voir-tout.spec.ts`
  vert, rouge sur le code d'avant PIL-V. Suite complète sur `474beaf5` : `npm run check` 6 114 verts, 7 échecs connus (ONE, identiques
  sur la base) ; e2e 160 verts, 1 échec connu (`documents-one`).
  Limites et points ouverts : le refus révèle à qui a les droits qu'un élément lui est caché (inhérent à la règle) ; la clé de
  dédoublonnage de `recordDenial` ne porte pas le motif (un refus « voir tout » à moins de 60 s d'un refus ordinaire de la même
  méthode n'est pas inscrit) ; **point ouvert pour le propriétaire** : la règle est « fiche + éléments » ; la référence reprend aussi
  les dates prévues des jalons et décider suppose de voir les prérequis (`phases.overview`), non exigés ; relecture des droits à chaque
  modification d'élément : deux `access.myPermissions` par écran du pilotage ouvert (coût non mesuré à l'écran) ; port vers
  `uc08-REGEN-P` et STU-10 pas encore écrit (le port « invité » relit `guardModules`, posé par `check`).
- 2026-10-25 : **pil-PIL-V, moment A** (`check-overlaps` + revue indépendante) : aucun chevauchement trouvé, sous conditions V1 à V6 :
  V1 la parité avec le prédicat de REGEN (`documents/service.ts`) reste à vérifier par un essai à `uc08-REGEN-P` (port D-SEC-4 ; C-32
  à trancher par la coordination) ; V2 à signaler à la coordination : PIL-V passe aussi avant `uc08-FIP-a` (non lancée ; UC08 v19
  l. 715 dit autre chose) ; V3 essais du rejeu reçu/local et du décideur attendu sans droit (faits) ; V4 registre l. 331 : chemin
  complet du fichier à écrire à l'intégration ; V5 serveur commun : R-4 à transmettre à SD ; V6 D-PIL-19 marquée acceptée.
  Revue B7 (remarques sans suite bloquante) : préciser au §9 (constat 21) le fichier `pilot-rights.tsx` ; registre l. 330 à compléter à
  l'intégration. Construction poussée (`bccd2f7f`) : `FULL_VIEW_WRITES` et refus dans `access.check` (un refus tracé par appel,
  `details.capability`), fonction unique `readsWholeProject` ; essai `tests/integration/pil-voir-tout.test.ts` 7/7 (3 rouges sans le
  code) ; témoins intégration accès, phases, références, synchronisation + unit accès : 97 fichiers, 924 verts. Relecture hostile et
  suite complète en cours.
- 2026-10-25 02:15Z : message de la coordination reçu (« COORD → PIL : D-PIL-18 et 19 »), vérifié (`REP-20261025-POINT-0158.md` §3,
  `73a39f98`) : `pil-PIL-B7` avant `sd-T0j` ; `pil-PIL-V` avant `uc08-RO-2` ; assemblage fusionné.
- 2026-10-25 : **pil-PIL-B7** (moment A : contrôle ciblé 0 bloquant, aucune branche sur ces fichiers) : `usePilotRights`, `NoRightNote`,
  `PILOT_WRITES` déplacés sans changement de comportement de `PhasesTab.tsx` vers `src/renderer/components/pilot-rights.tsx` (nouveau) ;
  imports des cinq écrans et de l'essai unitaire. Vérifié : `tsc` web 0 erreur, `lint:boundaries` conforme, unit-web 359/359, intégration
  PIL 3/3, e2e `pil-boutons-droits`, `phases`, `baselines`, `finance`, `portfolio` 6/6.
- 2026-10-25 00:30Z : message de la coordination reçu (« COORD → PIL : PIL-B intégrée ; K4, K5, B7 »), vérifié : **pil-PIL-B intégrée**
  (`74ac6b82`, registre `UC20.boutons-pilotage-droits` « intégré ») ; K4, K5 faits (`sd-T0j` après `pil-PIL-B`) ; B7 accepté pour une tranche
  suivante ; assemblage `08b92ae4` fusionné. État des files [V] : écrans du pilotage → `sd-T0j` (non lancée) ; `access/service.ts` →
  `uc08-RO-2` (non lancée, aucun commit sur la branche UC08), puis `pil-PIL-V` ; `uc08-REGEN` intégrée (`c0e0344e`) avec son prédicat dans
  `documents/service.ts`, `uc08-REGEN-P` (port) après PIL-V. **Aucune tranche de PIL n'est libre** : demandes D-PIL-18 et D-PIL-19 ;
  PIL-CR-1 attend le contrat (D-PIL-11).
- 2026-10-24 22:30Z : message de la coordination reçu (déclencheur « COORD → PIL : PIL-M intégrée »), vérifié : **pil-PIL-M intégrée**
  (`1bd09f37`, assemblage `9cb46cde`, fusionné). Moment A de **pil-PIL-B** : contrôle ciblé 0 bloquant ; revue indépendante « aucun
  chevauchement trouvé » (K4, K5 pour la coordination : inscrire `sd-T0j` après `pil-PIL-B` dans la file l. 609, y marquer PIL-P et PIL-M
  « intégrées » ; K6 : essai unitaire en `.ts`).
- 2026-10-24 : **pil-PIL-B livrée sur la branche** (à intégrer par la coordination ; commits `a57705ce`, `73fe4d7a`).
  - UC : UC-18, UC-19, UC-20, UC-21, UC-22 ; décisions REV-PI-5 a, b ; D-UC08-3 ; vocabulaire neutre (D-PIL-0).
  - Construction : `usePilotRights` (droits du pilotage lus par `readProjectRights`, `partial` = refus certain pour ces méthodes à cible
    projet, relus au changement de compte ou de droits ; lecture en échec = boutons gardés, le noyau décide) et `NoRightNote` exportés de
    `PhasesTab.tsx` (pas de fichier nouveau hors zone ; emplacement `components/` proposé à la coordination, B7) ; boutons absents avec une
    note : décider le jalon, date prévue et « Utiliser cette date », rôles du projet, clôturer, rouvrir, archiver, sortir des archives,
    créer une référence, capacités du projet (valeur seule) et capacités partagées (`permissionFor`, portée espace) ; bulle des
    références : constat annoncé sur un projet actif. Relecture hostile (Opus 5.5, xhigh) : « approuvée sous réserves », B1 à B7, tous
    traités (`73fe4d7a`). Défaut réel trouvé par l'e2e avant commit : une fonction rendue par `useQuery` était appelée par React comme
    mise à jour d'état (droit rendu dans un objet, essai qui le fige).
  - Fichiers : passages C-3 sur `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx`,
    `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` ; essais
    `tests/unit-web/pil-boutons-droits.test.ts` (15), `tests/integration/pil-cible-projet.test.ts` (refus d'accès réel pour 9 méthodes ×
    4 portées, témoin positif), `tests/integration/pil-reference-constat.test.ts` (2), `tests/e2e/pil-boutons-droits.spec.ts` (Olga,
    Dana, Rita ; aucun refus au journal).
  - Vérifications sur `73fe4d7a` : `npm run check` : 6 009 verts, **7 rouges antérieurs** (formats ONE) ; `npm run test:e2e` : 154 verts,
    5 ignorés, **1 rouge antérieur** (`documents-one.spec.ts`). Essais capables d'échouer : unitaire (9/11 rouges sans le code) et e2e rouges
    sans le code ; mutations de la relecture repérées.
  - Limites : notes définitives au contrat de la grille (D-PIL-1) ; premier affichage d'un onglet sans boutons le temps de lire les droits ;
    le refus reste vérifié par le noyau (un appel direct est refusé et tracé, comme avant).
- 2026-10-24 : **pil-PIL-M livrée sur la branche** (à intégrer par la coordination ; commits `5d60e2a3`, `ce301494`, `d2e3ffec`).
  - UC : UC-15 ; décision REV-PI-5 c ; « me concerne » = D-PIL-3.
  - Fichiers : passage C-3 sur `src/renderer/features/my-work/{data.ts,MyWorkPage.tsx,MyWorkFullList.tsx}` (zone IDENTITE) ; essais
    `tests/unit-web/pil-mon-travail-moi.test.ts` (16), `tests/e2e/pil-mon-travail.spec.ts` (1) ; aucun témoin d'une autre zone modifié.
  - Vérifications sur `d2e3ffec` : `npm run check` : typecheck, `lint:boundaries`, `lint:overlaps` conformes ; 5 562 essais verts, **7 rouges
    antérieurs** (formats ONE, mêmes que sur la base, rejoués le 2026-10-23) ; `npm run test:e2e` : 149 verts, 5 ignorés, **1 rouge antérieur**
    (`documents-one.spec.ts`). Essais capables d'échouer : unitaire et e2e rouges sans le code ; mutations du mode (gel à 0 projet,
    pas de remise à zéro, aucun gel) repérées.
  - Limites : coût des `meetings.get` (un appel séquentiel par réunion de la semaine ou source de proposition, à chaque chargement) ;
    lecteur `partial` : « me concerne » vide et dit incomplet (R-8) ; décision dont on n'est que décideur exclue (D-PIL-3, à confirmer
    par le propriétaire si besoin) ; en-tête de `designation.ts` « sans appelant » devenu faux (autre zone) ; identité lue à part des
    droits (fenêtre de changement de compte, limite connue de `permissions.ts`).
  - Suite : PIL-B attend l'intégration de PIL-M (même rangée de file, O-20).
- 2026-10-24 : seconde relecture de la reprise de PIL-M (Opus 5.5, xhigh) : **« approuvée sous réserves »**, G1 à G8 (G1 : mode figé par
  personne sans essai, trois mutations survivantes ; G2 : note de repli sur l'état figé ; G3 : identité absente ; G4 : pas d'`ensureCurrent`
  avant l'identité ; G5 : `meetings.get` lu même sans résolveur, relecture des droits par projet ; G6 : erreurs ≠ droits ; G7 : fiche ;
  G8 : `MY_WORK_ENCARTS`). Reprise (`d2e3ffec`) : mémoire du mode en fonctions pures (`nextScopeMemory`, `scopeOf`, `defaultScope`,
  `personKeyOf`) avec essais — les trois mutations sont maintenant repérées (vérifié) ; note calculée sur les données du moment ; rien de
  figé sans identité ; `ensureCurrent` avant l'identité ; droits sans `meetings.get` quand l'écran ne demande pas l'identité (relecture
  des droits par projet évitée, MC73-UB-7) ; `mineCoverage` distingue droits et erreurs (les erreurs ont déjà leur note) ; §4.3 à jour.
  unit-web : 332/332.
- 2026-10-23 : **PIL-CR-0 v2** : seconde relecture hostile « approuvée sous réserves » (L1 à L12, §13) ; **§4.6 v2.1** : réserves
  intégrées (marque déclarative contrôlée, `typeKey: 'cr.sections'`, copie qui garde les correspondances, filtrage à la source sans toucher
  packs ni extensions, contrôles avant dépôt, export sans trace, `checkServiceWrite`, ancienne version refusant `generated` [V]) ;
  proposition prête pour la coordination (D-PIL-11, D-PIL-15). (Le commit `2f86fe68` ne portait que le point 1, script interrompu ;
  complété par le commit suivant.)
- 2026-10-23 : **pil-PIL-P livrée sur la branche** (à intégrer par la coordination ; commits `ab6a3762`, `7ba20295`, `f2e33d3c`).
  - UC : UC-16, UC-20 (rôles), UC-36 ; décision REV-PI-3.
  - Fichiers : `src/renderer/components/{people-context,PersonInput}.tsx` (nouveaux) ; passages C-3 : `src/renderer/components/FieldInput.tsx`
    (cas `person`), `src/renderer/shell/WorkspaceLayout.tsx` (contexte), `src/renderer/features/projects/PhasesTab.tsx` (rôles) ; essais
    `tests/unit-web/pil-champ-personne.test.ts` (9), `tests/e2e/pil-champ-personne.spec.ts` (1).
  - Vérifications exécutées sur `f2e33d3c` : `tsc` web et node 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` « aucun chevauchement
    trouvé » ; `npm run check` (code avant la reprise R1-R8) : 5 511 essais verts, **7 rouges, tous antérieurs** (formats ONE :
    `documents-one`, `formats-pieces` ×2, `formats-matrix` ; mêmes 7 rouges sur la base `70102898`, rejoués) ; unit-web sur le code final :
    316/316 ; `npm run test:e2e` sur le code final : 146 verts, 5 ignorés, **1 rouge antérieur** (`documents-one.spec.ts`, même échec sur la
    base `70102898`, rejoué). Essais capables d'échouer : unitaire 3/8 et e2e rouges sans le code ; mutation « liste au Studio » repérée.
  - Limites : valeur enregistrée = nom (renommage, D-PIL-4) ; charge non vérifiée en e2e (aucune méthode fournie n'a la charge) ; liste
    absente d'une rubrique future qui utiliserait `FieldInput` ; un compte désactivé ailleurs peut rester proposé jusqu'à la relecture
    d'`access.status` (à chaque navigation) ; serveur : D-PIL-10.
- 2026-10-23 : **pil-PIL-M**, moment A : revue indépendante « chevauchement à résoudre » (M-1 ordre de la file : PIL-M après
  l'intégration de PIL-P, règle O-20 ; M-2 témoins d'autres zones ; M-3 réglage mémorisé ; M-4 réutilisation ; M-5 fiche). Fiche v3.2 :
  aucun réglage mémorisé, aucun appel nouveau sur un droit `partial`, `meetings.get` hors des lectures « sautées », témoins listés,
  passage (pas transfert) ; demande **D-PIL-17** (file fichier par fichier ?). **PIL-M attend** l'intégration de PIL-P ou la réponse.
- 2026-10-23 : **PIL-CR-0** : proposition de contrat rédigée (§4.6, `fbb29c8b`) ; relecture hostile (Opus 5.5, xhigh) « à réviser », K1 à
  K13 (9 majeurs ; §12) ; **§4.6 v2** : opération serveur unique avec rangement capté, export direct (projet clos), balises figées ou dites
  actuelles, `usage` hérité par la copie, migrations à numéroter avec SD et UC08, aperçu aux droits du compte, DOCX/ODT seulement.
- 2026-10-23 15:54Z : réponse de la coordination reçue (`70102898`, `REP-20261023-STU-SAV-PIL-SEC.md` §3), vérifiée sur la branche de
  coordination et fusionnée : zone inscrite en passages conditionnels ; D-PIL-0 accordée (PIL-P, M, B) ; D-PIL-2 acceptée (PIL-V dans
  `access.check`, après `uc08-RO-2`, fonction unique) ; D-PIL-7 : passage, pas de transfert ; D-PIL-1 et 11 reportées au contrat de la
  grille ; D-PIL-12 transmise (UC08, SD) ; D-PIL-14 rattachée à EC-05. Puce « **UC** » et section « Fichiers attribués » ajoutées ;
  `check-overlaps --chantier PIL --base origin/claude/cool-curie-c6snmd` : **0 bloquant** (verdict « vérification incomplète » dû
  aux seules branches `codex/*` absentes ; constats « à examiner » : attributions doubles conditionnelles attendues, UC partagés).

---

## 1. Périmètre

### 1.1 Décisions à mettre en œuvre [D]

| Id | Décision | Ce que PIL en fait |
|---|---|---|
| REV-PI-1 | Case « Valider » sur la ligne Phases [D] : décider un jalon, clôturer, rouvrir [D, lecture de la coordination] ; « Modifier » : dates, référence, archiver [P de la revue C, option 1] | **Utilisateur** de la grille (contrat COORD, construction UC08) : PIL demande la répartition des méthodes (D-PIL-1) et y branche ses écrans. |
| REV-PI-3 | Liste des comptes + saisie libre pour le champ « personne » | Tranche **PIL-P**. |
| REV-PI-5 a | Référence de simple constat permise à tout moment | Déjà vrai [V] ; essai qui le fige (PIL-B) ; guide (D-PIL-6). |
| REV-PI-5 b | Boutons du pilotage absents, avec une note, sans droit | Tranche **PIL-B**. |
| REV-PI-5 c | « Mon travail » d'abord ce qui vous concerne, bouton « Tous mes projets » | Tranche **PIL-M**. |
| REV-PI-5 d | Décider un jalon, clôturer, photographier exige de voir tout ce que cela reprend | Tranche **PIL-V**. |
| REV-RE-4 | Compte rendu en Word ou PDF à partir de la version publiée, avec un modèle de l'organisation, rangé comme document de la réunion | Tranches **PIL-CR-0**, **PIL-CR-1**, **PIL-CR-2**. |

Décisions voisines : REV-DR-8, REV-DR-9, REV-DR-10, REV-RE-5 a (publier = Modifier sur les réunions), REV-DO-1 (modèles gérés
par Admin et Responsable), REV-DO-3 a (générer exige de tout voir), D-SD-8 et Q-DOC (l'invité reçoit les documents produits par
la réunion), R-48 Q-8 (un nom extérieur sans compte ne reçoit rien), Q-DES (b) et UC08-DESIGNE-LIT (désignation), D-UC08-3,
D-UC08-7 (1) et D-UC08-8 (comptes rendus rendus tels quels au lecteur de la réunion), R-41, R-50 Q2, R-51.

### 1.2 Hors périmètre de PIL

| Sujet | Responsable |
|---|---|
| Contrat et construction de la grille, neuf modèles, mode personnalisation | COORD (contrat), UC08 |
| Totaux du portefeuille pour un compte partiel (REV-PI-2) | SEC |
| Vue « Direction / lecture synthèse » | grille (UC08), après le contrat |
| « En attente du serveur » (D-SD-16), référence différente d'un PC à l'autre (A5) | SD |
| Générer un document exige de tout voir (REGEN) | UC08 (PIL-CR s'y conforme) |
| Remise à l'invité d'un document produit masqué par sa règle (Q-DOC, tranche FIP-b) | UC08 |
| Méthodes complètes avec documents, risques, budget, charge (REV-PI-4) | STU |
| Disposition qui suit la personne sur tous ses PC (R-51) | non attribué [O] |

---

## 2. État réel vérifié [V] (tête `976bcdce`)

### 2.1 Services du pilotage et droits

| Méthode | Implémentation | Catalogue (`src/core/access/catalog.ts`) |
|---|---|---|
| `phases.overview`, `phases.decide`, `phases.plan` | `src/backend/modules/core/phases.ts:134`, `:313`, `:241` | l. 173-175, groupe `milestones` |
| `phases.assignRole` | `phases.ts:188` (accepte `accountId` ; vérifie seulement qu'il existe, l. 198-200 : compte désactivé accepté, nom non comparé) | l. 179, `projects` |
| `projects.closureOverview`, `projects.close` | `phases.ts:380`, `:397` | l. 163-164 |
| `projects.reopen`, `archive`, `unarchive` | `phases.ts:443`, `:447`, `:451` | l. 165-167 |
| `baselines.list`, `capture`, `compare` | `src/backend/modules/core/baselines.ts:50`, `:55`, `:123` | l. 170-172, `milestones` |
| `finance.setCapacity` (portée projet), `portfolio.setCapacity` (portée **espace**) | `finance/service.ts:100`, `portfolio/service.ts:616` | l. 327, 338 |

- Appel direct : contrôlé par `access.check` selon le catalogue ; un refus y est inscrit au journal (`recordDenial`,
  `access/service.ts:743-870`). Un `FORBIDDEN` levé dans un service n'est pas inscrit (et un `record` dans la même transaction est
  annulé). `access.check` n'est pas rejoué pour une opération reçue d'un autre PC (`receivedReplayCovers`, appelée l. 758), un contrôle
  placé dans un service le serait.
- **Aucun contrôle « voir tout ce que cela reprend »** : prérequis (`phases.ts:127`) et instantané (`baselines.ts:75`, coût l. 104)
  lisent tous les éléments ; seul un masquage de la réponse existe (`filterModuleView`, `access/service.ts:1150-1165`).
- Décision « à blanc » de lecture, sans trace : `src/backend/modules/portfolio/reads.ts` (SEC) et deux copies (`extensions`,
  `imports`) ; l'en-tête demande un emplacement commun. Raccourci **par type** (`allOfType`, `reads.ts:91-92`), comme REGEN.
- `modules/core` ne peut pas importer `access` (`lint:boundaries`).
- **Pas de grille dans le code.** Modèle Valideur actuel : `phases.decide`, `projects.close`, sans `projects.reopen`.
- **Pour les méthodes du pilotage, `'partial'` = refus certain** : elles ont une cible « projet » seule (`project()` du catalogue,
  `targets.ts:138-146`) ; `decide` (`decision.ts:220-236`) refuse alors une portée type ou objet et toute règle, faute d'objet ;
  l'aperçu (`grantsFor`, qui ignore la cible, `decision.ts:150-174`) rend `'partial'`. Sonde de la seconde relecture : neuf méthodes
  du pilotage × quatre cas (droit sur un autre projet, sur un type, sur un objet, règle « @moi ») et `portfolio.setCapacity` :
  toujours `'partial'` à l'aperçu, refus à l'appel (ex. Léa, responsable de Travaux, sur Voirie). `readProjectRights` traite déjà
  `'partial'` comme refus.

### 2.2 Écrans du pilotage

- Aucun bouton d'écriture du pilotage ne consulte les droits (statut du projet seulement) : `PhasesTab.tsx:198`, `:268`, `:405` ;
  `ClosurePanel.tsx:40`, `:52`, `:58` (« Archiver » n'apparaît que sur un projet clôturé) ; `BaselinesTab.tsx:301` ;
  `finance/WorkloadTab.tsx:286` ; `portfolio/WorkloadPanel.tsx:180`.
- `src/renderer/components/permissions.ts` (zone IDENTITE `UC36.comptes-droits` et U CH-48) : `permissionFor` fait deux appels
  (`access.status`, `access.myPermissions`) par méthode, `'yes'` hors équipe ; `readProjectRights` traite `'partial'` comme refus
  (l. 100).

### 2.3 Champ « personne »

- `FIELD_TYPES` contient `person` (`core/contracts/method.ts:49`, « v1 : nom libre ; deviendra une référence d'acteur ») ; valeur
  = le nom ; saisie : `FieldInput.tsx:120`, un `<input type="text">`. `FieldInput` sert dans neuf écrans (fiche d'élément, fiche et
  création de projet, dialogues des réunions, Studio).
- Ressource de la charge = valeur d'un champ `person` comparée après `trim()` (`core/finance/workload.ts:159`) ; capacités par nom.
- Rôles de projet : `{ person, accountId | null, label }` ; l'écran n'envoie jamais `accountId` (`PhasesTab.tsx:272`).
- Liste des comptes lisible par tout compte : `access.status.selectableAccounts` (id, nom, comptes actifs ; capacité `always`).
  `access.accounts` est d'administration. Hors équipe : aucun compte, nom de la personne = `profile.get().name`.
- Désignation : `core/access/designation.ts` compare le **nom exact** aux champs `person` des types porteurs du trait `action`
  (l. 20-31) ; aucun appelant dans `src/`. C'est la règle de la grille (Q-DES (b), UC08-DESIGNE-LIT).

### 2.4 « Mon travail »

- `my-work/data.ts:103-140` : `projects.list`, puis par projet `projects.get`, `items.list`, `meetings.list`, `proposals.list` ;
  **aucun filtre par personne**. `MeetingSummary` ne porte pas les participants (`contracts/api/meetings.ts:188-197`).

### 2.5 Compte rendu et documents

- Version publiée : `meeting_minutes` immuable (`meetings/migrations.ts:78-93`), sections `{ key, kind, title, body }` ; lue par
  `meetings.get` ; **rendue telle quelle** à tout lecteur de la réunion (FRR intégrée par `45794a5f`, `access/service.ts:1806-1807`,
  D-UC08-7 (1), D-UC08-8). Aucun fichier, export ni impression (`MinutesPanel.tsx`).
- Génération : `DocumentService.generate` (`documents/service.ts:1682-1795`) remplit un modèle rattaché à **une méthode et un type
  de document** (`contracts/api/documents.ts:486-487`, `577-578`) ; balises `{{nom}}` et lignes `{{liste.colonne}}` ; **texte
  multiligne déjà géré** (`wordml.ts:127-131` `w:br`, `odf.ts:197-199`). Sources : projet, document, génération, listes d'éléments
  par type (`core/documents/sources.ts:56-80`) ; aucune source réunion.
- PDF : `ctx.print.htmlToPdf` réservé au module `documents` et `UNSUPPORTED` hors de l'application de bureau (`modules/types.ts:135-140`) ;
  DOCX/ODT → PDF par LibreOffice **s'il est installé** (`documents.exportPdf`).
- Invité : `GUEST_READ_METHODS` (`access/reach.ts:114-122`) = `items.get`, `documents.get`, `pathToOpen`, `exportPdf`, `previewPdf`,
  `previewFile` ; **les pièces jointes ne lui sont pas remises** (`reach.ts:108-109` ; copie invitée = métadonnées,
  `core/meetings/guest.ts:99`). Un document relié `produced_by` à la réunion est dans `guestsOf` (`meetings/guests.ts:25-29`).
- `meetings.addAttachment` est captée pour la copie entre PC (`meetings/index.ts:75-77`) ; le module `documents` n'a pas de
  `replication` (`documents/index.ts:219-220`) [V relecture].
- **Aucune** méthode fournie (`simple`, `phases`, vierge) n'a de type de document (`simple.ts:11-15` : retiré avant diffusion, « en
  attente d'une décision humaine »). En équipe, le lien `produced_by` est réservé : `links.create` le refuse à tout compte
  (`core/handlers.ts:126-143`, règle 1 d'uc08-E2) ; seul `ProposalService.decide` le pose. Une liste de balises porte un `typeKey`
  d'élément (`contracts/api/documents.ts:434-444`).
- Pièces jointes : `meetings.addAttachment` accepte un `fileRef` (`contracts/api/meetings.ts:339-344`), captée pour la copie entre PC ;
  un module appelle l'API par `app.call` avec le contrôle du compte (précédent `extensions/broker.ts:409-433`).

### 2.6 Branches non intégrées (P-8)

`git fetch --all --prune` le 2026-10-23 (relevé de la troisième relecture) : UC08 `4f14dcde`, SEC `1bb0a3e9`, SD `18ea3355`, AP
`9969e0f5`, CF `1e6f63f7`, STU `4fe9f9de`, SAV `c754034f` (STU et SAV : documentation seulement). Aucune ne touche en code les chemins de §5 (`git diff --name-only`), sauf SD sur `catalog.ts`. La fiche SD
prévoit des tranches sur `core/phases.ts`, `decide`, `close`, `capture` (T0n, T0j, T6r ; `sync-documents.md:1328-1332`, `1677-1678`).

---

## 3. Tranches, dépendances, ordre

| Tranche | Objet | UC | Attend | Estimation |
|---|---|---|---|---|
| **PIL-P** | Champ personne : comptes + saisie libre ; rôles reliés au compte | UC-16, 18, 20, 36 | D-PIL-0 ; C-3 `FieldInput.tsx`, `WorkspaceLayout.tsx` | 4 à 6 h, 1 cycle |
| **PIL-M** | « Mon travail » : ce qui me concerne d'abord | UC-15 | D-PIL-0, D-PIL-7 | 4 à 6 h, 1 cycle |
| **PIL-B** | Boutons du pilotage absents avec note ; référence de constat figée | UC-19, 20, 22, 18, 21, 08 | D-PIL-0 | 4 à 6 h, 1 cycle |
| **PIL-V** | Décider, clôturer, photographier exige de lire tout le projet | UC-19, 20, 22, 08 | D-PIL-2 (rang dans la file d'`access/service.ts`, ou tranche UC08) | 4 à 6 h, 1 cycle, + file |
| **PIL-CR-0** | Contrat du modèle de compte rendu (genre de modèle, balises, méthode d'API) ; fiche relue | UC-32, 23, 25 | D-PIL-11 (contrat COORD) | 4 à 6 h |
| **PIL-CR-1** | Modèle de compte rendu par défaut, remplissage depuis la version publiée, Word/ODT, PDF par LibreOffice | UC-32, 23, 25 | PIL-CR-0 ; C-3 `core/documents/**`, `TemplatesPage` (FORMATS), `documents/**` (SD) | 12 à 16 h, 2 à 3 cycles |
| **PIL-CR-2** | « Créer le fichier » sur une version publiée, rangement en pièce jointe, export | UC-32, 30 | PIL-CR-1 ; C-3 `MinutesPanel.tsx`, `meetings/**` (export, D-PIL-15) ; tour sur `catalog.ts` (D-PIL-8) | 6 à 8 h, 1 à 2 cycles |

Ordre [P] : PIL-P → PIL-M → PIL-B → PIL-V → PIL-CR-0 → CR-1 → CR-2. Durée propre : 38 à 54 h, 9 à 11 cycles. Attentes non estimables par
PIL : contrat de la grille (D-PIL-0), files de `catalog.ts` et d'`access/service.ts`, contrat COORD (D-PIL-11), remise des pièces
jointes à l'invité (écart, D-PIL-12 ; SD et UC08 : copie des documents et pièces jointes entre PC, tranche T5 de SD, FIP-b d'UC08).

**Plan de reprise** : « STU, SAV, PIL : fiche d'abord, relue, **après le contrat de la grille** » (`PLAN_REPRISE`, (d)). PIL-P,
PIL-M et PIL-B ne dépendent pas du contrat (les écrans lisent les permissions effectives) ; PIL demande une dérogation écrite pour
ces trois tranches (D-PIL-0). Sans elle, PIL attend le contrat. Les notes des écrans n'emploient pas le vocabulaire de la grille
avant son contrat (« vous n'avez pas le droit de décider ce jalon »).

---

## 4. Conception par tranche

### 4.1 PIL-B — Boutons absents sans droit (REV-PI-5 a, b ; D-UC08-3)

- Un bouton d'écriture du pilotage est **absent** quand le refus est certain. Pour ces méthodes à cible « projet » seule, c'est le
  cas de `'no'` **et** de `'partial'` (§2.1) : PIL lit les droits par `readProjectRights` (déjà existant, un chargement par projet,
  `'partial'` = refus) ou `permissionFor`, sans fonction nouvelle ni changement de `permissions.ts`. Un essai fige « cible projet :
  `partial` ⇒ refus » pour que la grille ne le casse pas en silence. Le statut du projet reste vérifié comme aujourd'hui.
- Une note par panneau, à la place des boutons retirés : « Vous pouvez consulter les phases ; vous n'avez pas le droit de décider
  ce jalon ni de changer sa date. » Aucune note ne cite un élément.
- Correspondance : `PhasesTab` (« Décider le jalon… » `phases.decide` ; date prévue et « Utiliser cette date » `phases.plan` ; rôle
  `phases.assignRole`) ; `ClosurePanel` (`projects.close`, `reopen`, `archive`, `unarchive`) ; `BaselinesTab` (`baselines.capture`) ;
  `WorkloadTab` (`finance.setCapacity`) ; `WorkloadPanel` (`portfolio.setCapacity`, portée espace).
- Lecteur partiel du projet : **pas** de retrait au titre de PIL-V (un compte dont la lecture dépend d'une règle peut lire chaque
  élément : refus non certain).
- REV-PI-5 a : essai qui fige la référence de constat ; bulle de `BaselinesTab` vérifiée.

**Fichiers.** `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx`, `src/renderer/features/finance/WorkloadTab.tsx`,
`src/renderer/features/portfolio/WorkloadPanel.tsx`, essais.

**Essais (échouent sur la tête actuelle).**
- `tests/unit-web/pil-boutons-droits.test.tsx` : cinq écrans, faux `call` : `'no'` puis `'partial'` pour chaque méthode → bouton
  absent, note présente ; accordé → présent ; hors équipe → présents ; projet clôturé puis archivé : boutons de statut corrects ;
  changement de compte : droits rechargés.
- `tests/integration/pil-cible-projet.test.ts` : pour chaque méthode du pilotage, droit sur un autre projet, sur un type, sur un
  objet, règle « @moi » : aperçu `partial` **et** appel refusé (fige l'hypothèse de PIL-B).
- `tests/e2e/pil-boutons-droits.spec.ts` : équipe ; Observateur sur un projet par phases : ni « Décider le jalon… » ni « Clôturer » ;
  Valideur : « Décider le jalon… » présent, date prévue absente, et sur le projet clôturé « Rouvrir » et « Archiver » absents ; Léa
  (responsable de Travaux) sur Voirie : aucun bouton ; aucun refus au journal pendant le parcours.
- `tests/integration/pil-reference-constat.test.ts` : trois références sans demande de changement, acceptées et numérotées.

### 4.2 PIL-P — Champ personne : comptes + saisie libre (REV-PI-3)

- Un champ `person` d'un projet, d'un élément ou d'une proposition de réunion propose la **liste des comptes actifs**
  (`selectableAccounts`) en saisie (`<input list>` + `<datalist>`, natif, aucune bibliothèque) ; la saisie libre reste permise (Sophie,
  prestataire sans compte). Hors équipe : le nom du profil. Aucun autre nom n'est proposé (rien ne vient des éléments).
- La liste est fournie **par un contexte React** posé par `WorkspaceLayout.tsx` (qui lit déjà `access.status`, l. 101) autour d'une
  **liste fermée d'écrans** : « Mon travail », « Réunions », « Projets » et la page d'un projet ; aucune rubrique (Studio compris)
  ne le reçoit. Hors Studio, `FieldInput` ne sert aujourd'hui que dans ces écrans (fiche d'élément, fiche et création de projet,
  dialogues des réunions) ; une rubrique future qui l'utiliserait n'aurait pas la liste (à ajouter alors explicitement) : une lecture par changement de compte, pas par champ ;
  `FieldInput` l'utilise s'il est présent. L'assistant de création de projet (`NewProjectWizard`, affiché depuis `ProjectsPage` et
  `MyWorkPage`, champ « Responsable du projet ») et les dialogues des réunions (`ProposalDialog`, `ReviewPanel`) l'ont donc. Le
  **Studio n'a pas ce contexte** : aucun nom de compte réel n'entre
  dans une définition de méthode (valeur par défaut d'un champ, simulation, formules ; D-03, REV-ST-3). STU est prévenue (D-PIL-13).
- La valeur enregistrée reste **le nom** [P, réversible] : aucun changement de contrat ni migration ; la désignation et la charge
  comparent des noms ; choisir dans la liste garantit le nom exact. Un nom tapé qui ne diffère d'un compte que par la casse, les
  espaces, la ponctuation ou les accents (`normalizeLabel`, règle commune) affiche « Vouliez-vous dire « Carla » (compte de l'équipe) ? », sans rien corriger seul.
- Rôles de projet : même saisie ; un nom de la liste envoie l'`accountId`. Contrôle serveur souhaité (compte actif, nom égal) :
  `core/phases.ts`, hors zone (D-PIL-10).
- Équipe sans compte choisi sur le poste : les opérations sont refusées (`WorkspaceLayout`) ; la liste est quand même proposée.
- Limite écrite : un compte renommé ne se retrouve plus dans les champs déjà remplis (D-PIL-4).

**Fichiers.** `src/renderer/components/FieldInput.tsx` (C-3, zone U), `src/renderer/components/PersonInput.tsx` et
`src/renderer/components/people-context.tsx` (nouveaux), `src/renderer/shell/WorkspaceLayout.tsx` (C-3, pose du contexte),
`src/renderer/features/projects/PhasesTab.tsx`, essais.

**Essais (tels que construits).** `tests/unit-web/pil-champ-personne.test.ts` (rendu statique ; gardes de source pour « aucune
lecture par champ » et « contexte hors des rubriques », indices seulement) ; `tests/e2e/pil-champ-personne.spec.ts` : comptes actifs
proposés (désactivé exclu), aide sur clic, nom libre gardé, assistant de création, champ « personne » du Studio sans liste, compte créé
pendant que l'écran est ouvert puis proposé, rôle relié au compte puis délié, rôle déjà attribué au même nom relié au compte. **Non
couvert** : la charge de Carla (aucune méthode fournie n'a la charge ; vérifiable avec une méthode de STU). Prévu à l'origine :
`tests/unit-web/pil-champ-personne.test.tsx` : avec le contexte, liste = comptes actifs (pas les désactivés) ; sans contexte
(Studio), aucune liste ; nom libre gardé tel quel ; aide pour « carla », pas pour « Sophie » ; hors équipe, nom du profil ; un seul
`access.status` pour un écran à dix champs ; liste relue après un changement de compte et après la création d'un compte ; assistant
de création de projet : la liste est proposée. `tests/e2e/pil-champ-personne.spec.ts` (nom **tapé**, la liste native ne se pilote pas) :
Léa saisit « Carla » ; la charge de Carla n'est pas coupée en deux ; « Sophie » acceptée ; rôle « décideur » relié au compte.

### 4.3 PIL-M — « Mon travail » : ce qui me concerne d'abord (REV-PI-5 c)

- Deux modes : **« Ce qui me concerne »** (par défaut à chaque ouverture ; construit, voir le journal du 2026-10-24) et **« Tous mes projets »** (contenu actuel), par deux
  boutons à bascule en tête de l'écran. **Aucun choix mémorisé** (v3.2, constat M-3 du moment A) : la décision demande « d'abord ce
  qui vous concerne », pas un réglage ; ni `localStorage` (proscrit pour les choix d'interface, `MenuModelChoice`), ni changement du
  contrat de disposition (`core/ui/layout.ts`, zone U). Un réglage mémorisé, s'il est demandé, passera par ce contrat (moment B).
- « Me concerne » = **la définition de la grille**, sans troisième sens : élément désigné par `designatedOn` (champ `person` d'un type
  `action` égal à mon nom exact, Q-DES (b)) ; réunion dont je suis participant (REV-DR-10) ; proposition d'une telle réunion. Mon
  identité : en équipe, `currentAccount` (participant reconnu par **identifiant de compte**, élément par nom du compte) ; en individuel,
  `profile.get().name` (participant et élément reconnus par nom, égalité stricte, sans `normalizeLabel`). `designatedOn` est appelée,
  pas réécrite.
- Une décision dont je suis seulement `decideur` (type sans trait `action`) n'est pas dans « me concerne » ; elle reste dans « Tous mes
  projets ». Si le propriétaire veut l'y voir, c'est la définition de la grille qui change (D-PIL-3).
- Réunions : participants lus par `meetings.get` pour les réunions de la semaine et les réunions sources des propositions en attente ;
  `meetings.get` est ajoutée aux droits lus (`readProjectRights`) **sans** entrer dans les lectures « sautées » : le message « projet lu en
  partie » et le mode « Tous mes projets » ne changent pas pour un compte sans `meetings.get` (témoin `ux-droits-sans-trace.spec.ts`).
- Lecteur `partial` [V relecture] : « Mon travail » saute aujourd'hui `items.list` et `meetings.list` pour un droit `partial`
  (`data.ts:104`, `:122-127`). **PIL-M ne change pas ce comportement** (v3.2, constat M-2 : appeler ces lectures modifierait les
  messages de lecture partielle et les essais « zéro refus » d'autres zones) : pour ce compte, « Ce qui me concerne » est vide et le
  dit. Limite R-8, à reprendre avec la grille (« seulement ce qui le concerne »).
- Rien ne me concerne (fréquent en individuel, où « responsable » est souvent vide) : au premier chargement **avec projets** de la
  personne, l'écran montre « Tous mes projets » ; le mode ainsi choisi est figé pour cette personne (une relecture ne le change pas ;
  un changement de compte le remet à zéro ; sans identité connue, rien n'est figé). Note de repli, calculée sur les données du moment
  (textes construits) : « Rien de ce qui vous concerne ne demande votre attention dans vos projets actifs : tous vos projets sont
  affichés. » ; « …, parmi ce que votre compte peut lire : … » si une lecture est sautée faute de droit ou si les participants ne sont pas
  lisibles ; « Votre compte ou votre nom n'est pas connu de cet écran : tous vos projets sont affichés. » sans identité. En mode « Ce qui me
  concerne », « « Ce qui me concerne » ne couvre que ce que votre compte peut lire. » dans les mêmes cas de droit. Seuls les encarts
  affichés (disposition R-51) comptent.

**Fichiers.** `src/renderer/features/my-work/{data.ts,MyWorkPage.tsx,MyWorkFullList.tsx}` (passage C-3, zone IDENTITE, D-PIL-7) ;
`src/renderer/components/permissions.ts` **non modifié** ; essais `tests/unit-web/pil-mon-travail-moi.test.ts`, `tests/e2e/pil-mon-travail.spec.ts`.

**Essais.** Unitaire : trois personnes ; « me concerne » : seulement les actions, réunions et propositions de Bruno ; « bruno » ne compte
pas ; participant reconnu par compte même si son nom affiché diffère ; individuel : nom du profil ; repli sur « Tous mes projets » avec la
note si rien ne le concerne ; « Tous mes projets » inchangé. e2e : équipe, Bruno voit ses actions en retard puis, au clic, celles de
l'équipe ; aucun refus au journal. **Témoins** (moment A, M-2), à garder verts sans adaptation si possible, sinon adaptation annoncée à leur
responsable : `tests/unit-web/{ux-mon-travail-liste,ux-mon-travail-copie,ux-lecture-limitee,ux-changement-compte,ux-sortie-ecran,audit-identity-copies}.test.ts`,
`tests/e2e/{ux-mon-travail-liste,ux-droits-sans-trace,uc08-lecture-limitee,ux-personnalisation}.spec.ts`. Le mode par défaut « me concerne »
peut changer ce que ces e2e voient à l'arrivée : c'est le point à mesurer d'abord.

**Ordre** (moment A, M-1) : `my-work/**` est dans la même rangée de la file que PIL-P (`pil-PIL-P` → `pil-PIL-M` → `pil-PIL-B`) ; règle O-20 :
PIL-M ne commence qu'après l'**intégration** de PIL-P, sauf réponse contraire de la coordination (D-PIL-17).

### 4.4 PIL-V — Voir tout ce que cela reprend (REV-PI-5 d ; REV-DR-8)

- `phases.decide`, `projects.close`, `baselines.capture` refusés, en équipe, au compte qui **ne lit pas chaque élément vivant du
  projet** et sa fiche. Prédicat « lit chaque élément », jamais « portée `entire` » (règle de REGEN). Message sans oracle : « Décider
  ce jalon demande de voir tous les éléments du projet. »
- **Placement** : dans la décision d'accès (`access.check`) : refus inscrit par `recordDenial` (un événement, celui de l'appel), **pas
  rejoué** pour une opération reçue d'un autre PC (`receivedReplayCovers`). PIL ne touche pas `core/{phases,baselines}.ts`.
- **Une seule fonction** dans `access` (« le compte lit-il chaque élément vivant de ce projet ? », lecture par `itemReader`, raccourci
  par type comme `allOfType`), exposée en port à REGEN et à STU-10 (`projects.migrate`, fiche STU) pour qu'il n'y ait pas deux mises en œuvre du prédicat (D-PIL-2).
- Pourquoi « tout le projet » : la photo reprend tout ; un prérequis peut porter sur un type entier. Un calcul plus fin reste possible.
- Hors champ : `reopen`, `archive`, `plan`, `assignRole` ; mode individuel.
- Serveur commun (REV-DR-7) : même règle à vérifier ; transmis à SD (R-4).

**Fichiers.** `src/backend/modules/access/service.ts` (rang à fixer, ou tranche confiée à UC08, D-PIL-2), essais.

**Essais.** `tests/integration/pil-voir-tout.test.ts` : compte avec les trois droits mais une lecture limitée à un type : trois
`FORBIDDEN`, rien d'écrit, un refus au journal par appel ; lisant tout : trois succès ; lisant tout par une règle (« @moi » partout) :
accepté ; individuel : succès ; décideur attendu (rôle de projet) sans le droit `phases.decide` : refusé (essai laissé à PIL par
la fiche STU) ; opération reçue rejouée telle quelle ; temps sur 1 500 éléments (seuil 1 s à confirmer). Témoins
`phases`, `baselines`, `access-phase-roles` verts.

### 4.5 PIL-CR — Compte rendu en Word ou PDF avec un modèle (REV-RE-4)

**Décidé [D]** : fichier Word ou PDF à partir de la version publiée, avec un modèle de l'organisation, rangé comme document de la
réunion ; l'invité (Paul, prestataire invité **avec son compte**) le reçoit (D-SD-8, Q-DOC). Exemple du propriétaire : « Léa publie le
compte rendu du comité du 12 mars, clique « Créer le fichier », et l'envoie par messagerie au prestataire extérieur ».

**Architecture [P], indépendante de la méthode du projet** (aucune méthode fournie n'a de type de document, §2.5 ; règle 10).
1. **Modèle de compte rendu** : un **genre de modèle nouveau** de la bibliothèque de documents (« Compte rendu de réunion »), non
   rattaché à une méthode ni à un type, géré par Admin et Responsable (REV-DO-1), importable depuis le fichier Word de l'organisation
   (inspection du contenu actif existante). Ses balises ne peuvent **que** désigner la réunion et sa version publiée : `reunion.titre|
   date|lieu|type|reference`, `projet.nom|code`, `cr.version|publie_le|publie_par|motif`, listes `cr.sections` (titre, texte) et
   `cr.participants` (tirée de la section « participants » **publiée**, pas des participants actuels), `generation.*`. Le nom et le
   code du projet ne sont pas dans `meetings.get` : ils demandent `projects.get` ; le bouton n'est proposé que si cette lecture est
   permise (vérifiée avant, sans refus tracé), sinon le modèle par défaut s'en passe. Aucune source d'élément du projet : le fichier ne peut rien contenir de plus que la
   version publiée, que tout lecteur de la réunion lit déjà telle quelle (D-UC08-7 (1)) ; **par construction**, pas de fuite nouvelle
   (N3) ni de changement de domaine (N4 : le fichier est une pièce de la réunion, pas un document du domaine « Documents »).
   Modèle par défaut fourni (neutre, sans charte), ajouté par la bibliothèque (clé de bibliothèque) et présélectionné quand l'espace
   n'en a pas d'autre. Les sources non permises sont refusées **à la liaison** (`setBindings`) **et à la publication** du modèle (l'import
   ne stocke que les emplacements). Impacts à inscrire au contrat (D-PIL-11) : aujourd'hui la publication exige un rattachement à une
   méthode (`requireAssociation`, `documents/service.ts:694-700`, `:1240`), `validateBindingsOf` répond « Modèle sans association »
   (l. 1201-1214), `validateBindings` exige une définition de méthode (`sources.ts:194`), `previewTemplate` prévisualise sur un projet ;
   il faut un genre de modèle, une migration de `document_templates` (SD), un aperçu sur une réunion et l'écran des modèles
   (`TemplatesPage`, FORMATS).
2. **Création, en deux opérations de premier niveau** (un appel imbriqué ne serait jamais capté pour la copie entre PC :
   `documents` n'a pas de `replication`, `dispatcher.ts:74`, `:201-206` ; `FilesPort`, `modules/types.ts:610-614`) :
   (a) `documents.renderMinutesFile({ meetingId, version, templateId, format: 'docx' | 'odt' | 'pdf' })` : lit la version publiée par
   `app.call('meetings.get')` **avec les droits du compte** (même vue que l'écran), remplit le modèle, dépose le fichier par
   `ctx.files.stage` et rend un `fileRef` ; aucune écriture dans l'espace ; (b) l'écran appelle ensuite
   `meetings.addAttachment({ meetingId, projectId, fileRef })`, opération ordinaire, contrôlée et captée. Nom : `CR-<référence>-v<n>.<ext>`.
   Une pièce générée est **marquée** comme telle (colonne d'origine, version du compte rendu, format, empreinte : migration du module
   réunions, D-PIL-15) ; une seconde demande pour la même version et le même format rend la pièce existante ; deux PC qui la créent
   hors ligne donnent deux pièces, signalées identiques par l'empreinte [limite].
3. **Fixé, pas immuable** [V relecture] : une pièce jointe s'ouvre en place (`SessionPanel.tsx:164`), posée sans lecture seule
   (`meetings/service.ts:930`), et une modification n'est vue que si la taille change (l. 389-391). PIL-CR-2 ouvre la pièce générée en
   **lecture seule** (copie temporaire) et affiche la version du compte rendu et l'empreinte ; `generation.*` (date) empêche une
   recréation identique au bit près, ce qui est dit. La version publiée (`meeting_minutes`) reste la seule référence immuable.
4. **PDF** : par LibreOffice installé, fidèle au modèle (comme `documents.exportPdf`). Sans LibreOffice, Word et ODT restent possibles et
   l'écran le dit ; pas de PDF à mise en page fixe (option non retenue). Limite inscrite à l'écart EC-05 (formats des suites, conversion
   facultative) ou à un écart nouveau (D-PIL-14).
5. **Droits** : créer le fichier = « Modifier » sur les réunions (ajouter une pièce, comme publier, REV-RE-5 a) ; lire = lire la
   réunion (pièce de la réunion). Clé du catalogue au groupe `meetings`, portée la réunion (tour de file, D-PIL-8). Bouton absent sans
   droit (règle de PIL-B).
6. **Interface** : `MinutesPanel`, sur une version publiée : « Créer le fichier… » (Word, ODT, PDF ; modèle) ; le fichier apparaît dans
   les pièces jointes, d'où on l'ouvre ou l'**exporte** hors de l'espace pour l'envoyer. L'export d'une pièce jointe **n'existe pas**
   (`SessionPanel.tsx:140-170` : Ouvrir, Retirer, Rétablir) : méthode nouvelle `meetings.exportAttachment({ id, targetPath, overwrite })`
   (lecture de la réunion, remplacement après confirmation R-41, `meetings/**`, clé du catalogue), utile à toute pièce jointe (D-PIL-15).
7. **Invité** : la remise des pièces jointes à l'invité n'est pas construite **sur le PC** (`reach.ts:108-109`) ; le serveur commun
   sert déjà leur contenu aux invités (fiche SD l. 475, 2529) : Paul ne reçoit le fichier dans le
   logiciel que lorsqu'elle le sera. C'est un **écart à construire** (D-SD-8 la décide déjà), pas une réduction : demande D-PIL-12 (SD et
   UC08). En attendant, Léa l'exporte et l'envoie (usage principal de REV-RE-4).
8. Équipe : « en attente du serveur » (D-SD-16) : un fichier ne se crée que pour une version numérotée.

**Fichiers [P].** CR-1 : `src/core/documents/**` (balises, modèle par défaut ; FORMATS, C-3), `src/renderer/features/documents/TemplatesPage.tsx`
et voisins (FORMATS, C-3), `src/backend/modules/documents/**` (SD, C-3, migration de `document_templates`), `src/core/contracts/api/documents.ts`
(COORD). CR-2 : `src/backend/modules/meetings/**` (marque des pièces générées, `meetings.exportAttachment` ; C-3 COORD),
`src/core/contracts/api/meetings.ts` (COORD), `src/renderer/features/meetings/{MinutesPanel,SessionPanel}.tsx` (U, C-3), tour sur `catalog.ts`.

**Essais [P].** Intégration : fichier rempli depuis la version 2 (pas le brouillon, pas la version 1) ; DOCX relu, balises remplies, sauts
de ligne gardés ; source d'élément refusée à la liaison et à la publication ; pièce jointe créée une fois par version et format ; compte sans
« Modifier » sur les réunions refusé ; compte qui ne lit pas la réunion refusé ; PDF sans LibreOffice : refus explicite ; `addAttachment`
captée (copie entre PC) ; (§4.6 fait foi : opération `createMinutesFile` unique, export direct) ; participants tirés de la version publiée même après un
changement des participants ; export d'une pièce avec confirmation de remplacement ; ouverture en lecture seule. e2e (application de bureau) : Léa publie, crée le Word, l'exporte ; PDF si LibreOffice présent.

### 4.6 PIL-CR-0 — Proposition de contrat pour la coordination (D-PIL-11, D-PIL-15) — v2.1

Statut : **proposition [P] de PIL**, v2.1 du 2026-10-23 : v1 « à réviser » (K1 à K13, §12), v2 « approuvée sous réserves » (L1 à L12,
§13), réserves intégrées ici ; **prête à transmettre**. **Cette section fait foi sur §4.5** pour tout ce qui diffère (sources, unicité,
rangement, PDF). La coordination écrit le contrat (REP §3, point 10) ; accord de SD sur `documents/**` (migrations, copie des modèles entre
PC, T4/T4p) et de FORMATS sur `core/documents/**` avant PIL-CR-1.

Faits [V] : `document_templates` (`documents/migrations.ts:11-23`, `method_key`/`type_key` `NOT NULL`, `''` = « non associé » depuis
0002, l. 100-101) ; `bindingSchema` (`contracts/api/documents.ts:434-444`, liste : `typeKey` et `filter` obligatoires) ; `meeting_minutes`
fige la clé du type, les sections, la date et l'auteur de publication, le motif et l'empreinte (`meetings/migrations.ts:78-88`), **pas** le
titre ni les champs de la réunion ; `addAttachment` exige un projet modifiable et une réunion non annulée (`meetings/service.ts:252-255`)
et c'est un `strictObject` (`contracts/api/meetings.ts:339`) validé au rejeu avec le même schéma (`dispatcher.ts:188-198`) ;
`ctx.files.stage` écrit dans `files/.contents/` sans ramasse-miettes (`content-store/store.ts:377-431`) ; le parcours « contenu déposé puis
appel imbriqué hors opération » est celui de `modules/types.ts:605-615`, employé par `meetings/service.ts:917-918` ; **aucun moyen existant
ne distingue cet appel imbriqué d'un appel de l'interface** (`runOutsideCall` sort du contexte, `call-context.ts:120-122` ; opération neuve
de profondeur 0, `dispatcher.ts:200`, `:235` ; `ServiceOperationKind` fermé, `call-context.ts:17`) ; `previewTemplate` est de clé
`templates`, portée projet facultative (`catalog.ts:292`) ; aucune méthode `meetings.openAttachment` (ouverture par `shell.openPath`,
`SessionPanel.tsx:164`) ; `documents.exportPdf` et `exportView` n'écrivent rien au journal (`conversions.ts:86-99`, `export-view.ts:72-139`).

1. **Genre de modèle `minutes`.** Colonne `usage` (`'document' | 'minutes'`, défaut `'document'`) sur `document_templates`, par une
   migration **nouvelle dont le numéro est fixé par SD et le registre** au moment A de CR-1 (`documents.0004` à `0010` sont déjà prévus par
   SD ; entrée ajoutée à `INTEGRATED` de `migrations-frozen.test.ts` par la coordination) ; `usage` inscrit dans les tables répliquées et
   locales des tranches T4/T4p de SD. Un modèle `minutes` n'est jamais « non associé ». **Filtrage à la source** (L4) :
   `documents.listTemplates` rend `usage = 'document'` par défaut, `usage: 'minutes'` sur demande ; ni les packs (`packs/service.ts`, zone G)
   ni les extensions (`CreateDialog`, `extensions/service.ts`, zone N) ne sont modifiés : ils ne voient plus les modèles `minutes`. Écart
   inscrit (règle 10, L12) : modèles `minutes` hors des packs et des extensions en v1. `copyTemplate` et `addFromLibrary` **héritent** de
   `usage` (jamais changé par la copie) ; deux modèles `minutes` sont « même cible » pour `copyTemplate`, qui garde donc leurs
   correspondances (`documents/service.ts:1033-1038` les perdrait sinon, L3) et refuse `methodKey`/`typeKey` sur une copie `minutes` ;
   `LibraryEntry.usage` ajouté ; `associateTemplate` refuse un modèle `minutes`. Formats permis : **DOCX et ODT seulement**, sans contenu
   actif (refus à `importTemplate` **et** à `importTemplateVersion`, K11).
2. **Balises d'un modèle `minutes`** — catalogue fermé et indépendant du type de réunion configuré :
   - figées par la publication : `cr.version`, `cr.publie_le`, `cr.publie_par`, `cr.motif`, `cr.empreinte`, `cr.type` (**clé** du type
     figée, **libellé actuel** de la configuration, L8), `cr.section.<genre>` (texte de la section publiée de ce genre, parmi
     `MINUTES_SECTION_KINDS`, `meetings.ts:34` ; plusieurs sections du même genre : jointes dans l'ordre ; aucune : valeur manquante,
     signalée dans le `GenerationReport`) ;
   - liste, **sans changement de schéma** (L2) : `kind: 'list'` avec la valeur réservée `typeKey: 'cr.sections'` (impossible comme clé de
     type, `KEY_PATTERN`, `method.ts:21`), `filter: 'all'` imposé, colonnes `section.titre`, `section.texte` ; rien n'est perdu à
     `importTemplateVersion` ni à la copie ;
   - **valeurs actuelles, dites comme telles** dans l'aide de l'écran des modèles : `reunion.titre`, `reunion.reference`, `reunion.date` ;
     **aucun** champ libre de la réunion (`reunion.champs.*` retiré : `participants` y rendrait les participants actuels, K5) ;
   - existantes réutilisées : `project.name`, `project.code`, `generation.date`, `generation.author` (pas de doublon français, K12) ;
   - fonctions propres à `minutes` dans `core/documents/sources.ts` : `minutesSourceCatalog()`, `validateMinutesBindings()`,
     `buildMinutesRenderModel()` ; méthode de catalogue `documents.minutesSources` (sans méthode ni type) pour l'écran des modèles ;
   - toute autre source refusée à `setBindings`, à la validation et à la publication d'un modèle `minutes` ; `cr.*` et `reunion.*` refusées
     dans un modèle `document`.
3. **Aperçu.** Mode `'meeting'` de `previewTemplate` (`meetingId`, `version`) : la réunion est lue par `app.call('meetings.get')` **avec les
   droits du compte** (un gestionnaire de modèles ne lit pas un compte rendu qu'il ne lit pas, K8) ; valeurs d'exemple sinon ; aperçu en
   mode projet refusé pour un modèle `minutes`.
4. **Modèle par défaut.** Entrée de bibliothèque `generique.compte_rendu_reunion` v1 (`usage = 'minutes'`, DOCX) : titre, référence et date
   de la réunion (valeurs actuelles), type publié, version, date et auteur de publication, motif, tableau des sections, pied « Compte rendu
   publié, version n, empreinte … ». Utilisé sans copie quand l'espace n'a aucun modèle `minutes` publié ; sinon l'écran propose les
   modèles `minutes` publiés, le plus récemment publié présélectionné, et le défaut en dernier.
5. **Création et rangement : une seule opération serveur** `documents.createMinutesFile({ meetingId, version, templateId: id | null,
   format: 'docx' | 'odt' | 'pdf' })` → `{ attachment, minutesVersion, template: { id | null, name, version }, converter, report }`. Étapes :
   - lecture par `app.call('meetings.get')` (droits du compte) ; `project.*` seulement si le modèle l'emploie, lecture **décidée à blanc**
     par `session.checkServiceWrite` (moyen déjà employé par `documents/service.ts:2577`, `:2627` ; pas de copie de `portfolio/reads.ts`,
     L7), puis valeur manquante si refusée (K8) ;
   - **avant tout dépôt** (L5) : `app.checkAccess('meetings.addAttachment')` et `editable.content` de la réunion lue, pour qu'un refus
     prévisible ne laisse aucun contenu déposé ;
   - rendu dans un dossier privé (`mkdtemp`, 0700) avec le nom final `CR-<référence>-v<n>.<ext>` (nettoyé ; `stage` prend le nom de base,
     K13), retiré en `finally` ; PDF par LibreOffice (délai et taille du convertisseur existants : 120 s, 50 Mio) ; borne de la pièce jointe
     (100 Mio) ;
   - puis `ctx.files.stage` et `session.outsideOperation(() => ctx.app.call('meetings.addAttachment', { meetingId, projectId, fileRef,
     generated }))` : l'appel imbriqué est contrôlé (droits du compte : « Modifier » sur la réunion) et **capté** pour la copie entre PC.
   - Marque `generated = { minutesVersion, format, templateId, templateVersion, sha256 }` : faute de moyen pour distinguer l'appel imbriqué
     (faits ci-dessus, L1), **marque déclarative** [P], contrôlée en cohérence par `addAttachment` (`generated.sha256` = empreinte du
     `fileRef` ; version publiée existante de cette réunion ; format égal à l'extension) et montrée « déclarée » à l'écran. Variante pour la
     coordination : une nature de service « document » (contrat `call-context.ts`) qui rendrait la marque prouvée. Un PC d'ancienne version
     refuse (`VALIDATION`) une opération reçue qui porte `generated` (L11) : à décider avec SD (version du protocole, ou méthode nouvelle
     `meetings.addGeneratedAttachment`).
   - Clé du catalogue : groupe `meetings`, **écriture**, portée `item('meetingId')` (K2 : un refus arrive avant tout dépôt).
   - **Unicité** contrôlée à l'origine seulement, **jamais au rejeu** : même (version, format, modèle, version du modèle) → la pièce existante
     (non retirée) est rendue, avec **ses valeurs de création** (les valeurs actuelles `reunion.*`, `project.*` ont pu changer depuis) ; deux
     PC hors ligne, ou deux appels simultanés sur un même PC, peuvent en créer deux, montrées comme telles (K4, L9).
   - Limite (L5) : un échec de `addAttachment` après le dépôt (réunion annulée entre-temps) laisse un contenu déposé sans ramasse-miettes,
     comme la forme `sourcePath` actuelle (`meetings/service.ts:910-918`).
6. **Export direct** `documents.exportMinutesFile({ meetingId, version, templateId, format, targetPath, overwrite?: boolean })` → `{ path,
   sha256, size, replaced }` : même rendu, écrit **hors de l'espace** seulement (R-41 : remplacement avec `overwrite`), clé **lecture** de la
   réunion ; permis sur un **projet clos ou archivé** ou une réunion annulée, où le rangement est impossible (K9) ; **aucune trace au
   journal**, comme `exportPdf` et `exportView` : une méthode de lecture n'écrit rien (L6).
7. **Pièces jointes générées** (D-PIL-15, zone réunions) : colonnes de la marque par une migration du module réunions (numéro fixé avec UC08
   et SD T0m ; `meetings.0004` d'UC08 retirée avec ACC-1b, L10) ; `Attachment.generated` à l'écran ;
   `meetings.exportAttachment({ id, targetPath, overwrite? })` lit les octets **dans le magasin** (`FilesPort.pathOf`, empreinte de la ligne),
   pas le fichier posé (K10) ; `meetings.attachmentPathToOpen({ id })` → `{ path, readOnly }` sur le modèle de `documents.pathToOpen`, copie
   temporaire en lecture seule pour une pièce générée (K1). Clés : lecture, portée la réunion.
8. **Erreurs** (`PosError`) : version absente ou non numérotée (D-SD-16 « en attente du serveur ») `NOT_FOUND` / `CONFLICT` ; modèle non publié
   ou d'un autre usage `VALIDATION` ; format différent du modèle (`docx`/`odt`) `VALIDATION` ; PDF sans convertisseur `UNSUPPORTED` (message
   de `converterStatus`, EC-05) ; délai ou taille du convertisseur `UNSUPPORTED` ; projet en lecture seule ou réunion annulée : refus de
   `createMinutesFile` avec renvoi vers l'export direct.
9. **Écrans et aide** : `TemplatesPage` (FORMATS) : choix de l'usage à l'import, aperçu « sur une réunion », aide des balises (valeurs
   figées / actuelles) ; `MinutesPanel` : « Créer le fichier… » et « Exporter… » sur une version publiée ; guide chapitre 9 (file
   `docs/guide/**`, D-PIL-6).

Essais prévus (CR-1, CR-2) : §4.5 « Essais », plus : migration `usage` sur un espace existant (modèles gardés `document`) ; modèle `minutes`
exclu de `listTemplates` par défaut (donc des packs et des extensions) ; copie qui garde `usage` et ses correspondances ; liste
`cr.sections` gardée par `importTemplateVersion` ; source d'élément refusée à la publication d'un `minutes`, `cr.*` refusée dans un
`document` ; aperçu refusé à qui ne lit pas la réunion, aperçu en mode projet d'un `minutes` refusé ; `createMinutesFile` refusé avant tout
dépôt sans « Modifier » (aucun contenu orphelin) ; échec de `addAttachment` après dépôt (limite) ; marque incohérente (empreinte
différente) refusée ; rejeu d'une création sur un second PC (pas de `CONFLICT`) ; export direct d'un projet clos ; `exportAttachment` d'une
pièce modifiée sur le disque (octets du magasin) ; ouverture en lecture seule ; modèle DOCM refusé à l'import et à `importTemplateVersion`.

---

## 5. Zone demandée au registre (moment A, par la coordination)

| Chemin | Responsable actuel [V registre] | Demande |
|---|---|---|
| `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx` | COORD (UC20, UC22, UC19), écrans confiés à U (CH-48) | PIL |
| `src/renderer/shell/WorkspaceLayout.tsx` | U (CH-48) | C-3 (PIL-P : pose du contexte) |
| `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` | E clos / COORD, U | C-3 (PIL-B) |
| `src/renderer/components/FieldInput.tsx` ; `PersonInput.tsx`, `people-context.tsx` (nouveaux) | U (CH-48) | C-3 / PIL (PIL-P) |
| `src/renderer/features/my-work/**` | IDENTITE (`ERGO.mon-travail`, branche absente du dépôt) | transfert (D-PIL-7) |
| `src/backend/modules/access/service.ts` | file de passage (UC08…) | rang pour PIL-V, ou PIL-V confiée à UC08 (D-PIL-2) |
| `src/core/documents/**` (balises, modèle par défaut), `src/backend/modules/documents/**` | FORMATS ; SD | C-3 au moment A de PIL-CR-1 |
| `src/renderer/features/documents/TemplatesPage.tsx` et voisins | FORMATS | C-3 au moment A de PIL-CR-1 |
| `src/backend/modules/meetings/**`, `src/renderer/features/meetings/{MinutesPanel,SessionPanel}.tsx` | COORD (C-3 UC08), U | C-3 au moment A de PIL-CR-2 |
| `tests/unit-web/pil-*`, `tests/integration/pil-*`, `tests/e2e/pil-*` | — | PIL |

PIL ne touche ni `core/{phases,baselines}.ts`, ni `permissions.ts`, `catalog.ts`, `presets.ts`, `decision.ts`, `designation.ts`, ni
`portfolio/**` backend, hors d'un tour inscrit.

## 6. Demandes au coordinateur

| Id | Statut | Demande | Bloque |
|---|---|---|---|
| D-PIL-0 | accepté (REP §3, 0) | Dérogation au plan de reprise (d) pour PIL-P, PIL-M, PIL-B avant le contrat de la grille (écrans sur les permissions effectives, vocabulaire neutre). | PIL-P, M, B |
| D-PIL-1 | reporté au contrat de la grille (REP §3, 1) | Contrat de la grille, ligne « Phases, jalons et clôture » : Voir = `phases.overview`, `projects.closureOverview`, `baselines.list`, `baselines.compare` ; Modifier = `phases.plan`, `phases.assignRole`, `baselines.capture`, `projects.archive`, `projects.unarchive` ; Valider = `phases.decide`, `projects.close`, `projects.reopen`. Capacités : ligne « Budget et charge » (`portfolio.setCapacity` : portée espace). Garder « cible projet : `partial` ⇒ refus » ou le dire. | notes définitives de PIL-B |
| D-PIL-2 | accepté (REP §3, 2) : après `uc08-RO-2`, fonction unique | PIL-V dans `access.check` : rang dans la file d'`access/service.ts`, ou tranche UC08. Une seule fonction « lit chaque élément vivant du projet » dans `access`, exposée en port à REGEN. | PIL-V |
| D-PIL-3 | accepté, lecture réversible (REP §3, 3) | « Me concerne » = désignation de la grille + réunions dont on est participant ; une décision dont on est seulement décideur n'y figure pas. À porter au propriétaire si REV-PI-5 c l'exige. | rien |
| D-PIL-4 | proposition | Champ `person` → référence de compte (renommage) : changement de contrat partagé, hors PIL. | rien |
| D-PIL-5 | proposition | `Participants.tsx` : proposer les comptes par `selectableAccounts` revient à **inviter** un compte (lecture invité ouverte) ; à décider par la zone réunions. | rien |
| D-PIL-6 | accepté (REP §3, 6) | Tour dans la file de `docs/guide/**` (chapitres 5 et 9) après les tranches. | fin |
| D-PIL-7 | transfert refusé, passage accepté (REP §3, 7) | Transfert de `src/renderer/features/my-work/**` (`ERGO.mon-travail`) à PIL. | PIL-M |
| D-PIL-8 | accepté sur le principe (REP §3, 8) | Clés du catalogue (§4.6 v2.1) : `documents.createMinutesFile` (groupe `meetings`, écriture, `item('meetingId')`), `documents.exportMinutesFile`, `documents.minutesSources`, `meetings.exportAttachment`, `meetings.attachmentPathToOpen` (lecture) : tour dans la file de `catalog.ts`. | PIL-CR-2 |
| D-PIL-10 | proposition | `phases.assignRole` : refuser un compte désactivé ou un nom différent du compte (`core/phases.ts`, COORD). | rien |
| D-PIL-11 | reporté au moment A de PIL-CR-0 (REP §3, 10) : proposition §4.6 v2.1 prête | Contrat COORD selon §4.6 v2.1 : `usage` des modèles (migration numérotée avec SD), balises figées ou actuelles, liste `typeKey: 'cr.sections'`, `documents.createMinutesFile`, `documents.exportMinutesFile`, `documents.minutesSources`, aperçu « sur une réunion », filtrage de `listTemplates` ; variante « nature de service document » (`call-context.ts`). | PIL-CR-0, CR-1 |
| D-PIL-12 | transmis à UC08 et SD (REP §3, 11) | Écart : remise des pièces jointes de la réunion à l'invité **sur le PC** (D-SD-8 ; `reach.ts:108-109` ; le serveur commun les sert déjà, fiche SD l. 475, 2529), dont le fichier du compte rendu. À attribuer (SD, T5 ; UC08, FIP-b). | Paul le reçoit dans le logiciel |
| D-PIL-13 | information | À STU : PIL-P n'active la liste des comptes que sous le contexte de la page du projet ; le Studio n'en a pas. | rien |
| D-PIL-14 | rattaché à EC-05 (REP §3, 13) | Écart : PDF du compte rendu impossible sans LibreOffice (EC-05 ou écart nouveau). | rien |
| D-PIL-15 | reporté au moment A de PIL-CR-2 (REP §3, 14) : proposition §4.6 v2 | Contrat COORD et C-3 `meetings/**` : marque des pièces jointes générées (origine, version du compte rendu, format, empreinte ; migration du module réunions) et méthode `meetings.exportAttachment({ id, targetPath, overwrite })`. | PIL-CR-2 |
| D-PIL-17 | en attente d'une réponse | Rangée de la file « PIL » (registre l. 609) : PIL-P, PIL-M et PIL-B touchent des fichiers **disjoints** ; la file vaut-elle fichier par fichier (PIL-M libre dès maintenant sur `my-work/**`) ou rangée entière (PIL-M après l'intégration de PIL-P, règle O-20) ? D'ici la réponse, PIL applique la rangée entière. | PIL-M, PIL-B |
| D-PIL-18 | accepté (REP-20261025-POINT-0158 §3) : avant `sd-T0j` | Rang de la tranche **`pil-PIL-B7`** (déplacer `usePilotRights` et `NoRightNote` de `PhasesTab.tsx` vers `src/renderer/components/`, imports des cinq écrans du pilotage ; aucun changement de comportement ; essais existants de PIL-B) dans la file des écrans du pilotage : avant `sd-T0j`, qui n'est pas lancée, ou après elle. | PIL-B7 |
| D-PIL-19 | accepté (REP-20261025-POINT-0158 §3) : avant `uc08-RO-2` | File d'`access/service.ts` : `uc08-RO-2` n'est pas lancée (branche UC08 sans commit au-delà de l'assemblage `08b92ae4`) ; `pil-PIL-V` peut-elle passer avant elle (fichiers disjoints dans `access/service.ts` : `check`, `recordDenial`, une fonction nouvelle « lit chaque élément vivant du projet »), ou attendre ? REGEN (intégrée) a son prédicat dans `documents/service.ts` : PIL-V écrit la fonction unique dans `access` et `uc08-REGEN-P` la branchera (rangée de `documents/service.ts`). | PIL-V |
| D-PIL-16 | information | À UC08 et STU : la fonction « lit chaque élément vivant du projet » de PIL-V sert aussi REGEN et STU-10 (`projects.migrate`). | rien |

D-PIL-9 (v2) est **retirée** : `'partial'` vaut déjà refus certain pour les méthodes à cible projet (§2.1).

Questions au propriétaire : **aucune** à ce stade. Choix montrés au rapport : nom enregistré plutôt qu'identifiant ; PDF seulement avec
LibreOffice ; fichier du compte rendu en pièce jointe de la réunion, remise à l'invité à construire ; « me concerne » sans les décisions
dont on est seulement décideur.

## 7. Risques et limites

- R-1 : nom exact pour « me concerne » et la charge (atténué par PIL-P).
- R-2 : renommage d'un compte (D-PIL-4).
- R-3 : si la grille rend un jour `'partial'` pour une vraie condition sur une méthode à cible projet, PIL-B cacherait un bouton permis ;
  l'essai `pil-cible-projet` le signalera.
- R-4 : PIL-V et le serveur commun (REV-DR-7) ; D-SD-16 : à transmettre à SD.
- R-5 : coût de PIL-V sur un gros projet (mesuré dans l'essai).
- R-6 : PDF impossible sans LibreOffice (écart D-PIL-14).
- R-7 : Paul ne reçoit le fichier dans le logiciel qu'après l'écart D-PIL-12 ; PIL-CR ne pourra pas être déclarée finie avant.
- R-8 : un compte dont la lecture dépend d'une règle pourrait n'avoir rien dans « Mon travail » (§4.3, à confirmer par l'essai).
- R-9 : pièce générée modifiable une fois ouverte hors du logiciel (§4.5-3).

## 8. Suite

Inscription de la zone par la coordination et réponses aux demandes ; puis PIL-P (moment A,
contrôle des chevauchements, essais capables d'échouer, relecture hostile, `npm run verify`, identifiant dans le titre du commit).

## 9. Relecture hostile de la v1 (2026-10-23) et suites

Verdict « à réviser ». Constats et traitement en v2 :

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| 1 | bloquant | Invité : pièces jointes non remises | v2 : document géré relié `produced_by` ; **rouvert en v3** (retour à la pièce jointe, N1), traité comme écart D-PIL-12 ; essai invité limité à `documents.get` ; R-7 |
| 2 | majeur | FRR et E2-b intégrées (`45794a5f`) | Corrigé §2.5, §2.6 |
| 3 | majeur | R-CR-1 mal fondé ; vraie fuite = sources d'éléments dans un modèle importé ; REGEN non appliqué | Corrigé §4.5-5, -6 |
| 4 | majeur | `'partial'` = aussi « accordé ailleurs » (sonde exécutée) | §2.1, D-PIL-9, essai « Léa sur Voirie » |
| 5 | majeur | « Un seul refus tracé » impossible dans un service | PIL-V placée dans `access.check` (§4.4) |
| 6 | majeur | Rejeu reçu | Idem (`receivedReplayCovers`) + essai |
| 7 | majeur | `core/{phases,baselines}.ts` partagés avec SD | PIL n'y touche plus |
| 8 | majeur | Plan : après le contrat de la grille | D-PIL-0 ; vocabulaire neutre |
| 9 | majeur | `designatedOn` limitée au trait `action` ; troisième sens | « me concerne » = définition de la grille ; D-PIL-3 |
| 10 | majeur | Participants absents de `MeetingSummary` | `meetings.get` pour les réunions de la semaine (§4.3) |
| 11 | majeur | `FieldInput` dans neuf écrans ; source des noms | Noms d'éléments retirés ; changement dans `FieldInput` seul |
| 12 | majeur | Usage « Compte rendu » = changement de contrat ; pièce jointe depuis `documents` non répliquée | **Rouvert en v3** (P1), traité en v3.1 par deux opérations de premier niveau ; v2 : Plus d'usage nouveau ni de pièce jointe : type de document de la méthode (§4.5) ; D-PIL-11 |
| 13 | mineur | Essai Valideur/Archiver déjà vert ; cas manquants | Essais complétés (§4.1) |
| 14 | mineur | Raccourci par type | Corrigé (§4.4) |
| 15 | mineur | Lecteur partiel ≠ refus certain ; message oracle | Corrigé (§4.1, §4.4) |
| 16 | mineur | Multiligne déjà géré | Corrigé (§2.5) |
| 17 | mineur | PDF sans modèle = option non retenue ; `ctx.print` hors bureau | PDF fixe retiré (§4.5-4) |
| 18 | mineur | UC mal étiquetés | Corrigé (§3) |
| 19 | mineur | Identifiant de session | Corrigé (en-tête) |
| 20 | mineur | `assignRole` : compte désactivé ; D-PIL-5 = inviter | D-PIL-10 ; D-PIL-5 reformulée |
| 21 | mineur | `pilot-rights.ts` intenable | `permissionsFor` dans `permissions.ts` (C-3) |
| 22 | mineur | Persona Paul | Paul sans compte = fichier exporté (§4.5) |
| 23 | mineur | Estimations sans attentes | §3 : attentes nommées, non estimées |

## 10. Seconde relecture hostile (v2, 2026-10-23) et suites

Verdict « à réviser » ; deux sondes exécutées par le relecteur. Traitement en v3 :

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| N1 | bloquant | Aucune méthode fournie n'a de type de document : PIL-CR inutilisable | Modèle de compte rendu propre, sans méthode ni type ; fichier en pièce jointe (§4.5) |
| N2 | majeur | `produced_by` réservé ; `generate` sans réunion ; listes à `typeKey` | Plus de `produced_by` ni de `generate` ; méthode nouvelle et schéma de balises au contrat (D-PIL-11) |
| N3 | majeur | « Type qui sert au compte rendu » indéfini | Genre de modèle distinct, balises restreintes par construction |
| N4 | majeur | Lecture par le domaine Documents sans voir la réunion | Le fichier est une pièce de la réunion : lu par qui lit la réunion |
| N5 | majeur | Versions du document ≠ version publiée | Pièce jointe immuable, version et empreinte dans le nom et le pied |
| N6 | majeur | `partial` = refus certain pour les méthodes à cible projet ; D-PIL-9 inutile | D-PIL-9 retirée ; `readProjectRights` ; essai `pil-cible-projet` |
| N7 | mineur | `FieldInput` dans le Studio ; coût ; `datalist` en e2e | Contexte posé par `ProjectPage`, Studio exclu ; une lecture par écran ; nom tapé en e2e ; D-PIL-13 |
| N8 | mineur | Participants : comparaison, `meetings.get`, mode individuel | Précisé (§4.3) ; essai lecteur partiel |
| N9 | mineur | Deux mises en œuvre du prédicat | Une fonction dans `access`, port pour REGEN (D-PIL-2) |
| N10 | mineur | Dépendances SD absentes | §3 (T5, FIP-b, D-PIL-12) |
| N11 | mineur | Repères faux | Corrigés (§2.1) |
| N12 | mineur | Persona Paul | Paul = invité avec compte ; Sophie = sans compte |
| N13 | mineur | PDF sans LibreOffice = écart | D-PIL-14 |
| N14 | mineur | « Modifier : dates, référence, archiver » marqué [D] | Marqué [P] (§1.1) |

## 11. Troisième relecture hostile (v3, 2026-10-23) et suites

Verdict « approuvée sous réserves » (aucun bloquant). Traitement en v3.1 :

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| P1 | majeur | Pièce jointe par appel imbriqué jamais captée ; `projectId` exigé | Deux opérations de premier niveau : rendu (`fileRef` par `ctx.files.stage`) puis `meetings.addAttachment` (§4.5-2) |
| P2 | majeur | Export d'une pièce jointe inexistant | `meetings.exportAttachment` (D-PIL-15, §5) |
| P3 | majeur | Modèle sans méthode non publiable ; refus « à l'import » incohérent ; modèle par défaut | Impacts listés (§4.5-1, D-PIL-11) ; refus à la liaison et à la publication ; CR-0 et CR-1 réestimées |
| P4 | majeur | Assistant de création de projet hors `ProjectPage` | Contexte posé par `WorkspaceLayout`, Studio vidé ; essai sur l'assistant (§4.2) |
| P5 | mineur | « Mon travail » vide pour un lecteur `partial` | Lectures appelées sur `partial` ; limite R-8 ; essai corrigé (§4.3) |
| P6 | mineur | Pièce jointe modifiable ; participants actuels | Ouverture en lecture seule ; participants de la version publiée ; R-9 |
| P7 | mineur | Nom et code du projet hors `meetings.get` | Lecture `projects.get` vérifiée avant le bouton (§4.5-1) |
| P8 | mineur | Pièce générée non identifiable ; écart invité côté PC | Marque des pièces générées (D-PIL-15) ; D-PIL-12 resserrée |
| P9 | mineur | Lignes 1 et 12 du §9 périmées | Annotées |
| P10 | mineur | STU-10 consomme le prédicat ; essai « décideur sans droit » | D-PIL-16 ; essai ajouté (§4.4) |
| P11 | mineur | Têtes de branches ; relecture de la liste des comptes | §2.6 à jour ; essai complété (§4.2) |

## 12. Relecture hostile de PIL-CR-0 v1 (2026-10-23) et suites

Verdict « à réviser » (aucun bloquant, 9 majeurs). Traitement en §4.6 v2 :

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| K1 | majeur | `meetings.openAttachment` inexistante | `meetings.attachmentPathToOpen` (point 7) |
| K2 | majeur | `stage` écrit dans l'espace, sans ramasse-miettes : rendu « lecture » = contenus orphelins | Opération serveur unique, clé écriture, refus avant `stage` (point 5) |
| K3 | majeur | Marque `generated` déclarée par l'écran | Posée par le serveur ; refusée sur un appel direct (moyen à vérifier en CR-1, sinon « déclarative ») |
| K4 | majeur | `CONFLICT` au rejeu ; identité au bit près | Unicité à l'origine seulement, clé (version, format, modèle, version du modèle) |
| K5 | majeur | Valeurs actuelles de la réunion ; catalogue dépendant du type | Balises figées ou dites actuelles ; `cr.section.<genre>` ; `reunion.champs.*` retiré |
| K6 | majeur | `''` = non associé ; copie, bibliothèque, packs, liaison nouvelle perdue | Exclusion des filtres, héritage d'`usage`, `LibraryEntry.usage`, liste `cr.sections` sur `kind: 'list'` |
| K7 | majeur | Numéros de migration déjà prévus par SD et UC08 ; T4/T4p | Numéros fixés avec SD, UC08 et le registre ; `usage` dans T4/T4p |
| K8 | majeur | Aperçu de clé `templates` ; `projects.get` refusé tracé | Aperçu aux droits du compte ; lecture du projet décidée à blanc |
| K9 | majeur | Projet clos : ni rangement ni export | Export direct hors de l'espace (point 6) |
| K10 | mineur | Octets de l'export | Lus dans le magasin |
| K11 | mineur | Contenu actif d'un modèle | DOCX/ODT sans contenu actif |
| K12 | mineur | §4.5/§4.6/§6 divergents ; balises en double | §4.6 fait foi ; §6 à jour des réponses de la REP ; balises existantes réutilisées |
| K13 | mineur | Manques (erreurs, bornes, nommage, journal, choix du modèle, écrans, schéma copié) | Points 4, 5, 6, 8, 9 |

## 13. Seconde relecture de PIL-CR-0 (v2, 2026-10-23) et suites

Verdict « approuvée sous réserves ». Traitement en §4.6 v2.1 :

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| L1 | majeur | Aucun moyen ne distingue l'appel imbriqué | [V] écrit ; marque déclarative contrôlée en cohérence ; variante « nature de service » pour COORD |
| L2 | majeur | `typeKey` facultatif non exprimable | `typeKey: 'cr.sections'` réservé, `filter: 'all'` ; fonctions et méthode de catalogue propres |
| L3 | majeur | Copie : correspondances perdues | Deux `minutes` = même cible ; essai |
| L4 | majeur | Fichiers des packs et extensions hors zone | Filtrage à la source (`listTemplates`) ; packs et extensions non modifiés |
| L5 | mineur | Contenu orphelin après dépôt | Contrôles avant dépôt ; limite et essai |
| L6 | mineur | Journal de l'export direct | Aucune trace, comme `exportPdf`/`exportView` |
| L7 | mineur | Lecture du projet à blanc | `session.checkServiceWrite` |
| L8 | mineur | `cr.type` | Clé figée, libellé actuel |
| L9 | mineur | Unicité et valeurs actuelles | Pièce rendue avec ses valeurs de création ; pièce retirée ignorée |
| L10 | mineur | Textes périmés | §4.5, §6 et essais alignés |
| L11 | mineur | Ancienne version refuse `generated` | [V] ; à décider avec SD |
| L12 | mineur | Packs et extensions sans écart | Écart inscrit (point 1) |

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour `WorkspaceLayout.tsx` (montage du bandeau seulement) et `portfolio/service.ts` (une ligne de libellé), « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour PIL.

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-g** (D-170) pour `src/backend/modules/access/service.ts` (charge seulement), `WorkloadTab.tsx`, `WorkloadPanel.tsx` et `tests/unit-web/pil-boutons-droits.test.ts` (seulement si rendu faux) (« uniquement » ce que le bloc « CAL-g » de la fiche CAL écrit).

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1b-α** (D-233 ; décision du propriétaire du 2026-11-15, section D-226, point 14, option (c), « en laissant le choix ») pour `src/core/access/catalog.ts` (trois entrées seulement : `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` ; droits `r` et `w`, jamais `always` ; `tests/unit/access.test.ts` non touché), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués ». Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). Se replacent après elle sur ce fichier : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, à leur moment A), les tranches de CF qui s’y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` et `pil-PIL-CR-2`.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1c** (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») pour `src/core/access/catalog.ts` (seulement les trois entrées déjà annoncées le 2026-11-16 pour D-233, `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount`, qui reçoivent la marque `anyAccount` (lecture d’ORCH de cette réponse, réversible, à confirmer : tout compte actif choisi sur ce poste ; retrait et liste ouverts de même), et une phrase du commentaire du champ `anyAccount` ; jamais `always` : plafond 85 de `tests/unit/access.test.ts` inchangé, fichier non touché) et `src/backend/modules/access/service.ts` (seulement un cas `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` dans le `switch` des résultats objets de `filterResult`, l. 1205-1239 à `944221f7`, qui appelle la règle des fichiers sources de `check` (l. 1075-1078), extraite en une seule méthode sans changer son comportement, et leurs importations : le titre d’un document ou le nom d’un modèle n’est rendu qu’au compte que cette règle laisse lire le dossier ; rien d’autre : ni `decide`, ni `filterHistoryEvents`, ni le reste de `check` ; partage accepté avec la branche en pause `claude/chantier-uc08-visibilite`, dont les ajouts à `filterResult` sont des cas du `switch` des listes), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués », session 1c. La session part de `99f011aa`, en deux parties (serveur, puis écran), et elle est intégrée au même moment C que 1b-α et 1b-β. Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Le chantier en pause « grille des droits » (UC08) n'est pas touché ; access/service.ts : la règle des fichiers sources de check est extraite en une seule méthode, sans changer son comportement, et un cas pour workspace.mounts, workspace.allowMount et workspace.forgetMount est ajouté à filterResult, qui l'appelle (titre d'un document ou nom d'un modèle rendu au seul compte que cette règle laisse lire le dossier), par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Rangs inchangés : les tranches nommées dans l’annonce du 2026-11-16 (D-233) se replacent après elle ; sur `access/service.ts`, `pil-PIL-V` est intégrée (`28891d29`, D-PIL-19) ; `pil-PIL-V2` (après `uc08-HIST`), si elle reste à faire, se replace après elle.

## Journal (annonces reçues)

- 2026-11-24 — **annonce P-6 (D-271, réponse 9, moment A, ORCH)** : passage borné **CH-226** de BAO-8 (sous-étape 4a, relance 1, partie « Mots de l'outil »)
  sur `src/renderer/features/projects/BaselinesTab.tsx`, où PIL tient un passage (PIL-B) : l. 77, « Total commandé » et « Total payé » au
  lieu de « Total engagé » et « Total réalisé » dans la comparaison des références ; rien d'autre. *(Orchestrateur, moment A, D-271.)*

### 2026-11-27 — annonce de la coordination (D-274)

Information : l'écran « Mon travail » recevra un bloc de plus, le panneau « Feuille de la semaine » du module des temps (BAO-4 étape 3), par l'emplacement `workspace` existant ; aucun fichier de `my-work/**` n'est touché. *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — annonce de la coordination (P-6, D-274)

- BAO-4 étape 3 ajoute dans « Mon travail » le panneau de module « Mes temps de la semaine, tous projets » (champ `modulePanels` de
  `features/timesheets/index.tsx`) ; aucun fichier de PIL n'est touché. *(Orchestrateur, moment C, D-274.)*
