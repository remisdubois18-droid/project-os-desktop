# BAO-15 — Changements complets : cumul des impacts approuvés, report au budget et au planning, dates réelles de fin

- **Branche** : `claude/bao-15-changements`
- **UC** : UC-19 (instruire un changement majeur : demande, impacts, arbitrage conservés ; `docs/USE_CASES.md` l. 37) ;
  UC-16 pour le report au planning (dates des éléments, l. 34) ; UC-18 pour le report au budget (l. 36). UC-20 seulement en
  lecture : les jalons d'étape ne sont jamais déplacés (question 3).
- **Préalables** : étapes 1 et 2 : aucun. Étape 3 (report au planning) : **GANTT-LIENS intégré** (plan de décalage des
  successeurs et aides du Gantt). Étape 4 (report au budget) : **BAO-8 intégré** (refonte du budget pendant la vague).
- **État** : actif — session lancée le 2026-11-19 (moment A, D-259) ; étapes 1 et 2 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; reste : étape 3 (report au planning ; GANTT-LIENS est intégré dans l'assemblage D-260) et étape 4 (report au budget, attend BAO-8) ; **étape 3 poussée le 2026-11-20 (vague D-262), à intégrer** ; reste l'étape 4 ; **étape 4 poussée le 2026-11-27 (vague D-274), à intégrer**
- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen, confirmé par la coordination** (relecture du moment A).
  Raison : calculs purs et écrans ; aucune méthode d'API nouvelle ; les écritures passent par `items.update`,
  `items.create`, `items.delete`, `links.create` et `links.delete`, déjà contrôlées ; les dates réelles sont tirées à
  l'écran de `history.list`, déjà filtré par les droits événement par événement (UC-08).
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « RAID et changements » parmi les
  outils utiles à lancer maintenant. Mission tirée de la ligne BAO-15 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` l. 44) : « Changements complets : cumul des impacts approuvés, report
  dans le budget et le planning, dates réelles de fin » ; constat du relevé : « l'approbation ne change ni planning ni
  budget ». Taille estimée : moyen. Rappels qui cadrent la mission : **une approbation reste un geste humain** (la
  transition existante de la demande ; ce chantier ne la fait jamais) ; **le report se propose et s'annule** (aperçu, accord
  de la personne, un seul « Annuler ») ; décision du propriétaire sur le Gantt (D-258, mot pour mot) : « Non, seulement
  repousser (Recommandé) », **appliquée par analogie au report** : rien n'est jamais avancé automatiquement. Le chantier livre, en **quatre étapes livrables seules**, dans
  cet ordre :
  1. **Bloc `modules.changes`, cumul des impacts, éléments concernés.** Le bloc dit, par type de demande de changement
     (trait `change`), quel champ porte l'impact sur le délai (en jours de travail) et quel champ porte l'impact sur le coût.
     Un onglet « Changements » montre chaque demande (état, impacts) et le **cumul des impacts approuvés**, à part ceux en
     attente ; les refusées et annulées ne comptent pas. La personne lie une demande aux éléments qu'elle concerne (lien
     `changes.affects`).
  2. **Dates réelles de fin.** Une règle pure (`src/core/changes/actual-ends.ts`), appliquée à l'écran sur `history.list`
     lu par `callIfAllowed` (aucune méthode d'API nouvelle), rend, pour chaque élément terminé que le compte lit, la date
     où il est passé pour la dernière fois dans un état « terminé ». L'onglet
     compare la date prévue de la dernière référence, la date prévue actuelle et la date réelle, avec l'écart en jours de
     travail.
  3. **Report au planning** (après GANTT-LIENS). Pour une demande approuvée dont l'impact sur le délai est positif :
     aperçu des éléments concernés repoussés de ce nombre de jours de travail, puis de leurs successeurs (règle de
     GANTT-LIENS) ; la personne confirme ; une seule action annulable ; la demande garde la trace du report.
  4. **Report au budget** (après BAO-8). Pour une demande approuvée dont l'impact sur le coût est positif : aperçu d'une
     **ligne budgétaire nouvelle** (montant prévu = impact), la personne confirme, « Annuler » la retire ; l'enveloppe
     n'est jamais changée (question 2).

  Hors mission : changer l'approbation ou le workflow des demandes ; changer `BaselinesTab.tsx`, `baselines.ts` ou une
  référence (zone COORD) ; nouvelle version des méthodes fournies (question 1) ; déplacer un jalon d'étape (question 3).

## Résultats attendus

**Étape 1 — bloc, cumul, éléments concernés**

1. Bloc `modules.changes` validé par le module `changes` (`validateMethodBlock`) : type inconnu ou sans trait `change`,
   champ inconnu ou qui n'est pas un nombre, type en double → problème écrit avec son chemin. Bloc absent : l'onglet dit
   « impacts non réglés pour cette méthode » et liste quand même les demandes. — `tests/unit/changements-config.test.ts`,
   `tests/integration/changements-methode.test.ts` (méthode invalide refusée ; poste qui ne connaît pas le module : bloc
   ignoré).
2. Cumul calculé par une fonction pure : approuvées = état de catégorie `done` (même règle que la capture d'une référence,
   `stateCategory`) ; en attente = `todo` et `active` ; refusées et annulées exclues ; impact vide compté « non chiffré »
   et nommé ; impact négatif montré et compté à part, jamais reporté. Valeurs **écrites à la main** sur au moins huit
   demandes. La règle « approuvée = catégorie `done` » est écrite **une seule fois**, dans `src/core/changes/impacts.ts` ;
   la copie privée `approvedChanges` (`BaselinesTab.tsx` l. 29-33, zone COORD) est signalée en demande pour qu'elle
   l'importe plus tard (CH-12), sans la toucher. — `tests/unit/changements-cumul.test.ts`.
3. Éléments concernés : lier par `links.create` (genre `changes.affects`) un élément du même projet, délier par
   `links.delete` ; un élément d'un autre projet est refusé (règle existante des liens). Boutons absents sans le droit ;
   lecture de `links.list` par `callIfAllowed` (aucun refus inscrit au Journal). — `tests/integration/changements-liens.test.ts`,
   `tests/unit-web/changements-onglet.test.tsx`.
4. Parcours sur le produit construit : régler le bloc dans le Studio (emplacement du module), créer et approuver une
   demande **à la main** (transition existante), voir le cumul changer. — `tests/e2e/changements.spec.ts`.

**Étape 2 — dates réelles de fin**

5. Règle pure `actual-ends.ts` : dernière entrée dans un état `done` ; élément rouvert puis terminé de nouveau → la
   dernière date ; élément rouvert et non terminé → aucune date ; élément créé terminé (import) → « date réelle
   inconnue ». — `tests/unit/changements-fins-reelles.test.ts`. Lecture à l'écran par `history.list` (`callIfAllowed`),
   par élément (`entityId`) ou par pages (`beforeSeq`) : plus de 200 événements dans le projet → toutes les dates
   trouvées (la borne par défaut de l'historique ne coupe rien) ; élément qu'un compte ne lit pas → **absent** (filtre
   existant `filterHistoryEvents`, équipe, UC-08). — `tests/integration/changements-fins-reelles.test.ts`.
6. Droit : sans `history.list` (groupe `history`, `catalog.ts` l. 282), l'onglet s'affiche sans la colonne « Fin
   réelle », sans refus inscrit. — `tests/integration/changements-droits.test.ts`.
7. Écarts « prévu (référence) / prévu (actuel) / réel » en jours de travail par `workdayGap` (aucune seconde règle). —
   `tests/unit-web/changements-fins.test.tsx`, `tests/e2e/changements-fins.spec.ts`.

**Étape 3 — report au planning (après GANTT-LIENS)**

8. Plan : chaque élément concerné, non terminé et non annulé, est repoussé (début et échéance ensemble) du nombre de jours
   de travail de l'impact, au calendrier de sa personne en charge, sinon de l'équipe avec la mention (calendriers
   résolus à l'écran et passés en données) ; ses successeurs suivent la règle de GANTT-LIENS (`successor-shift.ts`,
   importée telle quelle), appelée **en boucle** sur chaque élément concerné, le plus grand repoussement l'emportant ;
   **borne de 200 éléments repoussés sur le total du report** (au-delà, rien n'est écrit et la phrase le dit). Impact nul
   ou négatif : rien ne bouge, la phrase le dit. Jalons d'étape jamais déplacés. Valeurs écrites à la main. —
   `tests/unit/changements-report-planning.test.ts`.
9. Écriture : aperçu d'abord ; confirmation de la personne ; écritures par `items.update` (chacune contrôlée par ses
   droits) ; message « N éléments repoussés » ; un seul « Annuler » remet les dates (ou dit ce qui n'a pas pu revenir et
   pourquoi). Un élément refusé par les droits ou changé entre-temps (`rev`) arrête le report et le dit. Après le report, la
   demande porte un lien `changes.reported` vers chaque élément repoussé ; un second report de la même demande est refusé
   à l'écran tant que ces liens existent (limite écrite : deux postes peuvent reporter la même demande avant
   synchronisation). « Annuler » supprime aussi ces liens. Le bouton de report n'existe que si `items.update` **et**
   `links.create` sont permis. — `tests/integration/changements-report-planning.test.ts`,
   `tests/unit-web/changements-report.test.tsx`, `tests/e2e/changements-report-planning.spec.ts`.

**Étape 4 — report au budget (après BAO-8)**

10. Aperçu d'une ligne du type budgétaire désigné par le bloc (trait `cost`, réglé dans `modules.finance`) : titre tiré de
    la demande, montant prévu = impact sur le coût, champs obligatoires du type demandés à la personne ; création par
    `items.create` ; lien `changes.reported` de la demande vers la ligne ; « Annuler » = `items.delete` (corbeille,
    restaurable) et suppression du lien `changes.reported`. L'enveloppe et les autres lignes ne changent pas ; le budget relu par `finance.budget` montre la ligne.
    — `tests/integration/changements-report-budget.test.ts`, `tests/e2e/changements-report-budget.spec.ts`.

**Pour toutes les étapes** : essais rouges d'abord ; trois mutations tuées au moins par étape ; `npm run typecheck`,
`npm run lint:boundaries` ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après
`node scripts/build.mjs` ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-15` : « aucun chevauchement
trouvé » au début et à la fin ; section du guide tenue à jour.

## Fichiers attribués (seuls modifiables)

- `src/core/changes/**` (nouveau : `src/core/changes/config.ts` bloc, ses types et sa validation, `impacts.ts` cumul,
  `actual-ends.ts` règle de la date réelle, `report-plan.ts` aperçu du report)
- `src/backend/modules/changes/**` (nouveau : module sans table, sans migration et sans méthode d'API ;
  `validateMethodBlock` seulement)
- `src/renderer/features/changes/**` (nouveau : onglet « Changements », dialogues de report, emplacement du Studio)
- `tests/unit/changements-*.test.ts`
- `tests/unit-web/changements-*.test.ts`, `tests/unit-web/changements-*.test.tsx`
- `tests/integration/changements-*.test.ts`
- `tests/e2e/changements*.spec.ts`
- `tests/fixtures/changements/**`
- `docs/chantiers/BAO-15-CHANGEMENTS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` : une ligne d'import après `import { peopleModule } from './people';` (l. 37) et
  `changesModule,` après `peopleModule,` (l. 74), avant `techLogModule`. D'autres chantiers de la vague (dont BAO-11)
  ajoutent au même endroit : lignes ajoutées seules, l'orchestrateur range l'ordre à l'intégration. Rien d'autre.
- `src/renderer/features/registry.ts` : une ligne d'import après celle de `peopleFeature` (l. 26) et `changesFeature,`
  après `peopleFeature,` (l. 54). Même remarque. Rien d'autre.
- `docs/guide/05-phases-jalons.md` : une sous-section nouvelle « ### Impacts, report et dates réelles » **à la fin de la
  section « Changements majeurs et références »**, juste avant `## Clôturer, archiver, rouvrir` (l. 198). Aucune phrase
  existante modifiée. BAO-14 insère « ## La recette » au même point : **ordre fixé à l'intégration** — la sous-section de
  BAO-15 d'abord (fin de « Changements majeurs et références »), puis « ## La recette » de BAO-14, puis « ## Clôturer ».

Rien dans `src/core/contracts/api/index.ts` ni dans `src/core/access/catalog.ts` (aucune méthode d'API nouvelle).

## Passages bornés

Aucun au moment A. Les fichiers des autres zones sont **importés, jamais modifiés** :

- étape 3, **seulement après l'intégration de GANTT-LIENS** (ni `successor-shift.ts` ni `link-timing.ts` n'existent à
  `4963815d`) : de GANTT-LIENS, le noyau (`src/core/changes/report-plan.ts`) n'importe que
  `src/core/domain/successor-shift.ts` (et `shiftWorkdays` tel que `link-timing.ts` l'exporte après intégration ; le
  noyau n'importe jamais `src/renderer/**`, `scripts/check-boundaries.mjs` l. 10). Les calendriers sont résolus à l'écran
  par `rowDaysOf` (`projects/gantt/gantt-row-days.ts`) et passés en données. Écriture et annulation : l'aide exportée par
  GANTT-LIENS (`gantt-write.ts` ou son successeur), **sinon une demande, jamais une copie** (CH-12). Zone GANTT-LIENS,
  seul titulaire pendant la vague (CH-128) ;
- étape 4 : `resolveFinanceConfig` et le contrat `src/core/contracts/api/finance.ts` **tels que BAO-8 les laisse** (zone de
  BAO-8 pendant la vague).

Si une aide manque ou doit changer, écris une demande ; n'en écris pas une copie (règle CH-12).

## Règles de la session (communes aux chantiers de D-259)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour BAO-15

**Ordre et livraison.** Livre et pousse les étapes 1 puis 2 tout de suite. L'étape 3 ne commence qu'après l'intégration de
GANTT-LIENS ; l'étape 4 qu'après celle de BAO-8 (l'orchestrateur le dit par une relance). Une étape est close par ses
essais et son e2e ; écris au journal l'étape atteinte. Si le temps manque, 1 et 2 livrées valent mieux que quatre étapes à
moitié.

**Ce qui existe déjà (vérifié dans le code de la tête `4963815d`, à réutiliser — règle CH-12).**

- Une demande de changement est un élément d'un type de trait `change` (`src/core/contracts/method.ts` l. 289). La méthode
  fournie « par phases » en a un, avec les champs `impact_delai`, `impact_cout`, `impact_perimetre`
  (`src/core/methods/builtin/phases-1.3.0.ts` l. 98-114) et le workflow Demandée → En instruction → Approuvée (`done`) /
  Rejetée (`cancelled`) (l. 197-210). **Ces clés sont propres à cette méthode : le noyau ne les lit jamais** ; seul le bloc
  `modules.changes` dit quel champ porte quel impact. La méthode fournie n'a pas ce bloc (question 1).
- « Approuvée » = état de catégorie `done` : règle de `baselines.capture` (`src/backend/modules/core/baselines.ts`
  l. 122-130) ; aide `stateCategory` (`src/core/domain/method-model.ts` l. 21). Onglet des références et
  `hasChangeType` (`src/renderer/features/projects/BaselinesTab.tsx` l. 25-27) : à lire, jamais à modifier (zone COORD,
  active).
- Références : `baselines.list` et `baselines.compare` (prévu à la référence, `BaselineItem.due`) ; lis-les par
  `callIfAllowed`. Écart en jours de travail : `workdayGap` (`src/core/domain/workday-spans.ts` l. 210) et
  `loadTeamCalendar` (`src/renderer/features/projects/views/use-plan-days.ts` l. 64), comme `gapOf` (`BaselinesTab.tsx` l. 55).
- Historique : méthode `history.list` (groupe `history`, `src/core/access/catalog.ts` l. 282 ; serveur
  `src/backend/modules/core/history.ts` l. 83), lue **à l'écran** par `callIfAllowed`. Une transition s'inscrit
  `action: 'transitioned'`, `changes: [{ field: 'state', before, after }]` (`src/backend/modules/core/items.ts`
  l. 400-407). **Borne par défaut : 200 événements** (`params.limit ?? 200`) : parcours par élément (`entityId`) ou par
  pages (`beforeSeq`), jamais une seule lecture bornée. En équipe, le résultat est déjà filtré événement par événement
  (`filterHistoryEvents`, `src/backend/modules/access/service.ts` l. 1304) : **aucune méthode de module ne relit
  l'historique ni `s.items.list`** (ce dernier rend tous les éléments du projet, sans filtre par compte : `items.ts`
  l. 131-143 ; seul le dispatcher filtre). Jour tiré de l'heure de l'événement : même conversion que `doneDateSentence`
  (`src/core/domain/board-done.ts` l. 75-77).
- Liens : un genre de module préfixé est accepté (`LINK_KIND_PATTERN`, `src/backend/modules/core/links.ts` l. 59 ;
  `src/core/contracts/entities.ts` l. 651-654). Le Journal lit un genre inconnu « lien »
  (`src/backend/modules/backup/audit.ts` l. 79-88) : limite acceptée, pas de passage.
- Studio : emplacement `studioInserts` (`src/renderer/features/types.ts` l. 66-85), aides `setModuleBlock`, `fieldsOfType`
  (`src/core/studio/module-blocks.ts` l. 39, 90) en lecture. Ne touche pas `module-blocks.ts` ni `ModulesEditor.tsx`
  (décision de la coordination : aucun chantier de la vague ne les modifie ; les blocs se règlent par `studioInserts`).
- Création préremplie d'un élément : `ctx.createItem(typeKey, preset)` (`src/renderer/features/types.ts` l. 32) ; elle ne
  rend pas l'identifiant créé : pour poser le lien `changes.reported`, l'étape 4 crée la ligne par `items.create` dans son
  propre dialogue (champs obligatoires du type demandés avec les composants de saisie de `features/projects/**`, importables).
- Lectures facultatives d'un écran : `callIfAllowed` et `permissionFor` (`src/renderer/components/permissions.ts` l. 80) ;
  jamais un appel « pour voir » qui inscrirait un refus au Journal (défaut trouvé à D-257).

**Bloc proposé** (la session peut l'ajuster et l'écrit au journal) :
`{ types: { typeKey, delayField?, costField? }[], budgetTypeKey? }`. `delayField` et `costField` : champs `number` du
type ; `budgetTypeKey` : type de trait `cost` présent dans `modules.finance`. Aucun bloc nouveau dans `modules.finance` ni
`modules.risks` (schémas stricts : un ancien poste rejetterait le bloc). **Aucune règle d'une méthode particulière** :
aucune clé, aucun seuil, aucun libellé codé.

**Point de raccord avec GANTT-LIENS (étape 3).** GANTT-LIENS écrit le plan de décalage des successeurs (pur,
`src/core/domain/successor-shift.ts`), les types de liens (`link-timing.ts`) et le geste annulable du Gantt. BAO-15 :
(1) calcule le repoussement des éléments concernés (`shiftWorkdays` du noyau, calendriers résolus à l'écran par
`rowDaysOf` et passés en données) ; (2) passe chaque déplacement, **en boucle**, au plan de GANTT-LIENS pour les
successeurs, **sans le recopier** (le plan prend une seule tâche bougée : le plus grand repoussement d'un successeur
l'emporte ; **borne de 200 sur le total** du report ; boucle et limites écrites au journal et au guide ; **aucune demande
à GANTT-LIENS pendant qu'il tourne**) ; (3) écrit et annule avec l'aide exportée par GANTT-LIENS, sinon écrit une
demande, **jamais une copie**. Règles reprises de GANTT-LIENS : seulement repousser ; terminé ou annulé jamais déplacé ;
jours non lus → aucun repoussement, et la phrase le dit.
Écritures faites depuis l'écran par `items.update` (comme le Gantt) : chaque élément est contrôlé par ses propres droits.
**Aucune méthode d'écriture nouvelle** : aucune voie du serveur qui écrirait un élément au nom d'un module.

**Point de raccord avec BAO-8 (étape 4).** BAO-8 refond le budget (atterrissage, années, investissement et fonctionnement).
BAO-15 n'écrit **rien** dans `src/core/finance/**`, `src/backend/modules/finance/**`, `src/renderer/features/finance/**`
ni dans `finance.ts`. Il crée une ligne ordinaire du type budgétaire, avec les champs que la configuration du budget
intégrée par BAO-8 désigne ; un champ que BAO-8 rendrait obligatoire (année, nature) est demandé dans l'aperçu. La ligne
est comptée par `finance.budget` comme toute autre ligne.

**Inventaires.**

- `src/core/access/catalog.ts` : aucune méthode nouvelle → rien (aucun groupe nouveau). Si la session croit en avoir
  besoin, elle s'arrête et écrit une demande. `tests/unit/presets-sans-assistant.test.ts` : non concerné.
- `src/backend/modules/access/service.ts` (`MODULE_VIEWS`, `filterModuleView`) : aucune méthode de module → rien.
- `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts` : aucune méthode d'écriture nouvelle → rien à ajouter ; rejoue-les.
- `tests/unit/migrations-frozen.test.ts` : aucune migration → rien.
- `src/backend/modules/backup/anonymize.ts` : aucune table → rien (fichier tenu par SAV-ANON-COURRIELS). Les liens
  `changes.*` ne portent ni nom ni texte libre.
- `tests/integration/connectors-portees.test.ts` : non concerné.
- `tests/unit/capture-declarations.test.ts` : aucune méthode nouvelle ; rejoue-le (module nouveau inscrit au registre).

**Pièges.**

- Ne déduis jamais « approuvée » d'un libellé ou d'une clé d'état : seulement de la catégorie `done`.
- Un impact sur le délai est compté en **jours de travail** (comme les décalages de GANTT-LIENS) — **proposition
  prudente appliquée en attendant la réponse à la question 5** (le champ de la méthode « par phases » dit seulement
  « Impact sur le délai (jours) », `phases-1.3.0.ts` l. 109) ; dis-le dans l'aide du bloc, à l'écran et dans le guide. Un
  nombre décimal est refusé à l'aperçu, avec une phrase.
- Le report ne change ni l'état de la demande ni une référence : une nouvelle référence reste le geste existant
  « Prendre une référence » (`baselines.capture`).
- Rejoue les essais des références (`tests/e2e/baselines.spec.ts`) : l'onglet « Références » ne doit pas changer.

**Chevauchements connus dans la vague D-259.** GANTT-LIENS (vague D-258) : étape 3 après son intégration, import seul.
BAO-8 : étape 4 après son intégration, aucun fichier du budget touché ; sa fiche (« Points de raccord pour BAO-15 »)
propose la même voie (`items.create` / `items.update` d'une ligne). **Atterrissage dans les références
(`BaselineBudgetSnapshot`, `src/core/contracts/entities.ts`) et `compareBudgetSnapshots` : non attribué ; point ouvert de
coordination (zone COORD), ni BAO-8 ni BAO-15** (décision de la coordination, écrite aussi dans la fiche BAO-8). BAO-10 (sa demande 1) propose une seule forme
de « montants venus d'ailleurs » pour BAO-5, BAO-10 et BAO-15 : si la coordination la retient, l'étape 4 la suit au lieu
d'une ligne créée. BAO-11 et les autres modules nouveaux : lignes
ajoutées aux deux registres. BAO-14 : même point d'insertion du guide 05, ordre fixé plus haut. BAO-24 (valeur acquise) et BAO-17 (portefeuille) peuvent lire les mêmes dates : la règle
de la date réelle est dans `src/core/changes/actual-ends.ts` ; s'ils en ont besoin, ils l'importent (demande à la
coordination), sans copie. BAO-2 (sous-tâches) peut changer ce qu'est un élément « terminé » : à vérifier à l'intégration.

## Étape 4, lancement (moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A), relue au niveau 3 (« prête avec corrections », corrections faites). Arbre lu :
`claude/orch-sauvegarde`, tête `b379be875`. Demande du propriétaire du 2026-11-27 : le report d'un changement au budget.
*(Orchestrateur, moment A, D-274.)*

- **Recalage à la tête de lancement** : depuis `b379be875`, aucun de vos fichiers, ni `cost.ts`, ni l'essai `changements-config.test.ts`, ni le guide 05 n'a bougé. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1, Opus 5.5, effort moyen** (écritures `items.create`, `links.create`, `items.delete`, `links.delete`, déjà contrôlées ; aucun
  droit, aucune méthode nouvelle, aucun taux). **UC** : UC-19, UC-18. Branche `claude/bao-15-changements`, depuis la tête de
  `claude/orch-sauvegarde` qui contient cette section. *(Orchestrateur, moment A, D-274.)*
- **Préalable « BAO-8 intégré » (l. 8)** : tenu pour ce qui vous sert (`resolveFinanceConfig` et `finance.budget`, intégrés et stables ; les
  sessions BAO-8 en cours ne touchent ni `src/core/finance/config.ts` ni vos fichiers). *(Orchestrateur, moment A, D-274.)*

**Constat vérifié** : bloc `modules.changes` sans `budgetTypeKey` (`src/core/changes/config.ts` l. 22, 42, 69) ; onglet sans devise
(`ChangesTab.tsx` l. 163-165, demande 4) ; `tests/unit/changements-config.test.ts` interdit `finance/config` et `resolveFinanceConfig`
dans vos dossiers ; devise par `budgetCurrencyOf` (`src/core/resources/cost.ts` l. 98-101) ; modèle d'écriture et d'annulation : étape 3
(`report.ts`, `ReportSection.tsx`). *(Orchestrateur, moment A, D-274.)*

**Contrat** : aucun changé (ni méthode, ni clé de bloc ; schéma strict inchangé). *(Orchestrateur, moment A, D-274.)*

**Attendu** (résultat 10, l. 96-101 ; question 2 = n° 87, proposition prudente appliquée en attendant ; D-271 réponse 9) *(Orchestrateur, moment A, D-274.)*
1. Demande **approuvée** (catégorie `done`), impact sur le coût **positif** : bouton « Reporter au budget » ; aperçu d'une ligne nouvelle,
   **prévu = impact**, champs obligatoires du type demandés. **Choix de la coordination** (R7) : titre « Changement <réf.> : <titre de la
   demande> » ; aucun autre montant rempli (ni commandé, ni payé, ni devis, ni « Répartition prévue », ni « Fin de la ligne ») ; date de la
   ligne **vide** sauf si le champ est obligatoire (aucune date inventée ; D-265). *(Orchestrateur, moment A, D-274.)*
2. **Choix de la coordination** (R7) : type de ligne = le seul de `modules.finance.budget.types` ; s'il y en a plusieurs, la personne
   choisit dans l'aperçu ; sans budget configuré ou sans `plannedField` : pas de bouton, phrase « Le budget de la méthode ne suit pas le
   prévu : rien à reporter. ». *(Orchestrateur, moment A, D-274.)*
3. Création par `items.create`, lien `changes.reported` ; message « Ligne budgétaire créée : prévu 1 000 € » ; « Annuler » = `items.delete`
   (corbeille, restaurable ; l'historique garde tout, D-271 réponse 12) et `links.delete` ; second report refusé tant que le lien existe.
   *(Orchestrateur, moment A, D-274.)*
4. L'enveloppe et les autres lignes ne changent jamais ; impact négatif ou nul : montré, jamais reporté, avec une phrase. *(Orchestrateur, moment A, D-274.)*
5. Bouton seulement si `items.create` sur le type **et** `links.create` sont permis (`permissionFor`) ; sans `links.delete` : même règle et
   même phrase qu'à l'étape 3 (question 7, proposition appliquée). *(Orchestrateur, moment A, D-274.)*
6. **Demande 4 réglée** : devise du budget par `budgetCurrencyOf(resolveFinanceConfig(def))`, à l'onglet et à l'aperçu.
   *(Orchestrateur, moment A, D-274.)*

**Règle des fuites (D-267)** : l'aperçu ne lit que la demande (lue par le compte) et la méthode ; il ne lit pas le budget.
*(Orchestrateur, moment A, D-274.)*

**Fichiers** : `src/core/changes/**`, `src/renderer/features/changes/**`, `tests/{unit,unit-web,integration}/changements-*`,
`tests/e2e/changements-report-budget.spec.ts`, cette fiche ; **guide 05 (R8)** : ajouts **à la fin** de votre sous-section « ### Impacts,
report et dates réelles » (l. 230), aucune autre ligne ; imports en lecture : `resolveFinanceConfig`, `budgetCurrencyOf`, `formatAmount`.
Jamais `src/core/finance/**`, `src/backend/modules/finance/**`, `src/renderer/features/finance/**`, les contrats. *(Orchestrateur, moment A, D-274.)*

**Essai `changements-config.test.ts` (R8)** : l'attente « aucun `finance/config` ni `resolveFinanceConfig` » est **resserrée, pas
retirée** : seuls les fichiers de l'aperçu du report au budget (nommés dans l'essai) et de la devise de l'onglet peuvent importer
`resolveFinanceConfig` ; `budgetTypeKey` reste refusé partout ; la modification est dite au journal avec l'ancienne et la nouvelle attente.
*(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : `tests/integration/changements-report-budget.test.ts` (impact 1 000 € : ligne créée, prévu 1 000, enveloppe
et autres lignes inchangées, montrée par `finance.budget` ; annuler : corbeille, lien retiré ; impact −500 € : rien ; demande non
approuvée : rien ; second report refusé ; compte sans `items.create` sur le type : pas de bouton, aucun refus inscrit) ; unit-web de
l'aperçu (choix du type, devise) ; e2e `changements-report-budget.spec.ts`. Rejoués : `baselines.spec.ts`, `changements-*`,
`bao8-budget-complet.spec.ts`. *(Orchestrateur, moment A, D-274.)*

**Mutations** : (r1) impact négatif reporté ; (r2) enveloppe modifiée ; (r3) demande non approuvée reportée ; (r4) « Annuler » sans
`links.delete` ; (r5) commandé rempli à l'impact. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

**Dépendances** : aucune ; maintenant, en même temps que 4c-2, les réserves du portefeuille et BAO-10 étape 4. Questions 1, 2, 6, 7 et
demande 5 restent ouvertes avec leurs propositions appliquées. *(Orchestrateur, moment A, D-274.)*


## Relance 1 de l'étape 4 : l'enveloppe monte aussi, lancement (moment A, ORCH)

> **Décision du propriétaire (D-274, réponse 14, mot pour mot)** : à « Budget. Une demande de changement de +1 000 € est approuvée sur le
> projet Alpha, dont l'enveloppe est de 10 000 €. On la reporte au budget : une ligne nouvelle de 1 000 € est créée. L'enveloppe doit-elle
> aussi passer à 11 000 € ? » : « Oui, l'enveloppe monte aussi » (option décrite : « Le report ajoute la ligne et relève l'enveloppe du même
> montant, en une seule action, annulable. »). La question 2 (n° 87) est close. **Remplace** la règle du point 4 de l'étape 4 (« L'enveloppe
> et les autres lignes ne changent jamais », l. 307) et la proposition prudente de la question 2 (l. 425) ; les autres lignes ne changent
> toujours pas ; impact négatif ou nul : rien n'est reporté, enveloppe comprise. Consigne relue au niveau 2 (« prête avec corrections »,
> corrections faites). *(Orchestrateur, moment A, D-274.)*

- **Niveau 1, Opus 5.5, effort moyen** : écritures déjà contrôlées (`items.create`, `links.create`, `projects.update`) ; aucun droit, aucune
  méthode, aucun contrat nouveau ; relecture de niveau 3 au moment C (lecture d'un champ du projet et règle des fuites). Branche
  `claude/bao-15-changements`. **UC** : UC-19, UC-18. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Report** (demande approuvée, impact positif) : en plus de la ligne nouvelle (étape 4 inchangée), l'**enveloppe** du projet
   (`modules.finance.budget.envelopeField`, champ `number` de la fiche du projet, `src/core/finance/config.ts` l. 48 et 111-116) est relevée
   du même montant par `projects.update` (champ seul ; `rev` du projet lu dans `ctx.project.rev` ; un `rev` périmé est refusé et l'écran
   dit « La fiche du projet a changé : rouvrez l'aperçu. ») : 10 000 € → 11 000 €. `loadBudgetReportRights` (`report-budget.ts` l. 71-74)
   lit aussi `projects.update`, **hors** du droit qui montre le bouton (cas prudent du point 2). L'aperçu le dit avant : « Enveloppe : 10 000 € →
   11 000 € ». Le message après : « Ligne budgétaire créée : prévu 1 000 € ; enveloppe relevée à 11 000 € ».
2. **Cas prudents (choix de la coordination)** : budget sans `envelopeField` : la ligne seule, et l'aperçu dit « Pas d'enveloppe dans la
   méthode : seule la ligne est créée. » ; champ vide : la ligne seule, « Enveloppe non saisie : rien à relever. » (jamais 0 + impact) ;
   compte sans `projects.update` sur le projet (décision à blanc, sans trace) : la ligne seule, « L'enveloppe n'est pas relevée : votre compte
   ne peut pas modifier la fiche du projet. » ; projet clos ou copie : comme aujourd'hui (rien).
3. **« Annuler »** (une seule action, comme le report) : retire la ligne (corbeille) et le lien comme à l'étape 4, **et** remet l'enveloppe
   à sa valeur d'avant **seulement si** la valeur relue par `projects.get` égale encore la valeur relevée (la valeur seule fait foi : le `rev`
   du projet bouge pour d'autres champs) ; sinon elle n'est pas touchée et le message le dit (« L'enveloppe a changé depuis le report : elle
   n'est pas remise. ») ; sans `projects.update` : « Enveloppe gardée : votre compte ne peut pas modifier le projet. ». `BudgetReportUndo`
   (l. 98-101) s'étend de `envelope: { field, before, after } | null` ; `BudgetUndoResult` et `budgetUndoSentence` disent l'issue. Si une écriture échoue en cours, ce qui a été
   fait est dit et « Annuler » reste offert pour la partie écrite (même règle que l'étape 3 du lissage, BAO-26).
4. **Règle des fuites (D-267)** : l'aperçu lit la demande, la méthode et la **seule valeur du champ d'enveloppe** dans `ctx.project.fields`
   (aucun appel ; `budgetPreviewOf` la reçoit en paramètre) ; `projects.get` seulement à l'annulation ; il ne lit toujours pas le budget (lignes, totaux) ; aucun refus inscrit.
5. **Guide 05** (ajouts à la fin de votre sous-section « ### Impacts, report et dates réelles ») : l'enveloppe monte avec le report ;
   les trois cas du point 2 ; l'annulation.

**Fichiers** : ceux de l'étape 4 (`src/core/changes/**`, `src/renderer/features/changes/**`, essais `changements-*`, guide 05 dans votre
sous-section), cette fiche ; imports en lecture : `resolveFinanceConfig`, `budgetCurrencyOf`, `formatAmount`, `decisionFor`. Jamais
`src/core/finance/**`, `src/backend/**`, les contrats. **Essai `changements-config.test.ts`** : si l'aide qui lit `envelopeField` doit
importer `resolveFinanceConfig` hors des fichiers déjà nommés, l'attente est resserrée (pas retirée), comme à l'étape 4. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : intégration `changements-report-budget.test.ts` prolongé : enveloppe 10 000, impact 1 000 → 11 000 et la
ligne ; « Annuler » → ligne en corbeille, lien retiré, enveloppe 10 000 ; enveloppe changée entre-temps à 12 000 → « Annuler » ne la touche
pas, message dit ; sans `envelopeField`, champ vide, compte sans `projects.update` : ligne seule, phrase dite, aucun refus inscrit ; e2e
`changements-report-budget.spec.ts` prolongé. **Attentes changées volontairement** (ancienne et nouvelle au journal) :
`tests/integration/changements-report-budget.test.ts` l. 95 et 114-115 (enveloppe 10 000 → 11 000), appel de `applyBudgetReport` revu ;
`tests/e2e/changements-report-budget.spec.ts` l. 5, 93 et 106 (11 000 après le report, 10 000 après « Annuler ») ;
`tests/unit/changements-report-budget.test.ts` si `budgetPreviewOf` change de signature. **Mutations** : (e1) enveloppe relevée sans le droit ; (e2) champ vide pris pour 0 ; (e3)
« Annuler » qui écrase une enveloppe changée ; (e4) enveloppe relevée pour un impact négatif ; (e5) aperçu qui lit le budget. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

## Demandes au coordinateur

1. **CH-12, règle « approuvée » (zone COORD)** : la copie privée `approvedChanges` de
   `src/renderer/features/projects/BaselinesTab.tsx` (l. 29-33) peut importer `approvedChanges` (ou `isApprovedChange`)
   de `src/core/changes/impacts.ts`, où la règle « approuvée = catégorie `done` » est écrite une seule fois. Non touché par
   BAO-15.
2. **Nom de l'onglet** : la fiche dit « Changements », mais la méthode « par phases » a déjà une **vue** nommée
   « Changements » (onglet du même groupe), et `tests/e2e/baselines.spec.ts` l. 50, `fin-b1-cout-references.spec.ts`
   l. 61 et `w3-1-parcours-sans-ia.spec.ts` l. 229 la cherchent par nom non exact (sous-chaîne, sans casse) : tout libellé
   contenant « changements » les casserait. Libellé appliqué : **« Impacts et fins réelles »**. À confirmer ou renommer
   par la coordination.
3. **Extension des essais d'écran** : la fiche nomme `tests/unit-web/changements-*.test.tsx`, mais la configuration des
   essais (`tests/helpers/config-essais.mts`, `INCLUDE`) ne ramasse que `*.test.ts` : les essais d'écran sont écrits en
   `.test.ts` (rendu par `createElement`), dans le motif attribué `tests/unit-web/changements-*.test.ts`.
4. **Devise du cumul des coûts (relance 1)** : la devise du budget ne se lit que par `resolveFinanceConfig`
   (`src/core/finance/config.ts`, zone de BAO-8), lecture permise seulement à l'étape 4. Aucune autre lecture déjà
   permise ne la donne. En attendant, l'onglet montre les montants **sans devise** (`ChangesTab.tsx` l. 164). Demande :
   autoriser cette seule lecture (devise) avant l'étape 4, ou la laisser à l'étape 4. `formatAmount`
   (`src/core/finance/format.ts`, mise en forme seule, importée depuis l'étape 1) est gardé : à confirmer.
   — **Réglée à l'étape 4 (D-274)** : devise lue par `budgetCurrencyOf(resolveFinanceConfig(def))` dans
   `src/renderer/features/changes/report-budget.ts`, montrée à l'onglet et à l'aperçu.

5. **CH-12, aides communes du décalage (étape 3, relance 1 ; zone de GANTT-LIENS, intégré, sans session).** Trois copies
   faites par BAO-15 faute d'export, à remplacer par une aide commune ; BAO-15 n'a touché aucun de ces fichiers :
   - `src/core/changes/report-plan.ts` l. 76-86 (`pushed`) recopie `shifted` de `src/core/domain/successor-shift.ts`
     l. 93-101 (non exporté) : exporter `shifted` (ou une aide « dates repoussées de k jours de travail ») ;
   - `src/renderer/features/changes/report.ts` (`reportWrites`, l. 64-88) recopie la boucle d'écritures de
     `src/renderer/features/projects/gantt/gantt-shift.ts` l. 103-117 (élément relu, `planMove` + `shiftWorkdays`,
     élément introuvable dit par `ITEM_GONE`, refus de `planMove` gardé) ;
   - `src/renderer/features/changes/ReportSection.tsx` (`buildPreview`, l. 83 et 89) recopie la phrase « Jours comptés :
     … » de `gantt-shift.ts` l. 118.
   Demande : extraire cette boucle et cette phrase en une aide commune du Gantt (par exemple `shiftWritesOf(steps, ctx)`
   et `daysNote(mentions)`), exporter `shifted`, puis faire importer ces aides par BAO-15.

6. **Guide 05, phrase devenue fausse (étape 4).** La puce existante « Les montants du cumul sont affichés **sans devise**
   pour l'instant … » de « ### Impacts, report et dates réelles » ne vaut plus (devise montrée depuis l'étape 4). La
   consigne R8 interdit de modifier une ligne existante : une puce « **Devise** » ajoutée à la fin le dit. Demande :
   retirer l'ancienne puce à l'intégration.

7. **Guide 05, phrase devenue fausse (relance 1 de l'étape 4).** Dans la puce existante « **Report au budget** » de
   « ### Impacts, report et dates réelles », la phrase « L'enveloppe et les autres lignes ne changent jamais. » ne vaut
   plus (D-274, réponse 14). La consigne R8 interdit de modifier une ligne existante : trois puces ajoutées à la fin le
   disent (« L'enveloppe monte avec le report », « Quand seule la ligne est créée », « Annuler le report et
   l'enveloppe »). Demande : remplacer cette phrase par « Les autres lignes ne changent jamais ; l'enveloppe monte du même
   montant (voir plus bas). » à l'intégration.

## Questions au propriétaire

1. **Impacts réglés dans la méthode fournie « par phases » ?** Elle a déjà les champs d'impact, mais aucune méthode fournie
   n'a de bloc de module tant que la méthode d'exemple n'est pas validée (BAO-1). Options : (a) ajouter le bloc
   `modules.changes` dans une version nouvelle de la méthode, avec BAO-1 ; (b) le laisser au réglage dans le Studio. —
   **Proposition prudente appliquée en attendant** : (b) ; aucune méthode fournie n'est changée par ce chantier.
2. **Report au budget : ligne nouvelle ou hausse de l'enveloppe ?** — **Proposition prudente appliquée en attendant** :
   une ligne budgétaire nouvelle, montant prévu = impact, annulable ; l'enveloppe ne change jamais ; un impact négatif
   (économie) est montré mais pas reporté.
   — **Close (D-274, réponse 14 : « Oui, l'enveloppe monte aussi »)** : appliquée à la relance 1 de l'étape 4 (journal).
3. **Le report au planning repousse-t-il aussi la date prévue des jalons d'étape ?** — **Proposition prudente appliquée en
   attendant** : non ; les jalons restent en lecture (comme dans le Gantt) ; la personne les replanifie elle-même.
4. **« Date réelle de fin » : déduite ou saisie ?** — **Proposition prudente appliquée en attendant** : déduite de
   l'historique (dernier passage à « terminé »), en lecture seule, sans champ nouveau ; limite écrite : un élément marqué
   terminé en retard dans l'outil montre la date du marquage.
5. **Unité de l'impact sur le délai : jours de travail ou jours du calendrier ?** Le champ de la méthode « par phases »
   dit « Impact sur le délai (jours) » (`phases-1.3.0.ts` l. 109). — **Proposition prudente appliquée en attendant** :
   jours de travail, dit dans l'aide, à l'écran et dans le guide.

6. **Retirer la trace d'un report hors de la session (étape 3).** « Annuler » n'est offert que tant que la page qui a fait
   le report reste ouverte (comme le Gantt). Après, la trace `changes.reported` reste et refuse un second report de la
   même demande ; rien à l'écran ne la retire. Options : (a) un geste « Retirer la trace » (par `links.delete`, sans
   toucher aux dates) ; (b) le laisser ainsi (un nouveau report demande une nouvelle demande). — **Proposition prudente
   appliquée en attendant** : (b) ; la limite est écrite au guide.

7. **Faut-il aussi exiger `links.delete` pour offrir le report (relance 1 de l'étape 3) ?** Le bouton demande
   `items.update` **et** `links.create`. Un compte sans `links.delete` (ex. rôle « Planificateur ») peut reporter ; son
   « Annuler » remet les dates mais **garde les traces** (« Traces gardées : votre compte ne peut pas retirer de lien. »),
   ce qui refuse ensuite tout nouveau report de la même demande, sauf retrait des traces par un autre compte (et
   aujourd'hui aucun geste ne les retire : question 6). Options : (a) exiger aussi `links.delete` pour le bouton (le
   Planificateur ne reporte plus du tout) ; (b) garder la règle, la limite étant dite à l'écran et au guide. —
   **Proposition prudente appliquée en attendant** : (b), règle du bouton inchangée ; non décidé par la session.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — **Étape 1 poussée** (bloc `modules.changes`, cumul des impacts, éléments concernés ; UC-19).
- Contrôle des chevauchements avant le premier changement : `node scripts/controle/check-overlaps.mjs --statique
  --chantier BAO-15` → « aucun chevauchement trouvé ».
- Fichiers attribués créés : `src/core/changes/{config,impacts,index}.ts` ; `src/backend/modules/changes/index.ts`
  (module sans table, sans migration, sans méthode d'API ; `validateMethodBlock` seul) ;
  `src/renderer/features/changes/{index.tsx,ChangesTab.tsx,StudioInsert.tsx,load.ts,changes.css}` ; essais
  `tests/unit/changements-config.test.ts`, `tests/unit/changements-cumul.test.ts`,
  `tests/unit-web/changements-onglet.test.ts`, `tests/integration/changements-methode.test.ts`,
  `tests/integration/changements-liens.test.ts`, `tests/e2e/changements.spec.ts`.
- Ajouts dans les fichiers partagés (lignes nouvelles seules) : `src/backend/modules/registry.ts` (import de
  `changesModule` après `peopleModule`, et `changesModule,` après `peopleModule,`) ; `src/renderer/features/registry.ts`
  (import de `changesFeature` après `peopleFeature`, et `changesFeature,` après `peopleFeature,`) ;
  `docs/guide/05-phases-jalons.md` : sous-section « ### Impacts, report et dates réelles » à la fin de « Changements
  majeurs et références », avant « ## Clôturer, archiver, rouvrir ».
- Bloc retenu (celui proposé par la fiche) : `{ types: { typeKey, delayField?, costField? }[], budgetTypeKey? }` ;
  `delayField`/`costField` : champs `number` du type ; `budgetTypeKey` : type de trait `cost` réglé dans
  `modules.finance.budget.types` (contrôlé dès maintenant, utilisé à l'étape 4). Aucune clé de méthode codée.
- Statuts : approuvée = catégorie `done` (règle unique `src/core/changes/impacts.ts`, `isApprovedChange` /
  `approvedChanges`) ; en attente = `todo`, `active` ; `cancelled` exclue ; état absent ou inconnu du workflow : listé
  « état inconnu », non compté (choix de la session).
- Écran : onglet de projet **« Impacts et fins réelles »** (groupe « pilotage » ; voir demande 2 sur le nom) ;
  emplacement du Studio « Impacts des demandes de changement… » (onglet des types du brouillon, `studioInserts`,
  `setModuleBlock` et `fieldsOfType` en lecture). Liens `changes.affects` par `links.create`/`links.delete` ; lecture
  `links.list` par `callIfAllowed` ; droits des boutons lus sans trace (`permissionFor`).
- Essais rouges d'abord : `npx vitest run tests/unit/changements-config.test.ts tests/unit/changements-cumul.test.ts`
  sans `src/core/changes` → 2 fichiers en échec (« no tests », import introuvable) ; puis 12 réussis.
- Mutations tuées (5) : `cancelled` compté en attente (cumul : 2 échecs) ; impact négatif compté dans le total (cumul :
  2 échecs) ; `changesModule` retiré du registre (méthode : 1 échec) ; bouton « Délier » sans le droit (onglet :
  1 échec) ; champ non nombre accepté (config : 1 échec).
- Vérifications : `npm run typecheck` (réussi) ; `npm run lint:boundaries` (« conformes ») ; vitest (un seul à la fois)
  sur les 5 fichiers de l'étape + `capture-declarations`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
  `migrations-frozen` : 9 fichiers, 224 réussis, 1 ignoré (préexistant), 0 échec ; `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/changements.spec.ts` : 1 réussi ;
  `baselines.spec.ts` et `fin-b1-cout-references.spec.ts` rejoués : 2 réussis (onglet « Références » inchangé) ;
  `w3-1-parcours-sans-ia.spec.ts` (balayage des onglets, onglet nouveau compris) rejoué : 5 réussis.
- Limites : le Journal lit le genre `changes.affects` « lien » (limite acceptée par la fiche) ; un élément lié puis
  devenu illisible pour le compte est montré « (élément non lisible) ».
2026-11-19 — **Étape 2 poussée** (dates réelles de fin ; UC-19, UC-16 en lecture).
- Fichiers attribués : `src/core/changes/actual-ends.ts` (règle pure `actualEnds` et lignes `actualEndRows`) et son
  export dans `src/core/changes/index.ts` ; `src/renderer/features/changes/{ActualEndsSection.tsx,load-ends.ts,format.ts}` ;
  `ChangesTab.tsx` (section ajoutée) ; essais `tests/unit/changements-fins-reelles.test.ts`,
  `tests/unit-web/changements-fins.test.ts`, `tests/integration/changements-fins-reelles.test.ts`,
  `tests/integration/changements-droits.test.ts`, `tests/e2e/changements-fins.spec.ts`. Fichier partagé :
  `docs/guide/05-phases-jalons.md`, puce « Dates réelles de fin » ajoutée dans la même sous-section.
- Règle : pour un élément **actuellement** de catégorie `done`, le dernier événement (numéro d'ordre le plus grand) où
  son état passe d'un état non terminé à un état terminé ; terminé → terminé ignoré ; rouvert non terminé : aucune
  date ; aucune telle entrée (créé terminé) : « date réelle inconnue ». Jour civil local de l'instant (même conversion
  que `doneDateSentence`). Les demandes de changement n'ont pas de ligne (leur « fin » est l'approbation ; choix de la
  session, à confirmer).
- Lecture de l'historique : **élément par élément** (`entityId`, `kinds: ['item']`), par pages de 1000 (`beforeSeq`)
  tant qu'une page est pleine, droit lu une fois sans trace (`decisionFor`) puis appels épinglés (`callFor`). Pourquoi pas
  par pages du projet : en équipe, `filterHistoryEvents` filtre **après** la borne, une page plus courte ne prouve pas
  la fin ; les événements d'un élément lisible ne sont jamais retirés. Coût écrit : un appel (au moins) par élément
  terminé, en série.
- Prévu (référence) : dernière référence (numéro le plus grand) par `baselines.list` puis `baselines.compare`, lus par
  `callIfAllowed` ; échéance d'avant si la comparaison signale un changement du champ `due`, sinon l'échéance actuelle ;
  « ajouté depuis » pour un élément ajouté. Écarts du réel au prévu (référence et actuel) par `workdayGap` avec les
  jours de l'équipe (`loadTeamCalendar`) ; jours non lus : aucun écart, la phrase le dit.
- Essai rouge d'abord : `npx vitest run tests/unit/changements-fins-reelles.test.ts` sans `actual-ends.ts` → « Cannot
  find module », 1 fichier en échec ; puis un échec révélé par l'essai lui-même (ordre des numéros mal construit dans
  l'essai, corrigé : la règle suit le numéro d'ordre) ; puis 5 réussis.
- Mutations tuées (5) : passage terminé → terminé compté (règle : 1 échec) ; plus petit numéro d'ordre retenu (règle :
  2 échecs) ; lecture d'une seule page (intégration, élément de plus de 1000 événements : 1 échec) ; écart calculé à
  l'envers (écran : 1 échec) ; droit `history.list` non lu avant l'appel (droits : 1 échec, refus inscrit).
- Vérifications : `npm run typecheck` (réussi) ; `npm run lint:boundaries` (« conformes ») ; vitest, un seul à la fois,
  sur les 9 fichiers du chantier + `capture-declarations`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
  `migrations-frozen`, `aud-2-references` : 14 fichiers, 237 réussis, 1 ignoré (préexistant), 0 échec ;
  `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `changements-fins.spec.ts`
  et `changements.spec.ts` : 2 réussis ; `baselines.spec.ts`, `fin-b1-cout-references.spec.ts`,
  `w3-1-parcours-sans-ia.spec.ts` : 7 réussis (onglet « Références » inchangé). Contrôle des chevauchements en fin :
  « aucun chevauchement trouvé ».
- Limites : un élément marqué terminé en retard montre la date du marquage (question 4) ; l'historique d'un élément
  importé déjà terminé ne donne aucune date ; en équipe, une permission `partial` sur `history.list` fait taire la
  colonne (prudence de `callIfAllowed`) ; e2e : l'écart au prévu actuel est vérifié par sa forme (le nombre dépend du
  jour de l'essai et des fériés de l'équipe).

**Bilan de la session (étapes 1 et 2).** UC couverts : UC-19 (impacts, cumul, éléments concernés, dates réelles),
UC-16 et UC-20 en lecture seulement. Étapes 3 (report au planning, après GANTT-LIENS) et 4 (report au budget, après
BAO-8) non commencées. Aucune méthode d'API, table, migration ni permission nouvelle ; aucune méthode fournie modifiée ;
aucune dépendance nouvelle. Décisions ouvertes : questions 1 à 5 au propriétaire (propositions prudentes appliquées) ;
demandes 1 à 3 au coordinateur. L'orchestrateur intègre et vérifie sur le produit assemblé.

### Relance 1 (2026-11-19) — corrections de la relecture adverse

Partie de `claude/bao-15-changements` (`acff51f`). Étapes 3 et 4 non commencées ; aucune demande acceptée ou refusée par
le logiciel. Dépendances absentes du conteneur au départ : `npm ci` lancé avant tout (le premier `npm run typecheck`
échouait sur « Cannot find type definition file for 'node' », faute de `node_modules`).

1. **Fin réelle prise à la date d'une migration — corrigé.** Seule `action === 'transitioned'` compte :
   `src/core/changes/actual-ends.ts` l. 23 (`action` ajouté à `ActualEndEvent`), l. 26 (`TRANSITION_ACTION`), l. 51
   (filtre). Essai `tests/unit/changements-fins-reelles.test.ts` « seule une transition compte… » (`migrated` et
   `migration_reverted`, dont un élément terminé seulement par migration → « date réelle inconnue »).
2. **Ordre local — corrigé.** Tri par instant `at` puis par `seq` à instant égal : `actual-ends.ts` l. 28-39 (`instantOf`,
   `later`), l. 56. Essai « ordre : l'instant de l'événement d'abord… » (opération rejouée : heure d'origine plus ancienne
   sous un `seq` plus grand, dans les deux ordres de liste). Limite écrite au guide (`docs/guide/05-phases-jalons.md`
   l. 220, « Limite d'ordre » : l'heure est celle du poste qui a changé le statut) et dans l'en-tête de `actual-ends.ts`.
3. **Étape 4 anticipée — corrigé.** `budgetTypeKey` retiré du type, du schéma strict (`config.ts` l. 46 : la propriété
   est désormais refusée comme inconnue), du contrôle croisé et de l'import de `src/core/finance/config.ts` ;
   sélecteur « Ligne budgétaire… » et paramètre retirés du Studio (`StudioInsert.tsx` l. 19). Devise : aucune lecture
   déjà permise ne la donne → retirée de l'onglet (`ChangesTab.tsx` l. 164, montant sans devise) et **demande 4** écrite
   ci-dessus ; phrase ajoutée au guide. Essais `tests/unit/changements-config.test.ts` (propriété refusée ; aucun fichier
   de `src/core/changes` ni de `src/renderer/features/changes` ne contient `finance/config`, `resolveFinanceConfig` ni
   `budgetTypeKey`) ; `tests/unit-web/changements-onglet.test.ts` (`changesBlockOf` sans ligne budgétaire).
4. **Mineurs.**
   - Droit `partial` : `loadItemEvents` rend `'no'` ou `'partial'` au lieu de `null` (`load-ends.ts` l. 11, 34) ; phrase
     distincte `PARTIAL_HISTORY_NOTE` (`ActualEndsSection.tsx` l. 20, 60). Essais : écran (`changements-fins.test.ts`)
     et intégration réelle (`changements-droits.test.ts` l. 62-73 : rôle avec `history.list` limité à un type →
     `'partial'`, aucun refus inscrit).
   - Relecture seulement sur `item:transitioned` du projet : `historyRefresh` (`load-ends.ts` l. 17), utilisé
     `ActualEndsSection.tsx` l. 38 (la liste lue suit aussi la clé des éléments terminés). Essai de la règle à l'écran.
   - Jours de travail : en cours de lecture → `TEAM_LOADING_NOTE` ; non lus (refus ou échec, que `loadTeamCalendar`
     confond en `null`) → « n'ont pas pu être lus (droit absent ou lecture en échec) », plus de « depuis ce poste »
     (`ActualEndsSection.tsx` l. 22-24, 47). Essai d'écran.
   - `REPORTED_LINK` retiré de `load.ts` (il reviendra avec l'étape 3) ; essai d'écran qui vérifie l'export.
   - e2e : coût exact `toHaveText('+2\u00a0500')` (`tests/e2e/changements.spec.ts` l. 92).
   - Intégration à des jours différents (horloge du poste d'essai) : `tests/integration/changements-fins-reelles.test.ts`
     l. 96 (A le 2027-03-01 puis modifiée le 29 ; B terminée le 3, rouverte le 8, terminée le 15 ; C le 22 ; valeurs
     écrites à la main).

**Commandes exécutées et décomptes recopiés de la sortie.**
- Début : `npm run typecheck` → réussi (après `npm ci`) ; `node scripts/controle/check-overlaps.mjs --statique
  --chantier BAO-15` → « **Verdict : aucun chevauchement trouvé** ».
- Rouge puis vert, points 1-2 : `npx vitest run tests/unit/changements-fins-reelles.test.ts` → rouge « Tests 2 failed |
  5 passed (7) » (reçu `2027-04-20` au lieu de `2027-04-01` ; `2027-09-10` au lieu de `2027-09-20`) ; vert « Tests 7
  passed (7) ».
- Point 3 : `npx vitest run tests/unit/changements-config.test.ts` → rouge « Tests 2 failed | 5 passed (7) » (fichiers en
  cause : `config.ts`, `ChangesTab.tsx`, `StudioInsert.tsx`) ; vert « Tests 7 passed (7) ».
- Point 4, écran : `npx vitest run tests/unit-web/changements-fins.test.ts` → rouge « Tests 4 failed | 3 passed (7) » ;
  vert « Tests 7 passed (7) ».
- Point 4, intégration : `npx vitest run tests/integration/changements-droits.test.ts
  tests/integration/changements-fins-reelles.test.ts` → rouge « Tests 1 failed | 4 passed (5) » (« expected null to be
  'no' ») ; vert « Test Files 2 passed (2) », « Tests 5 passed (5) ». L'essai « jours différents » passait déjà avant
  correction (la règle était juste pour ce cas) : c'est une couverture ajoutée, prouvée par la mutation M3. De même,
  l'e2e au coût exact n'était pas rouge avant (méthode d'essai sans devise) : contrôle renforcé.
- Mutations tuées (5), chacune restaurée ensuite : M1 filtre `action` retiré → « 1 failed | 6 passed (7) » ; M2 ordre par
  `seq` seul → « 1 failed | 6 passed (7) » ; M3 première fin au lieu de la dernière → intégration « 1 failed | 3 passed
  (4) » ; M4 relecture à chaque écriture → écran « 1 failed | 6 passed (7) » ; M5 phrase `partial` confondue → écran
  « 1 failed | 6 passed (7) ».
- Fin : `npm run typecheck` → réussi ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ; un seul
  vitest sur les 9 fichiers `changements-*` + `capture-declarations`, `recovery-fields-inventory`,
  `f3b-garde-inventaire`, `migrations-frozen`, `unit-web/aud-2-references` → « Test Files 14 passed (14) », « Tests 245
  passed | 1 skipped (246) » ; `node scripts/build.mjs` → réussi ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/changements.spec.ts tests/e2e/changements-fins.spec.ts tests/e2e/baselines.spec.ts
  tests/e2e/fin-b1-cout-references.spec.ts tests/e2e/w3-1-parcours-sans-ia.spec.ts` → « 9 passed (2.0m) » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-15` → « **Verdict : aucun chevauchement trouvé** ».

Non fait (réservé à l'orchestrateur) : demandes 1 à 3, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`. Le bloc
du journal de l'étape 1 qui décrit `budgetTypeKey` est un historique : le bloc en vigueur est `{ types: { typeKey,
delayField?, costField? }[] }`. Points ouverts : demande 4 (devise) ; questions 1 à 5 au propriétaire inchangées.

### Étape 3 (2026-11-20, vague D-262) — report d'une demande approuvée au planning

Partie de `claude/scr-integration` (`a8d14f0`). GANTT-LIENS intégré : son plan est **réemployé tel quel** (CH-12), aucun
second calcul de décalage. Étape 4 non commencée (attend BAO-8). UC servis : UC-19 (report d'un changement approuvé),
UC-16 (dates des éléments repoussées) ; UC-20 en lecture (jalons d'étape jamais déplacés).

- Contrôle des chevauchements avant le premier changement : `node scripts/controle/check-overlaps.mjs --statique
  --chantier BAO-15` → « **Verdict : aucun chevauchement trouvé** ». Dépendances absentes au départ : `npm ci` lancé.
- **Noyau** `src/core/changes/report-plan.ts` (export ajouté dans `src/core/changes/index.ts`) : `reportDays` (approuvée,
  impact entier positif, sinon `not_approved`, `unset`, `unrated`, `zero`, `negative`, `not_integer`) et
  `planChangeReport`. Chaque élément concerné (lien `changes.affects`), non terminé, non annulé, daté, est repoussé de
  l'impact en jours de travail **de son calendrier** par `shiftWorkdays` (`link-timing.ts`) ; puis
  `planSuccessorShift` (`successor-shift.ts`) est **appelé en boucle**, une fois par élément concerné repoussé ; un
  élément atteint plusieurs fois prend le plus grand repoussement (chaque plan respecte ses liens et l'écart d'un lien
  croît avec le repoussement du successeur : le plus grand les respecte tous). Borne `SHIFT_MAX` (200) passée à chaque
  plan **et** contrôlée sur le total ; boucle → refus ; jours de l'équipe non lus → aucun repoussement. Éléments non
  déplacés et dits : terminé, annulé, sans dates, hors de la liste, autre projet, hors de 2000 à 2999.
- **Écran, sans React** `src/renderer/features/changes/report.ts` : entrée du plan tirée du modèle du Gantt
  (`buildGanttModel` : périodes, jalons, catégories, dépendances), jours par `rowDaysOf` (personne en charge, sinon
  l'équipe avec la mention) ; clés réelles des dates par `planMove` du Gantt ; écriture `writeShift` et annulation
  `undoChange` (`gantt-write.ts`), importées telles quelles ; trace `changes.reported` (`links.create`, de la demande vers
  chaque élément écrit), retirée par « Annuler » (`links.delete`). `load.ts` : `REPORTED_LINK`, `loadReportedLinks`,
  `loadDependencyLinks` (comme le Gantt), `loadReportRights` (bouton seulement si `items.update` **et** `links.create`
  valent « oui », lus sans trace).
- **Écran** `src/renderer/features/changes/ReportSection.tsx` (section « Report au planning » de l'onglet,
  `ChangesTab.tsx` l'insère quand le bloc est réglé) : liste des demandes approuvées, phrase pour un impact nul, négatif,
  décimal, vide ou non réglé ; **Aperçu du report** (concernés puis successeurs, repoussement, nouvelles dates, éléments
  non déplacés, mention des jours) ; **Confirmer le report** ; message « N éléments repoussés » ; un seul **Annuler**
  (phrases du Gantt réemployées : `shiftedSentence`, `keptSentence`, `shiftStopped`, `undoReport`). Second report refusé
  tant que la trace existe (« Déjà reportée (…) »). `changes.css` : cinq règles ajoutées.
- **Essais** : `tests/unit/changements-report-planning.test.ts` (8, valeurs à la main),
  `tests/integration/changements-report-planning.test.ts` (4 : écriture, trace, annulation ; `rev` changé entre aperçu
  et confirmation → arrêt dit, partie écrite tracée puis remise ; élément changé à la main depuis le report gardé par
  « Annuler » ; droits en équipe sans refus inscrit), `tests/unit-web/changements-report.test.ts` (6),
  `tests/e2e/changements-report-planning.spec.ts` (1 : approbation à la main, lien, aperçu, confirmation, « Annuler »,
  report refait, trace et refus du second report après relance). `tests/unit-web/changements-fins.test.ts` : l'essai de
  la relance 1 qui interdisait `REPORTED_LINK` avant l'étape 3 vérifie maintenant sa valeur et l'absence de tout nom de
  l'étape 4.
- **Fichier partagé** : `docs/guide/05-phases-jalons.md`, deux puces ajoutées en fin de « ### Impacts, report et dates
  réelles » (« Report au planning », « Limites du report »), aucune phrase existante modifiée. Registres : rien
  (aucun module nouveau).
- Aucune méthode d'API, table, migration, permission ni dépendance nouvelle ; aucune méthode fournie modifiée ; aucun
  fichier de GANTT-LIENS, des références ni du budget modifié.

**Commandes exécutées et décomptes recopiés de la sortie.**
- Rouges d'abord (fichier de la tranche absent) : `npx vitest run tests/unit/changements-report-planning.test.ts` →
  « Test Files 1 failed (1) », « Tests no tests » (import introuvable) ; intégration → « Cannot find module
  '/src/renderer/features/changes/report' », « Tests 4 skipped (4) » ; écran → « Cannot find module
  '/src/renderer/features/changes/ReportSection' », « Test Files 1 failed (1) ». Puis verts : « Tests 8 passed (8) »,
  « Tests 4 passed (4) », « Tests 6 passed (6) ». Les trois essais passaient dès leur première exécution verte : leur
  pouvoir est prouvé par les mutations ci-dessous.
- Mutations tuées (7), chacune restaurée ensuite : M1 plus grand repoussement ignoré → « 2 failed | 6 passed (8) » ;
  M2 borne du total retirée → « 1 failed | 7 passed (8) » ; M3 impact négatif accepté → « 1 failed | 7 passed (8) » ;
  M4 `links.create` non exigé pour le bouton → intégration « 1 failed | 3 passed (4) » ; M5 trace non posée →
  intégration « 2 failed | 2 passed (4) » ; M6 second report offert malgré la trace → écran « 1 failed | 5 passed (6) » ;
  M7 calendrier de la personne ignoré → « 1 failed | 7 passed (8) ».
- Fin : `npm run typecheck` → réussi (0 erreur) ; `npm run lint:boundaries` → « Frontières d’architecture :
  conformes. » ; un seul vitest sur 41 fichiers (les 12 `changements-*`, `capture-declarations`,
  `recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `aud-2-references`,
  `onglets-projet-garde`, `gantt-liens-decalage`, `bao3-ecriture-gantt`, `bao3-adaptateur-gantt` et tous les essais
  unitaires qui lisent `docs/guide`) → « Test Files 41 passed (41) », « Tests 557 passed | 1 skipped (558) » ;
  `node scripts/build.mjs` → réussi ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/changements-report-planning.spec.ts tests/e2e/changements.spec.ts tests/e2e/changements-fins.spec.ts
  tests/e2e/baselines.spec.ts tests/e2e/fin-b1-cout-references.spec.ts tests/e2e/w3-1-parcours-sans-ia.spec.ts` →
  « 10 passed (2.2m) » ; `… tests/e2e/gantt-liens.spec.ts tests/e2e/bao3-gantt.spec.ts` → « 4 passed (13.4s) » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-15` → « **Verdict : aucun chevauchement
  trouvé** ».

**Limites.** Pas d'écriture groupée atomique (limite de GANTT-LIENS) : un refus en cours arrête le report, dit ce qui
n'est pas écrit et garde « Annuler » pour la partie écrite. La trace est posée après les dates : un échec de trace est dit
(le report est écrit sans elle). « Annuler » n'est offert que tant que la page reste ouverte (question 6). Deux postes
peuvent reporter la même demande avant synchronisation. Dépendances non lues pour le compte : les successeurs ne sont pas
repoussés, et la page le dit. Le Journal lit le genre `changes.reported` « lien » (même limite acceptée que
`changes.affects`). Le plan prend tous les éléments datés du projet (pas seulement ceux d'une vue Planning).

**Demandes et questions.** Aucune demande nouvelle au coordinateur (demandes 1 à 4 inchangées) ; question 6 ajoutée au
propriétaire ; questions 1 à 5 inchangées. Non fait (réservé à l'orchestrateur) : registre, STATUS, DECISIONS, § 8 de
`docs/CONTRACTS.md`, intégration sur le produit assemblé.

### Relance 1 de l'étape 3 (2026-11-20, vague D-262) — corrections de la relecture indépendante

Partie de la tête de `claude/bao-15-changements` (`3f93a4a`). Relecture : « conforme avec réserves », un bloquant, trois
mineurs ; seuls ceux-ci sont corrigés.

- **B1 (bloquant) — « Annuler » sans le droit `links.delete`.** `undoReport(call, undo, rights, onSaved?)`
  (`src/renderer/features/changes/report.ts`) prend `rights.unlink` (lu sans trace par `loadReportRights`) : sans lui,
  `links.delete` n'est **jamais appelé**, les dates sont remises, les traces restent (`linksNoRight` les compte).
  `ReportSection.tsx` passe `{ unlink: can.unlink }` ; la phrase est `undoLinksSentence` : « Traces gardées : votre compte
  ne peut pas retirer de lien. » (`REPORT_TRACES_KEPT_NO_RIGHT`), sinon les phrases d'avant. Règle du bouton inchangée :
  question 7 au propriétaire. Guide (`docs/guide/05-phases-jalons.md`, ma puce « Limites du report » de l'étape 3) :
  « (**Annuler** la retire si votre compte peut supprimer un lien ; sinon … la page le dit) ».
- **Mineur — élément introuvable.** `reportWrites` ne montre plus `step.id` : `{ ref: 'Un élément', why: { text:
  G.ITEM_GONE } }`, la phrase existante du Gantt.
- **Mineur — relecture des jours des personnes.** La lecture `loadDueDays` de `ReportSection.tsx` se relit par
  `dueDaysRefresh(projectId)` (importé de `gantt-shift.ts`, comme le Gantt) : toute écriture du projet, les jours de
  travail, les droits et le compte.
- **Mineur — CH-12.** Copies dites : `pushed` (`report-plan.ts`) recopie `shifted` (`successor-shift.ts`, non exporté) ;
  `reportWrites` recopie la boucle de `gantt-shift.ts` l. 103-117 ; « Jours comptés : … » de `buildPreview` recopie
  `gantt-shift.ts` l. 118. Demande 5 au coordinateur ; aucun de ces fichiers de GANTT-LIENS n'est modifié.
- **Essais** : `tests/unit-web/changements-report.test.ts` (+3 : « Annuler » sans le droit n'appelle rien et le dit, avec
  le droit il appelle `links.delete` deux fois ; élément introuvable sans identifiant brut ; filtre de relecture des jours
  vrai sur une écriture du projet et sur les droits, faux sur un autre projet) ;
  `tests/integration/changements-report-planning.test.ts` (+1 : « Planificateur » avec `items.update` et `links.create`
  sans `links.delete` reporte puis annule par l'API réelle : 2 remis, traces gardées (2), **zéro `access.denied`** ; les
  trois essais existants passent `{ unlink: true }`) ; `tests/e2e/changements-report-planning.spec.ts` (+1 : même compte
  à l'écran, lectures + `items.update` + `links.create`, message « Traces gardées … », dates remises, deux traces, aucun
  refus au Journal par `history.list`, capture `bao15-04-traces-gardees-sans-droit`).

**Commandes exécutées et décomptes recopiés de la sortie.**
- `npm ci --ignore-scripts` et `node scripts/ensure-electron.mjs` (dépendances absentes au départ).
- Rouges d'abord : `npx vitest run tests/unit-web/changements-report.test.ts
  tests/integration/changements-report-planning.test.ts` → « Tests 7 failed | 7 passed (14) » (les trois nouveaux de
  l'écran, le nouveau de l'intégration, et les trois existants qui passent déjà le troisième argument, pris jusque-là
  pour `onSaved` : « expected +0 to be 1 »). Après correction : « Tests 14 passed (14) ».
- Mutations, chacune restaurée ensuite (mêmes deux fichiers) : M1 garde `if (!rights.unlink)` retirée → « 2 failed |
  12 passed (14) » ; M3 `step.id` brut remis → « 1 failed | 13 passed (14) » ; M4 ancien filtre de relecture des jours →
  « 1 failed | 13 passed (14) » ; M5 phrase « Traces gardées » jamais choisie → « 1 failed | 13 passed (14) ».
  M2 (l'écran passe `{ unlink: true }` au lieu de `can.unlink`) **survit** aux essais vitest → tuée par l'e2e :
  « 1 failed », message reçu « … 2 traces du report non retirées (Opération refusée : le compte « Max » n’a pas la
  permission « Supprimer un lien » (links.delete) … » — c'est le défaut B1 reproduit. 5 mutations tuées.
- `npm run typecheck` → réussi (0 erreur) ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
  `npx vitest run tests/unit/onglets-projet-garde.test.ts tests/unit/changements-report-planning.test.ts
  tests/unit-web/changements-report.test.ts tests/unit-web/changements-fins.test.ts
  tests/integration/changements-report-planning.test.ts tests/unit-web/gantt-liens-ecran.test.ts` → « Test Files 6
  passed (6) », « Tests 60 passed (60) » ; puis les 20 fichiers d'essai qui lisent `docs/guide` ou la fiche, avec
  `tests/unit-web/changements-report.test.ts` → « Test Files 21 passed (21) », « Tests 253 passed (253) » ;
  `node scripts/build.mjs` → réussi ;
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/changements-report-planning.spec.ts` → « 2 passed ».

**Limites.** Un compte sans `links.delete` qui annule garde les traces : un nouveau report de la même demande reste refusé
tant qu'un autre compte ne les retire pas, et aucun geste de l'écran ne les retire (questions 6 et 7). Les trois copies
CH-12 restent jusqu'à la demande 5. Pas d'intégration sur le produit assemblé (réservée à l'orchestrateur).

**Demandes et questions.** Demande 5 ajoutée au coordinateur ; question 7 ajoutée au propriétaire ; rien d'autre changé.

### 2026-11-27 — annonce de la coordination (D-274)

Guide 05 : BAO-14 étape 4 ajoute son point au plus tard juste après la l. 226 (fin de « ## La recette ») et rien après ; la sous-section de BAO-15 (l. 230) n'est pas touchée. *(Orchestrateur, moment A, D-274.)*

### Étape 4 (2026-11-27, vague D-274) — report d'une demande approuvée au budget

Partie de la tête de `claude/orch-sauvegarde` (`8fc894b6b`). UC servis : UC-19 (report d'un changement approuvé), UC-18 (une ligne
budgétaire nouvelle). Aucun contrat changé ; aucune méthode d'API, table, migration, permission, rôle ni dépendance nouvelle ; aucun fichier de
`src/core/finance/**`, `src/backend/modules/finance/**`, `src/renderer/features/finance/**` ni des contrats touché.

- **Machine** : `node_modules` présent (320 entrées), Electron prêt (`node_modules/electron/dist`), `build/one` et `build/access` présents,
  Bubblewrap `/usr/bin/bwrap`. Clone superficiel : `git fetch --deepen=2000 origin claude/orch-sauvegarde`, puis `990da057` lisible (« commit »).
- **Contrôle des chevauchements** au début et à la fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-15` →
  « **Verdict : aucun chevauchement trouvé** » (deux fois).
- **Noyau** `src/core/changes/report-budget.ts` (pur ; export ajouté dans `index.ts`) : `budgetReportAmount` (approuvée et impact positif,
  sinon `not_approved`, `unset`, `unrated`, `zero`, `negative` ; un montant décimal est accepté) ; `budgetLineTypes(def, financeState)` (types
  de `modules.finance.budget.types` qui désignent un `plannedField`, champs obligatoires demandés : `required`, ni calculés ni le prévu) ;
  `budgetLineTitle` (« Changement <réf.> : <titre> », borné à 500) ; `missingAsked` ; `budgetLineParams` (prévu = impact, plus les seuls champs
  demandés et remplis : ni commandé, ni payé, ni devis, ni répartition, ni fin de la ligne, aucune date inventée). Le noyau reçoit l'état de
  la configuration du budget ; il n'importe pas `resolveFinanceConfig`.
- **Écran, sans React** `src/renderer/features/changes/report-budget.ts` : **seul fichier du chantier qui lit la configuration du budget**
  (`resolveFinanceConfig`, `budgetCurrencyOf`, `formatAmount`, en lecture) : `budgetReportSetup` (devise, types, clés des types budgétaires),
  `budgetPreviewOf` (ne lit que la demande et la méthode, D-267 : aucun appel, vérifié par l'essai d'écran), `loadBudgetReportRights`
  (`items.create` **et** `links.create` « oui » pour le bouton ; `links.delete` et `items.delete` pour « Annuler » ; lus sans trace),
  `applyBudgetReport` (`items.create` puis trace `changes.reported`), `undoBudgetReport` (`items.delete` avec le `rev` de la création, puis
  `links.delete` seulement si la ligne est partie **et** si le droit est lu), `budgetTraces` / `planningTraces`, phrases.
- **Écran** `src/renderer/features/changes/BudgetReportSection.tsx` (section « Report au budget », insérée par `ChangesTab.tsx` après le report
  au planning) : liste des demandes approuvées avec leur montant dans la devise ; phrase pour un impact nul, négatif (« montré, jamais
  reporté »), vide ou non réglé ; **Aperçu du report au budget** (type choisi s'il y en a plusieurs, titre, « Montant prévu : 1 000 € », champs
  obligatoires avec `FieldInput`, confirmation fermée tant qu'il en manque) ; **Confirmer le report au budget** ; message « Ligne budgétaire
  créée : prévu 1 000 €. » ; un seul **Annuler**. Phrase « Le budget de la méthode ne suit pas le prévu : rien à reporter. » sans budget ou
  sans `plannedField`.
- **Onglet** `ChangesTab.tsx` : montants dans la devise du budget (`budgetReportSetup(def).currency`, demande 4 réglée). **Report au planning**
  `ReportSection.tsx` : « Déjà reportée » ne compte plus les traces vers une ligne budgétaire (`planningTraces`). `config.ts` : commentaire
  mis à jour (le type de ligne vient de la configuration du budget).
- **Choix de la session (cas rares non écrits, propositions prudentes)** : (a) le genre `changes.reported` sert aux deux reports ; une trace
  vers un élément **non lu** (corbeille, droit) compte pour les deux et refuse le second report (prudence) ; (b) « Annuler » d'une ligne
  modifiée depuis le report : `items.delete` avec le `rev` de la création, refusé par le serveur, la ligne et sa trace sont gardées et c'est
  dit ; (c) sans `items.delete`, « Annuler » n'appelle rien et dit « Ligne … gardée : votre compte ne peut pas supprimer d'élément. » ; une
  ligne gardée garde sa trace ; (d) une permission `partial` (selon le type) sur `items.create` ne donne pas le bouton (même prudence que
  `callIfAllowed`).
- **Essai `changements-config.test.ts` resserré (R8)** — ancienne attente : aucun fichier de `src/core/changes` ni de
  `src/renderer/features/changes` ne contient `finance/config`, `budgetTypeKey` ni `resolveFinanceConfig` ; nouvelle attente : `budgetTypeKey`
  nulle part, et `finance/config` / `resolveFinanceConfig` dans **le seul** `src/renderer/features/changes/report-budget.ts` (aperçu du report au
  budget et devise de l'onglet). L'essai a fait renommer `budgetTypeKeys` en `lineTypeKeys`.
- **Essais** : `tests/unit/changements-report-budget.test.ts` (8, valeurs à la main) ; `tests/integration/changements-report-budget.test.ts`
  (4 : impact 1 000 € → ligne prévue 1 000, aucun autre montant, trace, `finance.budget` la montre, enveloppe 10 000 et ligne « Licences »
  2 000 inchangées (même `rev`), demande inchangée, « Annuler » → corbeille, lien retiré, restaurable ; −500 €, 0 € et demande non approuvée :
  rien ; second report refusé et traces du budget et du planning distinguées ; équipe : sans `items.create` pas de bouton, sans `links.delete`
  ligne à la corbeille et trace gardée, **zéro `access.denied`**) ; `tests/unit-web/changements-report-budget.test.ts` (6 : bouton, devise
  « CHF », phrases, droits, projet non modifiable, budget sans prévu, trace, aperçu sans aucun appel, choix du type, champ obligatoire) ;
  `tests/e2e/changements-report-budget.spec.ts` (1 : approbation à la main, devise à l'onglet, économie montrée sans bouton, aperçu, rien
  écrit avant confirmation, ligne créée et relue par `finance.budget`, « Annuler » (corbeille, trace retirée), report refait, ligne vue dans
  l'onglet **Budget**, trace et refus après relance, trace du budget sans effet sur le report au planning ; captures
  `bao15-05-apercu-report-budget`, `bao15-06-budget-ligne-reportee`). `tests/e2e/changements.spec.ts` l. 92-93 : coût attendu `+2 500 €` au
  lieu de `+2 500` (devise maintenant montrée).
- **Fichier partagé** : `docs/guide/05-phases-jalons.md`, deux puces ajoutées **à la fin** de « ### Impacts, report et dates réelles »
  (« Report au budget », « Devise »), aucune ligne existante modifiée (la puce « sans devise » devenue fausse : demande 6).

**Commandes exécutées et décomptes recopiés de la sortie.**
- Rouges d'abord : `npx vitest run tests/unit/changements-report-budget.test.ts tests/unit/changements-config.test.ts
  tests/integration/changements-report-budget.test.ts tests/unit-web/changements-report-budget.test.ts` → « Test Files 4 failed (4) »,
  « Tests 1 failed | 6 passed (7) » (« Cannot find module '../../src/core/changes/report-budget' » pour le noyau et l'intégration, « Cannot find
  module '/src/renderer/features/changes/BudgetReportSection' » pour l'écran, et l'attente resserrée de `changements-config` en échec). Puis
  après le code : 1 échec révélé (`budgetTypeKeys` attrapé par l'essai de configuration, « expected [ …(3) ] to deeply equal [] »), renommé ;
  puis « Test Files 4 passed (4) », « Tests 25 passed (25) ».
- Mutations demandées, chacune restaurée ensuite (les trois fichiers d'essai de l'étape) : (r1) impact négatif reporté → « Tests 3 failed |
  15 passed (18) » ; (r2) enveloppe modifiée (mise à jour du projet ajoutée à la création) → « 3 failed | 15 passed (18) » ; (r3) demande non
  approuvée reportée → « 2 failed | 16 passed (18) » ; (r4) « Annuler » sans `links.delete` (garde retirée) → « 1 failed | 17 passed (18) » ;
  (r5) commandé rempli à l'impact → « 3 failed | 15 passed (18) ». Après restauration : « Tests 18 passed (18) ». 5 mutations tuées.
- `npm run typecheck` → réussi (aucune erreur) ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
  un seul vitest sur 44 fichiers (les 18 `changements-*`, `capture-declarations`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
  `migrations-frozen`, `aud-2-references`, `onglets-projet-garde` et tous les essais qui lisent `docs/guide`) → « Test Files 44 passed (44) »,
  « Tests 580 passed | 1 skipped (581) » ; `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts` → « Tests 88 passed (88) ».
- `node scripts/build.mjs` → réussi ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/changements-report-budget.spec.ts` →
  « 1 passed » ; rejoués : `changements-report-budget`, `changements`, `changements-fins`, `changements-report-planning`, `baselines`,
  `bao8-budget-complet`, `fin-b1-cout-references`, `w3-1-parcours-sans-ia` → premier passage « 1 failed | 6 passed » (`changements.spec.ts`
  l. 92 : reçu « +2 500 € », attendu « +2 500 » : effet voulu de la devise), attente corrigée, reconstruit, puis « **13 passed (2.6m)** ».

**Limites.** « Annuler » n'est offert que tant que la page qui a fait le report reste ouverte (comme l'étape 3, question 6) ; mettre la ligne à
la corbeille à la main ne retire pas la trace, et une trace vers une ligne non lue refuse un nouveau report (choix (a)). Deux postes peuvent
reporter la même demande avant synchronisation. La trace est posée après la ligne : un échec est dit (la ligne est créée sans elle). Le Journal
lit le genre `changes.reported` « lien » (limite déjà acceptée). Aucune intégration sur le produit assemblé (réservée à l'orchestrateur).

**Demandes et questions.** Demande 4 réglée ; demande 6 ajoutée (puce « sans devise » du guide à retirer) ; questions 1, 2, 6 et 7 et demande 5
inchangées, propositions appliquées. Non fait (réservé à l'orchestrateur) : registre, STATUS, DECISIONS, `docs/CONTRACTS.md`.

### Relance 1 de l'étape 4 (2026-11-27, vague D-274) — l'enveloppe monte aussi

Partie de la tête de `claude/orch-sauvegarde` (`9994934de`). UC servis : UC-19, UC-18. Décision appliquée : D-274, réponse 14 (« Oui,
l'enveloppe monte aussi ») ; question 2 close. Aucun contrat, méthode d'API, droit, rôle, table, migration ni dépendance nouveau ; aucun fichier
de `src/core/finance/**`, `src/backend/**` ni des contrats touché.

- **Machine** : `node_modules` présent (320 entrées), Electron prêt (`node_modules/electron/dist`), `build/one` et `build/access` présents,
  Bubblewrap `/usr/bin/bwrap`. Clone superficiel : `990da057` illisible (« Not a valid object name »), puis
  `git fetch --deepen=2000 origin claude/orch-sauvegarde` → « commit ».
- **Contrôle des chevauchements** au début et à la fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-15` →
  « **Verdict : aucun chevauchement trouvé** » (deux fois, sortie 0).
- **Noyau** `src/core/changes/report-budget.ts` : `EnvelopeRaise` et `envelopeRaiseOf(field, value, amount, canUpdate)` (pur, la valeur est
  reçue) : `raise` (avant, après = avant + montant, arrondi au centime) ; `no_field` (budget sans `envelopeField`) ; `empty` (champ vide ou non
  numérique : jamais 0 + impact ; une enveloppe saisie à 0 est relevée) ; `no_right` ; `nothing` (montant nul ou négatif).
- **Écran sans React** `src/renderer/features/changes/report-budget.ts` (seul fichier qui lit la configuration du budget, inchangé à ce titre :
  l'essai `changements-config.test.ts` n'a pas eu à être resserré) : `budgetReportSetup` rend aussi `envelopeField` ; `budgetPreviewOf(def,
  row, { value, rev, canRaise })` reçoit la seule valeur du champ d'enveloppe et le `rev` de la fiche déjà chargée (`envelopeValueOf`, aucun
  appel, D-267) et rend `envelope` et `projectRev` ; `envelopePreviewSentence` (« Enveloppe : 10 000 € → 11 000 € » ou la phrase du cas
  prudent) ; `loadBudgetReportRights` lit aussi `projects.update` (`envelope`), **hors** de `report` (le bouton) ; `applyBudgetReport` relève
  d'abord l'enveloppe par `projects.update` (ce champ seul, `rev` de l'aperçu ; `CONFLICT` hors changement de compte → `stale`, « La fiche du
  projet a changé : rouvrez l'aperçu. », rien écrit), puis la ligne, puis la trace ; `BudgetReportUndo` = `{ projectId, line | null, linkId,
  envelope: { field, before, after } | null }` ; `undoBudgetReport` : ligne, trace, puis enveloppe relue par `projects.get` et remise
  **seulement si** elle vaut encore la valeur relevée (`restored`, `changed`, `no_right` sans appel, `kept`, `failed`) ; `budgetDoneSentence`
  (« … ; enveloppe relevée à 11 000 €. ») et `budgetUndoSentence(r, ref, currency)` disent l'issue.
- **Écran** `BudgetReportSection.tsx` : ligne « Enveloppe » dans l'aperçu (`data-budget-enveloppe`) ; message après le report (avec la phrase du
  cas prudent quand seule la ligne est créée ; création de la ligne refusée après la hausse : « Enveloppe relevée à …, mais la ligne n'a pas été
  créée (…) », « Annuler » offert pour l'enveloppe) ; note de la règle mise à jour.
- **Choix de la session (cas rares non écrits, propositions prudentes)** : (a) ordre des écritures : l'enveloppe **d'abord**, pour qu'un `rev`
  périmé n'écrive rien (sinon une ligne et sa trace resteraient, et la trace refuserait de rouvrir l'aperçu) ; (b) une ligne gardée à
  l'annulation (changée depuis, ou sans `items.delete`) garde **aussi** l'enveloppe relevée (« L'enveloppe reste relevée, comme la ligne. »),
  pour ne pas défaire la moitié d'une seule action ; (c) la valeur relevée est arrondie au centime (0,1 + 0,2 → 0,3) ; (d) le droit
  `projects.update` est lu avec `permissionFor` (`partial` ne relève pas, même prudence que l'étape 4) ; (e) `projects.get` n'est appelé à
  l'annulation que si `projects.update` est lu permis.
- **Attentes changées volontairement** :
  - `tests/integration/changements-report-budget.test.ts` : ancienne « `after.envelope` égale `before.envelope`, valeur 10 000 » → nouvelle
    « 11 000 après le report, 10 000 après Annuler » ; `applyBudgetReport` appelé avec `envelope` et `projectRev` (aide `report`) ;
    `undoBudgetReport` rend aussi `envelope` (`{ status: 'restored', value: 10000 }`, `null` sans hausse) ; `loadBudgetReportRights` rend
    aussi `envelope` ; `budgetPreviewOf` reçoit `{ value, rev, canRaise }`. Trois essais ajoutés : enveloppe changée à 12 000 puis « Annuler »
    (non touchée, phrase) et « Annuler » sans `projects.update` (gardée, phrase) ; `rev` périmé (rien écrit) ; sans `envelopeField` et champ
    vide (ligne seule, phrases, zéro `access.denied`).
  - `tests/e2e/changements-report-budget.spec.ts` : en-tête ; ancienne « enveloppe 10 000 après le report » (l. 93) → 11 000 ; message
    « Ligne budgétaire créée : prévu 1 000 € ; enveloppe relevée à 11 000 €. » ; « Annuler » → « … Trace du report retirée. Enveloppe remise à
    10 000 €. » et 10 000 relu (l. 106-108) ; aperçu « Enveloppe : 10 000 € → 11 000 € » aux deux reports ; 11 000 relu après le second.
  - `tests/unit-web/changements-report-budget.test.ts` : ancienne « l'enveloppe et les autres lignes ne changent pas » → « l'enveloppe du projet
    est relevée du même montant » et « les autres lignes ne changent pas » ; contexte avec `rev` et `fields` du projet ; nouvelle signature de
    `budgetPreviewOf` ; ajouts : ligne « Enveloppe » (CHF), trois cas prudents, aucun appel, `projectRev`.
  - `tests/unit/changements-report-budget.test.ts` : six essais de `envelopeRaiseOf` ajoutés (valeurs à la main).
- **Fichier partagé** : `docs/guide/05-phases-jalons.md`, trois puces ajoutées **à la fin** de « ### Impacts, report et dates réelles », aucune
  ligne existante modifiée (la phrase devenue fausse : demande 7).

**Commandes exécutées et décomptes recopiés de la sortie.**
- Rouges d'abord : `npx vitest run tests/unit/changements-report-budget.test.ts tests/integration/changements-report-budget.test.ts
  tests/unit-web/changements-report-budget.test.ts tests/unit/changements-config.test.ts` → « Test Files 3 failed | 1 passed (4) », « Tests 15
  failed | 21 passed (36) ». Après le code : 1 échec de l'essai lui-même (lecture de `finance.budget` sous le compte « Max », sans ce droit :
  remplacée par la relecture du champ par `projects.get`), puis « Test Files 4 passed (4) », « Tests 36 passed (36) ».
- Mutations (mêmes quatre fichiers, chacune restaurée) : (e1) enveloppe relevée sans le droit → « Tests 3 failed | 33 passed (36) » ; (e2) champ
  vide pris pour 0 → « 3 failed | 33 passed » ; (e3) « Annuler » qui écrase une enveloppe changée → « 1 failed | 35 passed » ; (e4) enveloppe
  relevée pour un impact négatif → « 1 failed | 35 passed » ; (e5) aperçu qui lit le budget (`finance.budget` appelé dans `budgetPreviewOf`) →
  « 2 failed | 34 passed ». 5 mutations tuées.
- `npm run typecheck` → réussi (aucune erreur) ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ; un seul vitest sur 42
  fichiers (les `changements-*`, les essais qui lisent `docs/guide`, `capture-declarations`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
  `migrations-frozen`, `aud-2-references`, `onglets-projet-garde`) → « Test Files 42 passed (42) », « Tests 571 passed | 1 skipped (572) » ;
  `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts` → « Tests 90 passed (90) ».
- `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/changements-report-budget.spec.ts`
  → « 1 passed » ; rejoués ensemble : `changements-report-budget`, `changements`, `changements-fins`, `changements-report-planning`, `baselines`,
  `bao8-budget-complet` → « **7 passed (32.1s)** ».

**Limites.** « Annuler » n'est offert que tant que la page qui a fait le report reste ouverte (comme avant). Les écritures ne sont pas atomiques
vues du serveur (trois appels) : un échec en cours est dit et « Annuler » couvre la partie écrite ; deux postes peuvent relever l'enveloppe pour la
même demande avant synchronisation. Une modification de la fiche du projet entre l'ouverture de l'aperçu et la confirmation (même d'un autre
champ) fait refuser le report (`rev`) : il faut rouvrir l'aperçu. Aucune intégration sur le produit assemblé (réservée à l'orchestrateur).

**Demandes et questions.** Question 2 close (D-274, réponse 14) ; demande 7 ajoutée (phrase du guide devenue fausse) ; questions 1, 6 et 7,
demandes 5 et 6 inchangées. Non fait (réservé à l'orchestrateur) : registre, STATUS, DECISIONS, `docs/CONTRACTS.md`.

## Relance 1 de l'étape 4 — relecture et intégration (moment C, ORCH, D-274)

- Relecture indépendante (niveau 3 tenu par Opus 5.5) : « conforme avec réserves », aucune fuite ; mutations e1 à e5 tuées.
- **Demande 7** appliquée : guide 05, « Les autres lignes ne changent jamais ; l’enveloppe monte du même montant (voir plus bas). » ;
  limite des deux postes écrite au guide (mineur 5).
- Mineur 1 : `isStale` emploie `isAccountChanged` de `src/renderer/api/client.ts` (plus de copie du test).
- **(b) tranchée au plus prudent** par la coordination : une ligne gardée par « Annuler » (changée depuis le report) garde aussi
  l'enveloppe relevée (une seule action, défaite en entier ou pas du tout). Pas de question au propriétaire.
- Restent pour une prochaine relance : essais des chemins « ligne refusée après la hausse » et « la valeur seule fait foi » (mineur 2,
  comportement juste vérifié par la sonde du relecteur), `envelopeValueOf` essayée hors e2e (mineur 4). Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

## BAO-15, essais du report au budget (relance 2), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger, deux bloquants » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Session commune** : Arbre lu : `claude/orch-sauvegarde`, tête relevée sur `82b70b1ad` (même code que `196f18099` ; lecture seule). Numéros de ligne relevés sur cette tête. 2b-D4 (aide d'essai commune des mots de BAO-8) est hors de cette reprise : elle touche `tests/unit-web/bao24-*`, tenu par BAO-24 relance 2 ; elle vient après. Sans objet vérifié : aucune branche non intégrée ne porte BAO-8, BAO-15 ni BAO-4 (`git branch -r --no-merged HEAD`). *(Orchestrateur, moment A, D-274.)*  **En tête (niveau).** **Une seule session** (décision de la coordination, D-274), au **niveau 2, Sonnet 5.5, effort moyen**, sur la branche `claude/budget-essais-reprise`, avec **trois commits dans l'ordre BAO-8, BAO-15, BAO-4 S1** et le journal dans chaque fiche. Aucune ne touche un droit, un filtre d'accès ni une donnée personnelle : les trois ne font que des essais, et BAO-8 une retouche possible de calcul pur. Si une session doit toucher `src/backend/modules/access/**`, `src/core/access/**` ou `budgetOfReadLines`, elle s'arrête : c'est le niveau 3 et le passage CH-277 (session EQUIPE-DROITS 1b en cours). **Seulement des essais** : BAO-15 et BAO-4 S1. BAO-8 : des essais et, peut-être, une retouche de `budget-outlook.ts` (voir la question 1). **Chevauchements** : aucun avec BAO-24 relance 2 (`src/core/finance/earned-value.ts`, `tests/*/bao24-*`, guide 06) ni avec EQUIPE-DROITS 1b (CH-277). **Interdit à cette session : le guide 06** (BAO-24 y écrit) ; tout texte de guide est demandé à la coordination. **Ordre** : BAO-8, puis BAO-15, puis BAO-4 S1, un commit chacun (fichiers disjoints). *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

- **Niveau 2 : Sonnet 5.5, effort moyen.** Raison : seulement des essais sur un code déjà relu (« conforme avec réserves », comportement vérifié par la sonde du relecteur), aucun droit nouveau. Branche `claude/budget-essais-reprise` (deuxième commit), même session que BAO-8, partie de `5be6bcb56` ou plus récente. **UC** : UC-18, UC-20. *(Orchestrateur, moment A, D-274.)*
- Demande : `docs/chantiers/BAO-15-CHANGEMENTS.md` l. 925-927 (« Restent pour une prochaine relance »). Vérifié : aucun essai n'appelle `applyBudgetReport` avec `items.create` refusé, aucun n'essaie « la valeur seule fait foi », et `envelopeValueOf` n'est lu que par l'écran (`BudgetReportSection.tsx` l. 158). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Ligne refusée après la hausse** (`src/renderer/features/changes/report-budget.ts`, `applyBudgetReport`, l. 195-200). La hausse de l'enveloppe est écrite, puis `items.create` est refusé : résultat `line: null`, `why` = raison du refus, `envelopeRaised: true`, `undo = { projectId, line: null, linkId: null, envelope }`, aucune trace. Puis `undoBudgetReport` (l. 239-285) : sans ligne, saute la corbeille, remet l'enveloppe à sa valeur d'avant (`restored`, valeur 10 000), sans appel à `items.delete` ni `links.delete`. Deux variantes : enveloppe changée entre-temps (`changed`, non touchée) ; compte sans `projects.update` (`no_right`). Refus fait par un compte réel de l'application (pont d'essai de l'essai d'intégration), pas par un faux seul.
2. **La valeur seule fait foi** (l. 276 : `project.fields[env.field] !== env.after`). « Annuler » compare la valeur, jamais le `rev` : (a) la fiche du projet change ailleurs (la description), l'enveloppe garde 11 000 : remise à 10 000 avec le `rev` relu ; (b) l'enveloppe passe à 12 000 puis revient à 11 000 : remise (la valeur seule fait foi) ; (c) enveloppe à 12 000 : `changed`, déjà couvert (l. 239-248) ; aucune copie. Le `rev` utilisé pour la remise est celui de la relecture, non celui de l'aperçu.
3. **`envelopeValueOf`** (l. 107-108), essai unitaire direct : champ désigné et présent → sa valeur ; champ désigné et absent de la fiche → `undefined` ; `envelopeField` nul → `undefined` ; une autre clé de la fiche n'est jamais lue ; la valeur 0 est rendue telle quelle.
4. Aucun changement de `report-budget.ts` si les essais passent ; si un essai montre une erreur, l'écrire rouge, la corriger au plus petit, et le dire. Aucune règle, aucun texte à l'écran changé.

**Fichiers** (seuls modifiables) : `tests/integration/changements-report-budget.test.ts` (essais 1 et 2), `tests/unit-web/changements-report-budget.test.ts` ou `tests/unit/changements-report-budget.test.ts` (essai 3), `src/renderer/features/changes/report-budget.ts` (seulement une erreur prouvée), `docs/chantiers/BAO-15-CHANGEMENTS.md` (journal). **Jamais** : `docs/guide/05-phases-jalons.md`, `BudgetReportSection.tsx` (hors erreur prouvée), les contrats, `.github/`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Marc approuve « Grue » à 1 000 € (enveloppe 10 000 €) ; la création de la ligne est refusée par un compte qui n'a pas `items.create` au moment d'écrire ; Paul voit l'enveloppe remise ; Claire change la description, Hugo change l'enveloppe à 12 000 puis la remet à 11 000, Nadia annule. Valeurs écrites à la main. **Mutations** (chacune tuée) : (b1) `applyBudgetReport` rend `undo: null` quand `items.create` échoue : l'essai 1 rougit ; (b2) « Annuler » compare le `rev` au lieu de la valeur : (a) et (b) rougissent ; (b3) la valeur n'est plus comparée : (c) rougit ; (b4) `envelopeValueOf` lit une autre clé : l'essai 3 rougit ; (b5) l'enveloppe remise avec le `rev` de l'aperçu : (a) rougit. **Rejeu** : `npx vitest run tests/unit/changements-report-budget.test.ts tests/integration/changements-report-budget.test.ts tests/unit-web/changements-report-budget.test.ts tests/unit/changements-config.test.ts` ; `npm run typecheck` ; `npm run lint:boundaries` ; puis `node scripts/build.mjs` et `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/changements-report-budget.spec.ts`. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (inscrits au registre par la coordination)

Aucun passage nouveau n'est nécessaire si la session reste dans ses fichiers (tous sont ceux de BAO-8, BAO-15 et BAO-4). Passages **conditionnels**, numéroté **CH-281** s'il y en a (aucun passage hors des essais des trois chantiers, sauf ceux-ci) :

- **CH-281** (conditionnel) : `docs/guide/06-risques-budget.md`, une phrase sur la limite « arrondi par jour » (BAO-4 S1). La question 1 étant close sans masquage, aucune phrase sur la rangée « Non réparti » à 0 sauf demande de la coordination. À écrire après BAO-24 relance 2 et 2b, qui y ajoutent des lignes (ajouts seuls). Aucune ligne à inscrire avant.
- **CH-281** (conditionnel, sans objet tant que la question 1 ne change rien) : `src/core/contracts/api/finance.ts`, commentaire de `plannedSplitIssue` et de `plannedUnallocated` (« Non réparti » à 0 : présent ou absent), uniquement si le comportement change. Les lignes exactes sont à relever au moment par la coordination (contrat tenu par elle).

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **BAO-8, rangée « Non réparti » à 0** : ne rien changer à l'écran ni à l'export ; figer le comportement par un essai ; limite écrite au journal. Pas de question au propriétaire.
2. **BAO-8, prévu négatif avec répartition** : garder, figer par un essai, le dire au journal.
3. **BAO-8, sens des mineurs « séparateur des milliers » et « colonne de l'année »** : la coordination n'a pas d'autre texte que `docs/STATUS.md` l. 132 ; la session procède par les sondes et dit au journal ce qu'elle a compris.
4. **BAO-4 S1, m3** : close, déjà décidé (BAO-24 l. 448-450 et 2a-D4 : écart accepté, figé par un essai, aucun changement de calcul).
5. **Regroupement** accepté : une seule session (niveau 2, Sonnet 5.5, effort moyen), branche `claude/budget-essais-reprise`, trois commits dans l'ordre BAO-8, BAO-15, BAO-4 S1, journal dans chaque fiche.
6. Aucun passage hors des essais des trois chantiers, sauf ceux que la consigne nommait déjà : numérotés CH-281 s'il y en a.
7. **Passages** : aucun accordé à cette session ; la phrase du guide sur l'arrondi par jour est déjà écrite (2a-D4) ; tout besoin hors des essais des trois chantiers est une demande à la coordination. *(Orchestrateur, moment A, D-274.)*

### 2026-12-01 — relance 2 : essais du report au budget faits, aucun changement de produit (session commune budget)

Branche `claude/budget-essais-reprise`, deuxième des trois commits. **UC** : UC-18, UC-20. Fichiers : `tests/integration/changements-report-budget.test.ts` (essais 1 et 2), `tests/unit-web/changements-report-budget.test.ts` (essai 3, là où `report-budget.ts` du renderer est déjà importé), ce journal. `report-budget.ts` n'est pas modifié (les mutations sont retirées) : aucun essai n'a montré d'erreur.

- **Essai 1, ligne refusée après la hausse.** Compte réel « Lou » (équipe activée, rôle `projects.get`, `projects.update`, `links.create`, `links.delete`, `items.delete`, pas `items.create`), appels notés : `applyBudgetReport` rend `line: null`, `why` contenant `items.create`, `envelopeRaised: true`, `traceWhy: null`, `undo = { projectId, line: null, linkId: null, envelope }` ; appels `['projects.update', 'items.create']` (aucun `links.create`) ; enveloppe 11 000, aucune ligne nouvelle, aucune trace. `undoBudgetReport` : appels `['projects.get', 'projects.update']` (ni `items.delete` ni `links.delete`, alors que Lou les a), `restored` 10 000, phrase « Report au budget annulé. Enveloppe remise à 10 000 €. ». Variantes : enveloppe passée à 12 000 → `changed`, seul `projects.get` appelé ; `envelope: false` → `no_right`, aucun appel.
- **Essai 2, la valeur seule fait foi.** (a) description changée (le `rev` du projet monte), enveloppe à 11 000 : `projects.update` appelé avec le `rev` relu et `{ enveloppe_budgetaire: 10000 }`, description gardée ; (b) 12 000 puis 11 000 : remise à 10 000 ; (c) 12 000 : `changed`, enveloppe et `rev` inchangés (aucune copie).
- **Essai 3, `envelopeValueOf`.** Valeur présente (0 comprise), champ absent de la fiche → `undefined`, `envelopeField` nul → `undefined`, une autre clé jamais lue.
- **Constat** : pas de « corrigé » ; comportement conforme à la fiche. L'annulation ne garde pas le `rev` de l'aperçu (le type `BudgetReportUndo` n'en a pas) : la mutation b5 est donc un `rev` périmé à la remise, non « le rev de l'aperçu ».
- **Mutations, toutes rouges puis retirées** : b1 `undo: null` quand `items.create` échoue : 2 essais rouges (les deux nouveaux du point 1) ; b2 comparaison au `rev` (équivalent : jamais égal) : 4 rouges, dont (a) et (b) ; b3 valeur plus comparée : 3 rouges, dont (c) ; b4 `envelopeValueOf` lit une autre clé : 2 rouges (essai 3) ; b5 remise avec un `rev` périmé : 4 rouges, dont (a).
- **Rejeu** : `npx vitest run` des quatre fichiers demandés : 45 verts ; `npm run typecheck` et `npm run lint:boundaries` conformes ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/changements-report-budget.spec.ts` : 1 vert. **Limite** : la mutation b2 est une approximation ; aucune demande.

- 2026-12-01 — **Essais du report au budget, moment C et intégration** (session commune) : relecture indépendante « conforme avec réserves », aucun bloquant. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*
