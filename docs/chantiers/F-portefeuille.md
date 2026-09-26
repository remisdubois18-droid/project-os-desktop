# Chantier F — Portefeuille : indicateurs consolidés, dépendances entre projets, charge partagée

- **Branche** : `claude/chantier-f-portefeuille` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-21 (« Les indicateurs peuvent remonter aux projets sources ; dépendances et charge partagée sont visibles »)
- **Dépend de** (lecture seule) : projets et objets du noyau (`projects.*`, `items.*`), phases (`phases.overview`),
  liens (`links.*`), historique (`history.list`), logique pure du cockpit (`src/core/domain/cockpit.ts`), des risques
  (`src/core/risks`) et de la finance (`src/core/finance`), navigation de l'interface (`src/renderer/shell/navigation.tsx`)

## Principes (décidés par la coordination)

- **Aucune donnée métier en double** : chaque indicateur du portefeuille est recalculé à la lecture à partir des
  projets sources, et chaque valeur permet de **remonter** au projet (et, si possible, à l'objet) d'origine.
- **Chaque projet reste piloté par sa méthode** : les indicateurs s'appuient sur la configuration de la méthode du
  projet (traits, rôles, catégories d'état, blocs `modules.risks` / `modules.finance`). Des projets de méthodes
  différentes coexistent ; un indicateur sans objet pour une méthode s'affiche « non applicable », jamais 0.
- **Dépendances entre projets** : liens `depends_on` du noyau, contrat fixé par la coordination (voir ci-dessous).
  Le module ne crée pas d'autre forme de lien.
- **Charge partagée** : charge par ressource et par période, sommée sur les projets (bloc `modules.finance.workload`
  de chaque méthode ; logique `computeWorkload`). Ressource = nom libre d'un champ personne (hypothèse réversible E-5,
  arbitrage A5 ouvert). La capacité partagée d'une ressource, si elle est proposée, est une donnée du module
  (table `portfolio_*`) : ne pas modifier le module finance ni ses tables.
- **Calculs visibles** : chaque agrégat affiche sa règle (quels projets, quels objets, quelles exclusions).
- Projets clôturés ou archivés exclus par défaut, avec un filtre pour les inclure.
- Aucune IA, aucun réseau ; aucune règle métier propre à une organisation (en particulier aucune règle Exempleville).

## Contrat noyau fourni par la coordination (lecture seule pour le chantier)

- `links.create({ projectId, fromId, toId, kind: 'depends_on' })` : `fromId` dépend de `toId` ; `toId` peut appartenir
  à **un autre projet** (seuls les genres de `CROSS_PROJECT_LINK_KINDS` le peuvent) ; le lien appartient au projet de
  `fromId`, qui doit être modifiable ; dépendances circulaires refusées (`VALIDATION`, « Dépendance circulaire… ») ;
  l'événement d'historique porte `data.toProjectId` si la cible est dans un autre projet.
- `links.list({ projectId, itemId?, kind?, includeIncoming? })` : `includeIncoming: true` ajoute les liens d'autres
  projets qui visent un objet du projet.
- Côté backend, la session donne accès aux services du noyau (`s.projects`, `s.items`, `s.links`, `s.phases`,
  `s.history`…) : les utiliser plutôt que lire les tables directement.
- Navigation : `useNavigation().navigate({ kind: 'project', projectId, tab })` ; clés d'onglet : `cockpit`,
  `view:<clé de vue>`, `tab:<clé d'onglet de module>` (ex. `tab:risks`, `tab:finance`), `phases`, `baselines`, `sheet`,
  `history`.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/portfolio.ts` (méthodes `portfolio.*`)
- `src/core/portfolio/**` (logique pure : agrégats, dépendances, charge partagée)
- `src/backend/modules/portfolio/**` (migrations `portfolio.NNNN_nom` si une table est nécessaire)
- `src/renderer/features/portfolio/**` (section d'espace « Portefeuille », onglet de projet « Dépendances », encart de
  tableau de bord éventuel via `cockpitCards`)
- `tests/unit/portfolio*.test.ts`, `tests/integration/portfolio*.test.ts`, `tests/e2e/portfolio.spec.ts`
- `docs/chantiers/F-portefeuille.md`

## Résultats attendus

1. **Section d'espace « Portefeuille »** : tableau des projets avec, pour chacun, méthode et version, phase courante et
   prochain jalon, avancement (même règle que le tableau de bord du projet), éléments en retard, bloqués, décisions
   attendues, risques (niveau le plus élevé et effectif), budget (prévu / engagé / réalisé, dépassement), dernière
   activité ; totaux ou synthèses du portefeuille avec leur règle de calcul ; chaque valeur ouvre le projet source sur
   l'onglet pertinent.
2. **Dépendances** : onglet de projet « Dépendances » (dépend de / nécessaire à, y compris entre projets ; ajout et
   retrait d'une dépendance ; choix de la cible parmi les objets des projets actifs) et vue d'ensemble dans le
   portefeuille ; **conflits signalés** (ex. l'objet amont est en retard, annulé, ou son échéance dépasse le début ou
   l'échéance de l'objet aval), avec l'explication.
3. **Charge partagée** : charge par ressource et par période sur l'ensemble des projets, détail par projet et par
   objet, surcharge signalée si une capacité partagée est connue ; charge non planifiée visible.
4. Persistance et cohérence : les vues se mettent à jour après chaque écriture validée (`data.changed`).

## Critères de validation

- Unitaires : agrégats par projet (méthodes différentes, indicateur non applicable), détection des conflits de
  dépendance, charge sommée par ressource et période.
- Intégration : deux ou trois projets de méthodes différentes (`builtin.simple` 1.4.0, `builtin.phases` 1.1.0,
  `builtin.blank`) ; indicateurs recalculés après modification et transition ; dépendance entre projets créée,
  conflit détecté puis résolu ; charge partagée ; projet clôturé exclu par défaut ; persistance après réouverture.
- e2e `portfolio.spec.ts` : créer deux projets, une dépendance entre projets depuis l'onglet « Dépendances », voir le
  portefeuille (indicateurs, dépendance en conflit), cliquer une valeur → projet source ouvert sur le bon onglet ;
  fermer/relancer : tout est conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Aucune n'est bloquante : chaque point a un contournement dans les fichiers du chantier.

| N° | Sujet | Contexte et proposition | Contournement actuel |
|---|---|---|---|
| F-1 | Documentation partagée | Ajouter à `CONTRACTS.md` (journal), `ARCHITECTURE.md` §7 bis et `STATUS.md` : contrat `portfolio.*` (6 méthodes), migration `portfolio.0001_capacities`, événement `portfolio.capacity_set` (`entityKind: 'portfolio_capacity'`, `projectId: null`, résumé `data.summary`) | Décrit dans cette fiche |
| F-2 | Libellés d'action de l'historique partagés | `ACTION_LABELS` existe dans `features/projects/history-text.ts` (interface) ; le backend du portefeuille en a besoin pour « Dernière activité ». Proposition : déplacer la table dans `src/core/domain` et l'importer des deux côtés | Copie locale dans `backend/modules/portfolio/service.ts` |
| F-3 | Date d'un jalon de phase | `PhaseDef` n'a pas de date prévue : pour une méthode à phases, « Prochain jalon » affiche le jalon de sortie de la phase courante sans date. Proposition (additive) : date prévue facultative du jalon (champ de projet désigné ou `PhaseDef.plannedDateField`) | Libellé seul, lien vers « Phases et jalons » |
| F-4 | Deux capacités pour une même ressource | Le module Finance garde une capacité **par projet** (`finance_capacities`) ; le portefeuille a une capacité **partagée** (`portfolio_capacities`, par unité et période). Arbitrage à rendre avec A5 / E-5 (ressources et comptes) : laquelle fait foi, faut-il dériver l'une de l'autre ? | Les deux coexistent ; le portefeuille n'utilise que la sienne, et l'explique |
| F-5 | Suppression d'un objet dont d'autres projets dépendent | `items.delete` accepte la suppression sans prévenir des dépendances entrantes ; le lien subsiste et le portefeuille signale « élément amont supprimé ». Proposition : avertissement (ou confirmation) dans la fiche de l'objet quand `links.list({ includeIncoming })` n'est pas vide | Conflit `upstream_deleted` affiché |
| F-6 | Historique du projet amont | La création d'une dépendance entre projets n'est tracée que dans l'historique du projet aval (propriétaire du lien). Proposition : événement miroir, ou affichage des liens entrants dans l'historique du projet cible | Onglet « Dépendances » du projet amont (« Nécessaire à ») |
| F-7 | Onglet « Dépendances » pour toute méthode ? | `tests/e2e/tranche1.spec.ts` (non attribué) fige la liste exacte des onglets d'un projet en méthode vierge. Proposition : rendre l'onglet disponible pour toute méthode (les dépendances sont des liens du noyau) et ajouter « Dépendances » à l'attendu de ce test | Onglet disponible seulement si la méthode planifie (type avec rôles `start` et `due`, ou vue `timeline`) : ni `builtin.blank` 1.0.0 ; ailleurs, le lien du portefeuille retombe sur le tableau de bord ; les dépendances d'un tel projet restent visibles et gérables par l'API et dans la vue d'ensemble du portefeuille |

## Journal

- 2026-09-26 — fiche créée par la coordination ; contrat des dépendances entre projets et pré-câblage du module fournis.
- 2026-09-26 — chantier lancé (session `session_0174ajFbPeCozgKbKr8p3Zgm`). Base verte constatée : `npm ci` puis
  `npm run verify` (228 tests, 15 parcours e2e).
- 2026-09-26 — tranche 1 : contrat `portfolio.*`, logique pure `src/core/portfolio`, backend (migration
  `portfolio.0001_capacities`) ; `tests/unit/portfolio.test.ts` (8 tests) verts.
- 2026-09-26 — tranche 2 : `tests/integration/portfolio.test.ts` (8 tests) verts.
- 2026-09-26 — tranche 3 : section « Portefeuille », onglet « Dépendances », e2e `tests/e2e/portfolio.spec.ts` vert
  (`node scripts/run-e2e.mjs tests/e2e/portfolio.spec.ts`). `npm run licenses` : OK (aucune dépendance ajoutée).
  Reste : `npm run verify` complet, fusion de la coordination, compte rendu final.

- 2026-09-26 — `npm run verify` avant fusion : 244 tests verts, mais 1 e2e en échec (`tranche1.spec.ts`, liste figée
  des onglets d'un projet en méthode vierge, qui voyait « Dépendances ») → contournement et demande F-7. Fusion de
  `origin/claude/cool-curie-c6snmd` (`9f2ee02`, chantier D et B-3) sans conflit ; `npm run verify` sur l'assemblage :
  **275 tests (30 fichiers) et 18 parcours e2e verts** ; `npm run licenses` : OK.

## Compte rendu final (2026-09-26)

**UC couvert** : UC-21 (« Les indicateurs peuvent remonter aux projets sources ; dépendances et charge partagée sont
visibles »). Statut proposé : *en développement → à intégrer* (l'intégration et le statut relèvent de la coordination).

### Résultats vérifiés

1. **Section « Portefeuille »** (menu latéral, onglet « Indicateurs ») : un tableau par projet — méthode et version,
   phase courante (rang / nombre), prochain jalon (jalon de sortie de la phase, ou prochain objet de trait
   `milestone`), avancement (règle du tableau de bord : `computeCockpit`), éléments en retard, bloqués, décisions
   attendues, risques (niveau le plus élevé atteint par un risque ouvert, effectif, nombre ouvert), budget (prévu /
   engagé / réalisé, dépassement), dépendances en conflit, dernière activité. « Non applicable » avec sa raison (jamais
   0) quand la méthode ne permet pas l'indicateur. Synthèses (projets, avancement global, retards, bloqués, décisions,
   risques ouverts, projets au niveau de risque maximal de leur échelle, budget **par devise**, projets en dépassement,
   dépendances en conflit), chacune avec sa règle et les projets contributeurs cliquables. Chaque valeur ouvre le
   projet source sur l'onglet pertinent (`cockpit`, `phases`, `tab:risks`, `tab:finance`, `tab:dependencies`,
   `history`). Filtre « Inclure les projets clôturés et archivés » (exclus par défaut, nombre exclu affiché).
2. **Dépendances** : onglet de projet « Dépendances » (groupe Pilotage) — « Dépend de » et « Nécessaire à (autres
   projets) », ajout (élément aval du projet, recherche de la cible parmi les objets non supprimés des projets actifs,
   sans accents ni casse) et retrait via `links.create` / `links.delete` du noyau ; vue d'ensemble dans le
   portefeuille. **Conflits expliqués** (aval encore ouvert) : amont supprimé, annulé, en retard, échéance amont
   postérieure au début de l'aval (ou, sans début, à son échéance). Cycles refusés par le noyau (message affiché).
3. **Charge partagée** : charge par ressource et par semaine ou par mois (période commune choisie), sommée sur les
   projets avec la règle de l'onglet « Charge » de chaque projet (`computeWorkload` sur la période commune), un
   tableau par unité (jamais d'addition d'unités différentes), détail par projet et par objet, charge non planifiée,
   capacité partagée saisie (table `portfolio_capacities`, écriture tracée `portfolio.capacity_set`), surcharges
   signalées par texte et marque ; projets dont la méthode ne configure pas la charge listés « non applicable ».
4. **Cohérence** : aucune donnée métier recopiée (tout est recalculé à la lecture) ; les vues se rechargent sur
   `data.changed` ; persistance vérifiée après réouverture (intégration et e2e).

### Fichiers (tous attribués)

`src/core/contracts/api/portfolio.ts` (6 méthodes : `overview`, `dependencies`, `targets`, `workload`, `capacities`,
`setCapacity`) ; `src/core/portfolio/{indicators,dependencies,workload,index}.ts` ;
`src/backend/modules/portfolio/{index,service,migrations}.ts` (migration `portfolio.0001_capacities`) ;
`src/renderer/features/portfolio/{index.tsx,PortfolioPage.tsx,IndicatorsPanel.tsx,WorkloadPanel.tsx,DependenciesTab.tsx,shared.tsx,portfolio.css}` ;
`tests/unit/portfolio.test.ts` (8), `tests/integration/portfolio.test.ts` (8), `tests/e2e/portfolio.spec.ts` (1) ;
cette fiche. Vérifié : `git diff --name-only origin/claude/cool-curie-c6snmd HEAD` ne liste que ces fichiers.

### Commandes exécutées et résultats

| Commande | Résultat |
|---|---|
| `npm ci` puis `npm run verify` (base) | 228 tests, 15 e2e verts |
| `npx vitest run tests/unit/portfolio.test.ts tests/integration/portfolio.test.ts` | 16 tests verts |
| `node scripts/run-e2e.mjs tests/e2e/portfolio.spec.ts` | 1 parcours vert (Electron réel, relance comprise) ; captures `test-results/screens/f01…f03` relues |
| `npm run verify` (avant fusion) | 244 tests verts ; 1 e2e en échec (`tranche1.spec.ts`, voir F-7) |
| `npm run verify` (après fusion de `9f2ee02` et contournement F-7) | **275 tests, 18 e2e verts** |
| `npm run licenses` | OK — aucune dépendance ajoutée |

### Décisions, hypothèses, limites

- *Décision (coordination)* : dépendances = liens `depends_on` du noyau ; aucune autre forme de lien créée.
- *Hypothèse réversible (E-5 / A5)* : ressource = valeur libre d'un champ personne, comparée après suppression des
  espaces de bord.
- *Hypothèse* : la « date du jour » est celle du poste (paramètre `today` envoyé par l'interface) ; les calculs purs
  n'y accèdent pas eux-mêmes.
- *Proposition* : « Projets au niveau de risque maximal » compare chaque projet à **sa propre** échelle (les niveaux de
  méthodes différentes ne sont pas comparés).
- *Limites* : un jalon de phase n'a pas de date (F-3) ; l'onglet « Dépendances » n'apparaît pas pour une méthode qui
  ne planifie pas (F-7), le lien du portefeuille retombe alors sur le tableau de bord ; les indicateurs sont
  recalculés à chaque lecture (non mesuré au-delà de quelques projets et centaines d'objets) ; pas d'encart de tableau
  de bord (`cockpitCards`) ajouté.
- *Aucune* règle propre à une organisation, aucune IA ni réseau, aucune validation officielle exécutée.

### Questions ouvertes

F-3 (date d'un jalon de phase), F-4 (capacité par projet vs capacité partagée, avec A5), F-5 (avertir avant de
supprimer un objet dont d'autres projets dépendent), F-6 (trace dans l'historique du projet amont), F-7 (onglet pour
toute méthode et mise à jour de `tranche1.spec.ts`) ; F-1 et F-2 sont des mises à jour documentaires ou de rangement.
