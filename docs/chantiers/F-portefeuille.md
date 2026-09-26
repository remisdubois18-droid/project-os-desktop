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

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination ; contrat des dépendances entre projets et pré-câblage du module fournis.
